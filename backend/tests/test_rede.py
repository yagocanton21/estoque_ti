import pytest

from database import SessionLocal
from services import rede


def maquina(client, nome, ip):
    return client.post("/relacao-ips/", json={"nome_maquina": nome, "ip": ip}).json()["id"]


def equipamento(client, nome, ip):
    tipo = client.post("/equipamentos/tipos", json={"nome": f"Tipo {nome}"}).json()["id"]
    return client.post("/equipamentos/", json={"tipo_id": tipo, "nome": nome, "ip": ip}).json()["id"]


def verificar(respondem):
    with SessionLocal() as db:
        return rede.verificar(db, ping=lambda ip: ip in respondem)


def registros(client):
    return {(r["categoria"], r["id"]): r for r in client.get("/rede/status").json()["registros"]}


def test_extrai_enderecos_do_campo_livre():
    assert rede.extrair_ips("192.168.10.8, 192.168.10.21") == ("192.168.10.8", "192.168.10.21")
    assert rede.extrair_ips("Arthi Escritório") == ()
    assert rede.extrair_ips("USB") == ()
    assert rede.extrair_ips(None) == ()
    assert rede.extrair_ips("10.0.0.1 / 10.0.0.1") == ("10.0.0.1",)


def test_conflito_entre_maquina_e_equipamento_ignora_texto_repetido(client):
    pc = maquina(client, "PC-01", "10.0.0.1, 10.0.0.2")
    ap = equipamento(client, "AP-01", "10.0.0.2")
    maquina(client, "NOTE-01", "Arthi Escritório")
    maquina(client, "NOTE-02", "Arthi Escritório")

    dados = registros(client)
    assert [c["nome"] for c in dados[("maquina", pc)]["conflitos"]] == ["AP-01"]
    assert [c["nome"] for c in dados[("equipamento", ap)]["conflitos"]] == ["PC-01"]
    assert sum(bool(r["conflitos"]) for r in dados.values()) == 2

    consulta = "/rede/conflitos?ip=10.0.0.2&categoria=maquina"
    assert {c["nome"] for c in client.get(consulta).json()} == {"PC-01", "AP-01"}
    assert [c["nome"] for c in client.get(f"{consulta}&id={pc}").json()] == ["AP-01"]
    assert client.get("/rede/conflitos?ip=Arthi&categoria=maquina").json() == []


def test_online_offline_e_ultima_resposta(client):
    ligado = maquina(client, "LIGADO", "10.0.0.1")
    desligado = maquina(client, "DESLIGADO", "10.0.0.2")
    duplo = maquina(client, "DUPLO", "10.0.0.3, 10.0.0.4")
    wifi = maquina(client, "WIFI", "Arthi Escritório")
    assert registros(client)[("maquina", ligado)]["situacao"] == "desconhecido"

    assert verificar({"10.0.0.1", "10.0.0.4"}) == 4
    dados = registros(client)
    situacoes = {i: dados[("maquina", i)]["situacao"] for i in (ligado, desligado, duplo, wifi)}
    assert situacoes == {ligado: "online", desligado: "offline", duplo: "online", wifi: "sem_ip"}
    primeira = dados[("maquina", ligado)]["ultima_resposta_em"]
    assert primeira.endswith("Z")

    verificar(set())
    depois = registros(client)[("maquina", ligado)]
    assert depois["situacao"] == "offline"
    assert depois["ultima_resposta_em"] == primeira


def test_repete_o_ping_antes_de_marcar_offline(client):
    pc = maquina(client, "INSTAVEL", "10.0.0.9")
    tentativas = []

    def responde_na_segunda(ip):
        tentativas.append(ip)
        return len(tentativas) > 1

    with SessionLocal() as db:
        rede.verificar(db, ping=responde_na_segunda)
    assert registros(client)[("maquina", pc)]["situacao"] == "online"


def test_filtros_das_listas(client):
    on = maquina(client, "ON", "10.0.0.1")
    off = maquina(client, "OFF", "10.0.0.2")
    ap = equipamento(client, "AP", "10.0.0.2")
    verificar({"10.0.0.1"})

    def ids(url):
        return [i["id"] for i in client.get(url).json()["items"]]

    assert ids("/relacao-ips/?situacao=online") == [on]
    assert ids("/relacao-ips/?situacao=offline") == [off]
    assert ids("/relacao-ips/?situacao=conflito") == [off]
    tipo = client.get("/equipamentos/tipos").json()[0]["id"]
    assert ids(f"/equipamentos/?tipo_id={tipo}&situacao=offline") == [ap]
    assert ids(f"/equipamentos/?tipo_id={tipo}&situacao=online") == []


def test_status_exige_login(unauthenticated_client):
    assert unauthenticated_client.get("/rede/status").status_code == 401


def test_maquina_que_bloqueia_ping_conta_pela_porta(monkeypatch):
    monkeypatch.setattr(rede, "pingar", lambda ip: False)
    monkeypatch.setattr(rede, "porta_responde", lambda ip, porta: ip == "10.0.0.1" and porta == 5900)
    assert rede.responde("10.0.0.1") is True
    assert rede.responde("10.0.0.2") is False


@pytest.mark.parametrize("erro, esperado", [(ConnectionRefusedError, True), (TimeoutError, False)])
def test_porta_recusada_conta_como_ligada_e_silencio_nao(monkeypatch, erro, esperado):
    def conectar(*args, **kwargs):
        raise erro()

    monkeypatch.setattr(rede.socket, "create_connection", conectar)
    assert rede.porta_responde("10.0.0.1", 445) is esperado
