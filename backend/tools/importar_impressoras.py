"""Importa a aba 2026 da planilha de controle de impressoras.

Todos os valores (contadores, preços, mensalidades) vêm da própria planilha.
Sem --aplicar só mostra o que seria importado e confere os totais com a planilha.

Uso:
    python tools/importar_impressoras.py caminho/Impressoras.xlsx [--aplicar]
    docker compose exec -T api python /app/tools/importar_impressoras.py /data/Impressoras.xlsx --aplicar
"""
import argparse
import re
import sys
from datetime import date
from pathlib import Path

import openpyxl

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from database import SessionLocal  # noqa: E402
from models.impressora import Impressora, ImpressoraLeitura, ImpressoraPreco  # noqa: E402
from services.impressoras import calcular  # noqa: E402

ABA = "2026"
ANO = 2026
COLUNAS = "BCDEFGHIJKLM"  # janeiro a dezembro
REFERENCIA = re.compile(r"\b([PQR])(\d+)\b")

# Linhas de cada bloco da aba. "franquia": título, contador, cópias, excedente, extras, total.
BLOCOS_FRANQUIA = [
    ("Brother DCP-L5652", "Administrativo", date(2027, 10, 22), True, None, (3, 5, 6, 7, 11, 12)),
    ("Brother HL-L6402DW", "Faturamento", None, True,
     "Aditivo de 20/08/2025 troca este equipamento pela Kyocera. Conferir se ainda é cobrado.",
     (14, 16, 17, 18, 19, 20)),
    ("Kyocera PA5500x", "Faturamento", date(2028, 8, 20), True, None, (22, 24, 25, 26, 27, 28)),
    ("Canon IR1643IF", "Extrema", date(2028, 4, 9), True, None, (72, 74, 75, 76, 77, 78)),
    ("Brother MFC-L6912", "Gráfica", date(2029, 2, 18), True,
     "Vencimento estimado: 36 meses a partir da instalação.", (80, 82, 83, 84, 85, 86)),
]
# "clique": título, contador P&B, cópias, valor, contador color, cópias, valor, suporte, extras, bruto, impostos, líquido.
BLOCOS_CLIQUE = [
    ("Minolta BHC-258", "Administrativo", date(2028, 3, 24), True, None,
     (30, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42)),
    ("Minolta BHC-6100", "Gráfica", None, False, "Equipamento devolvido.",
     (44, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56)),
    ("Minolta C-7100 (I)", "Gráfica", date(2027, 8, 28), True, None,
     (58, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70)),
    ("Minolta C-7100 (II)", "Gráfica", date(2027, 8, 28), True, None,
     (88, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101)),
]


class Planilha:
    def __init__(self, caminho: str):
        self.formulas = openpyxl.load_workbook(caminho)[ABA]
        self.valores = openpyxl.load_workbook(caminho, data_only=True)[ABA]

    def formula(self, celula: str) -> str:
        return str(self.formulas[celula].value or "")

    def numero(self, celula: str) -> float | None:
        valor = self.valores[celula].value
        return float(valor) if isinstance(valor, (int, float)) else None

    def referencias(self, celula: str) -> list[float]:
        """Valores das células de preço (colunas P, Q, R) usadas pela fórmula."""
        return [self.numero(f"{coluna}{linha}") or 0 for coluna, linha in REFERENCIA.findall(self.formula(celula))]

    def contrato(self, linha: int) -> str | None:
        achado = re.search(r"Contrato:\s*([\w.]+)", self.formula(f"A{linha}"))
        return achado.group(1) if achado else None

    def copias(self, celula: str) -> tuple[int | None, int]:
        """(contador inicial escrito na fórmula, desconto de cópias)."""
        formula = self.formula(celula)
        if not formula.startswith("="):
            return None, 0
        termos = formula[1:].split("-")
        literais = [int(t) for t in termos if t.strip().isdigit()]
        if len(termos) - len(literais) == 1 and literais:
            return literais[0], sum(literais[1:])
        return None, sum(literais)


def _inteiro(valor: float | None) -> int | None:
    return None if valor is None else int(valor)


def _montar(planilha: Planilha, impressora: Impressora, linha_pb: int, copias_pb: int,
            linha_color: int | None, copias_color: int | None, linha_extras: int, linha_total: int, preco_do):
    """Cria as leituras e os preços do ano. Devolve os totais da planilha por mês."""
    inicial_pb, _ = planilha.copias(f"B{copias_pb}")
    inicial_color = planilha.copias(f"B{copias_color}")[0] if copias_color else None
    if inicial_pb is not None or inicial_color is not None:
        impressora.leituras.append(ImpressoraLeitura(
            mes=f"{ANO - 1}-12", contador_pb=inicial_pb, contador_color=inicial_color,
            desconto_pb=0, desconto_color=0, extras=0, cobrar=False,
        ))

    esperados: dict[str, float] = {}
    preco_atual = None
    for indice, coluna in enumerate(COLUNAS, start=1):
        mes = f"{ANO}-{indice:02d}"
        total = planilha.numero(f"{coluna}{linha_total}") or 0
        contador_pb = _inteiro(planilha.numero(f"{coluna}{linha_pb}"))
        contador_color = _inteiro(planilha.numero(f"{coluna}{linha_color}")) if linha_color else None
        cobrar = total > 0
        if not cobrar and contador_pb is None and contador_color is None:
            continue
        ajustada = None
        if cobrar:
            esperados[mes] = total
            preco, ajustada = preco_do(coluna, preco_atual)
            if preco != preco_atual:
                inicio = mes if preco_atual else f"{ANO}-01"
                impressora.precos.append(ImpressoraPreco(inicio=inicio, **preco))
                preco_atual = preco
        impressora.leituras.append(ImpressoraLeitura(
            mes=mes,
            contador_pb=contador_pb,
            contador_color=contador_color,
            desconto_pb=planilha.copias(f"{coluna}{copias_pb}")[1],
            desconto_color=planilha.copias(f"{coluna}{copias_color}")[1] if copias_color else 0,
            extras=(planilha.numero(f"{coluna}{linha_extras}") or 0) if cobrar else 0,
            mensalidade_ajustada=ajustada,
            cobrar=cobrar,
        ))
    return esperados


