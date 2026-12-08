"""Situação da rede: IPs repetidos e máquinas online/offline (ping e portas)."""
import ipaddress
import logging
import os
import re
import socket
import subprocess
import sys
import threading
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Callable

from sqlalchemy.orm import Session

from database import SessionLocal
from models.equipamento import Equipamento
from models.maquina import Maquina
from models.rede import StatusRede

log = logging.getLogger("rede")

PINGS_SIMULTANEOS = 20

# compartilhamento do Windows, WinRM, VNC e área de trabalho remota
PORTAS_ALTERNATIVAS = (445, 5985, 5900, 3389)


@dataclass(frozen=True)
class Registro:
    categoria: str          # maquina | equipamento
    id: int
    nome: str
    tipo_id: int | None
    ips: tuple[str, ...]


def extrair_ips(texto: str | None) -> tuple[str, ...]:
    """
    Endereços contidos no campo IP, que é texto livre: pode ter mais de um
    ("10.0.0.1, 10.0.0.2") ou nenhum (nome da rede Wi-Fi, "USB").
    """
    ips: list[str] = []
    for parte in re.split(r"[,;/\s]+", texto or ""):
        try:
            ip = str(ipaddress.ip_address(parte))
        except ValueError:
            continue
        if ip not in ips:
            ips.append(ip)
    return tuple(ips)


def listar_registros(db: Session) -> list[Registro]:
    """Máquinas e equipamentos ativos, com os endereços de cada um."""
    maquinas = db.query(Maquina.id, Maquina.nome_maquina, Maquina.ip).filter(Maquina.ativo.is_(True))
    equipamentos = db.query(Equipamento.id, Equipamento.nome, Equipamento.ip, Equipamento.tipo_id).filter(
        Equipamento.ativo.is_(True)
    )
    return [
        *(Registro("maquina", m.id, m.nome_maquina, None, extrair_ips(m.ip)) for m in maquinas),
        *(Registro("equipamento", e.id, e.nome, e.tipo_id, extrair_ips(e.ip)) for e in equipamentos),
    ]


def donos_por_ip(registros: list[Registro]) -> dict[str, list[Registro]]:
    donos: dict[str, list[Registro]] = {}
    for registro in registros:
        for ip in registro.ips:
            donos.setdefault(ip, []).append(registro)
    return donos


def pingar(ip: str) -> bool:
    windows = sys.platform == "win32"
    comando = ["ping", "-n", "1", "-w", "2000", ip] if windows else ["ping", "-c", "1", "-W", "2", ip]
    try:
        resultado = subprocess.run(comando, capture_output=True, timeout=10)
    except (OSError, subprocess.TimeoutExpired):
        return False
    if resultado.returncode != 0:
        return False
    # no Windows "host inacessível" também retorna 0; resposta de verdade traz TTL
    return not windows or b"TTL=" in resultado.stdout.upper()


def porta_responde(ip: str, porta: int) -> bool:
    try:
        with socket.create_connection((ip, porta), timeout=1):
            return True
    except ConnectionRefusedError:
        return True  # recusar a conexão também prova que o equipamento está ligado
    except OSError:
        return False


def responde(ip: str) -> bool:
    """Ping e, se não houver resposta, as portas: há máquina que bloqueia só o ping."""
    return pingar(ip) or any(porta_responde(ip, porta) for porta in PORTAS_ALTERNATIVAS)


def agora_utc() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def verificar(db: Session, ping: Callable[[str], bool] = responde) -> int:
    """Testa todos os endereços cadastrados e grava o resultado. Devolve quantos."""
    ips = sorted(donos_por_ip(listar_registros(db)))
    db.rollback()  # não segura transação de leitura enquanto espera a rede

    with ThreadPoolExecutor(PINGS_SIMULTANEOS) as executor:
        resultados = dict(zip(ips, executor.map(ping, ips)))
        # um pacote perdido não deve marcar a máquina como offline: tenta de novo
        sem_resposta = [ip for ip, online in resultados.items() if not online]
        resultados.update(zip(sem_resposta, executor.map(ping, sem_resposta)))

    agora = agora_utc()
    existentes = {s.ip: s for s in db.query(StatusRede)}
    for ip, online in resultados.items():
        status = existentes.pop(ip, None)
        if status is None:
            status = StatusRede(ip=ip)
            db.add(status)
        status.online = online
        status.verificado_em = agora
        if online:
            status.ultima_resposta_em = agora
    for obsoleto in existentes.values():  # endereços que saíram do cadastro
        db.delete(obsoleto)
    db.commit()
    return len(resultados)


def _iso(data: datetime | None) -> str | None:
    return f"{data.isoformat(timespec='seconds')}Z" if data else None


def _situacao(registro: Registro, status: dict[str, StatusRede]) -> str:
    if not registro.ips:
        return "sem_ip"
    if any(ip in status and status[ip].online for ip in registro.ips):
        return "online"
    if all(ip in status for ip in registro.ips):
        return "offline"
    return "desconhecido"  # cadastrado depois da última verificação


def montar_status(db: Session) -> dict:
    registros = listar_registros(db)
    donos = donos_por_ip(registros)
    status = {s.ip: s for s in db.query(StatusRede)}
    saida = []
    for r in registros:
        respostas = [status[ip].ultima_resposta_em for ip in r.ips if ip in status and status[ip].ultima_resposta_em]
        saida.append({
            "categoria": r.categoria,
            "id": r.id,
            "tipo_id": r.tipo_id,
            "situacao": _situacao(r, status),
            "ultima_resposta_em": _iso(max(respostas, default=None)),
            "conflitos": [
                {"ip": ip, "categoria": o.categoria, "id": o.id, "nome": o.nome}
                for ip in r.ips
                for o in donos[ip]
                if (o.categoria, o.id) != (r.categoria, r.id)
            ],
        })
    return {
        "intervalo_minutos": intervalo_minutos(),
        "verificado_em": _iso(max((s.verificado_em for s in status.values()), default=None)),
        "registros": saida,
    }


def buscar_conflitos(db: Session, texto_ip: str, categoria: str, id_atual: int | None) -> list[dict]:
    """Outros registros que já usam algum dos endereços informados."""
    donos = donos_por_ip(listar_registros(db))
    return [
        {"ip": ip, "categoria": o.categoria, "id": o.id, "nome": o.nome}
        for ip in extrair_ips(texto_ip)
        for o in donos.get(ip, [])
        if (o.categoria, o.id) != (categoria, id_atual)
    ]


def ids_por_situacao(db: Session, categoria: str, situacao: str) -> list[int]:
    """Filtro das listas: online, offline ou conflito."""
    return [
        r["id"]
        for r in montar_status(db)["registros"]
        if r["categoria"] == categoria
        and (bool(r["conflitos"]) if situacao == "conflito" else r["situacao"] == situacao)
    ]


# ------------------------------------------------------------------ verificação periódica

_parar = threading.Event()
_thread: threading.Thread | None = None


def intervalo_minutos() -> float:
    try:
        return float(os.getenv("PING_CHECK_MINUTES", "5"))
    except ValueError:
        return 5.0


def _laco(intervalo_s: float) -> None:
    if _parar.wait(10):  # dá tempo da API subir
        return
    while True:
        try:
            with SessionLocal() as db:
                verificar(db)
        except Exception:  # noqa: BLE001 - o laço não pode morrer por um erro pontual
            log.exception("[rede] falha na verificação periódica")
        if _parar.wait(intervalo_s):
            return


def iniciar_monitoramento() -> None:
    """A cada PING_CHECK_MINUTES (padrão 5; 0 desliga)."""
    global _thread
    minutos = intervalo_minutos()
    if minutos <= 0 or (_thread and _thread.is_alive()):
        return
    _parar.clear()
    _thread = threading.Thread(target=_laco, args=(minutos * 60,), name="monitor-rede", daemon=True)
    _thread.start()


def parar_monitoramento() -> None:
    _parar.set()