def ler_planilha(caminho: str) -> list[tuple[Impressora, dict[str, float]]]:
    planilha = Planilha(caminho)
    resultado = []

    for nome, setor, vencimento, ativa, observacao, linhas in BLOCOS_FRANQUIA:
        titulo, contador, copias, excedente, extras, total = linhas

        def preco_franquia(coluna, anterior, excedente=excedente, total=total):
            condicao = planilha.referencias(f"{coluna}{excedente}")
            mensalidade = planilha.referencias(f"{coluna}{total}")
            return {
                "mensalidade": mensalidade[-1] if mensalidade else (anterior or {}).get("mensalidade", 0),
                "franquia_pb": int(condicao[0]) if condicao else (anterior or {}).get("franquia_pb", 0),
                "preco_pb": condicao[-1] if condicao else (anterior or {}).get("preco_pb", 0),
                "franquia_color": 0,
                "preco_color": 0,
            }, None

        impressora = Impressora(
            nome=nome, setor=setor, contrato=planilha.contrato(titulo), vencimento=vencimento,
            colorida=False, impostos_percentual=0, ativa=ativa, observacao=observacao,
        )
        esperados = _montar(planilha, impressora, contador, copias, None, None, extras, total, preco_franquia)
        resultado.append((impressora, esperados))

    for nome, setor, vencimento, ativa, observacao, linhas in BLOCOS_CLIQUE:
        titulo, pb, copias_pb, valor_pb, color, copias_color, valor_color, suporte, extras, _, impostos, liquido = linhas

        def preco_clique(coluna, anterior, valor_pb=valor_pb, valor_color=valor_color, suporte=suporte):
            ref_pb = planilha.referencias(f"{coluna}{valor_pb}")
            ref_color = planilha.referencias(f"{coluna}{valor_color}")
            ref_suporte = planilha.referencias(f"{coluna}{suporte}")
            mensalidade = ref_suporte[-1] if ref_suporte else 0
            # mês proporcional: a fórmula multiplica a mensalidade por uma fração
            ajustada = None
            if "*" in planilha.formula(f"{coluna}{suporte}"):
                ajustada = round(planilha.numero(f"{coluna}{suporte}") or 0, 2)
            return {
                "mensalidade": mensalidade,
                "franquia_pb": 0,
                "preco_pb": ref_pb[-1] if ref_pb else (anterior or {}).get("preco_pb", 0),
                "franquia_color": 0,
                "preco_color": ref_color[-1] if ref_color else (anterior or {}).get("preco_color", 0),
            }, ajustada

        retido = 4.65 if any("4.65" in planilha.formula(f"{c}{impostos}") for c in COLUNAS) else 0
        impressora = Impressora(
            nome=nome, setor=setor, contrato=planilha.contrato(titulo), vencimento=vencimento,
            colorida=True, impostos_percentual=retido, ativa=ativa, observacao=observacao,
        )
        esperados = _montar(planilha, impressora, pb, copias_pb, color, copias_color, extras, liquido, preco_clique)
        resultado.append((impressora, esperados))

    return resultado


def main() -> int:
    argumentos = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    argumentos.add_argument("planilha")
    argumentos.add_argument("--aplicar", action="store_true", help="grava no banco")
    opcoes = argumentos.parse_args()

    importadas = ler_planilha(opcoes.planilha)
    divergencias = 0
    for impressora, esperados in importadas:
        calculados = {l.mes: calcular(impressora, l)["total"] for l in impressora.leituras if l.cobrar}
        print(f"{impressora.nome:22} planilha {sum(esperados.values()):12.2f}  sistema {sum(calculados.values()):12.2f}"
              f"  preços: {', '.join(p.inicio for p in impressora.precos)}")
        for mes, esperado in esperados.items():
            if abs(calculados[mes] - esperado) > 0.011:
                divergencias += 1
                print(f"    diferença em {mes}: planilha {esperado:.2f}, sistema {calculados[mes]:.2f}")
    print(f"{len(importadas)} impressoras, {divergencias} meses com diferença")

    if not opcoes.aplicar:
        print("Nada gravado. Use --aplicar para importar.")
        return 0
    with SessionLocal() as db:
        if db.query(Impressora).count():
            print("Já existem impressoras cadastradas; importação cancelada.")
            return 1
        db.add_all([impressora for impressora, _ in importadas])
        db.commit()
    print("Importação concluída.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
