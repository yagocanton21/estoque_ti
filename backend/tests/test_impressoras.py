def _criar(client, **extra):
    dados = {
        "nome": "Brother Adm",
        "setor": "Adm",
        "preco": {"inicio": "2026-01", "mensalidade": 900, "franquia_pb": 1000, "preco_pb": 0.05},
        "contador_inicial_pb": 5000,
    }
    dados.update(extra)
    resposta = client.post("/impressoras/", json=dados)
    assert resposta.status_code == 201, resposta.text
    return resposta.json()


def _lancar(client, impressora_id, mes, **dados):
    return client.put(f"/impressoras/{impressora_id}/leituras/{mes}", json=dados)


def test_franquia_cobra_so_o_excedente(client):
    impressora = _criar(client)

    janeiro = _lancar(client, impressora["id"], "2026-01", contador_pb=5800).json()["calculo"]
    fevereiro = _lancar(client, impressora["id"], "2026-02", contador_pb=7050, desconto_pb=50, extras=10).json()["calculo"]

    assert janeiro["paginas_pb"] == 800
    assert janeiro["total"] == 900
    assert fevereiro["paginas_pb"] == 1200
    assert fevereiro["total"] == 920  # 900 + 200 x 0,05 + 10


def test_colorida_por_clique_desconta_impostos(client):
    impressora = _criar(
        client,
        colorida=True,
        impostos_percentual=4.65,
        preco={"inicio": "2026-01", "mensalidade": 100, "preco_pb": 0.1, "preco_color": 0.5},
        contador_inicial_color=0,
    )

    calculo = _lancar(client, impressora["id"], "2026-01", contador_pb=6000, contador_color=1000).json()["calculo"]

    assert calculo["bruto"] == 700  # 100 + 1000 x 0,1 + 1000 x 0,5
    assert calculo["total"] == 667.45


def test_reajuste_nao_altera_meses_antigos(client):
    impressora = _criar(client)
    _lancar(client, impressora["id"], "2026-01", contador_pb=5100)
    _lancar(client, impressora["id"], "2026-02", contador_pb=5200)

    client.put(f"/impressoras/{impressora['id']}/precos", json={"inicio": "2026-02", "mensalidade": 950})

    resumo = client.get("/impressoras/resumo", params={"ano": 2026}).json()
    assert resumo["impressoras"][0]["totais"][:3] == [900, 950, None]
    assert resumo["total"] == 1850
    assert resumo["paginas"] == 200
    assert resumo["impressoras"][0]["paginas_mes"][:3] == [100, 100, None]


def test_mes_sem_leitura_usa_o_ultimo_contador(client):
    impressora = _criar(client)

    calculo = _lancar(client, impressora["id"], "2026-03", contador_pb=5300).json()["calculo"]

    assert calculo["paginas_pb"] == 300


def test_recusa_contador_fora_de_ordem(client):
    impressora = _criar(client)
    _lancar(client, impressora["id"], "2026-02", contador_pb=6000)

    menor = _lancar(client, impressora["id"], "2026-03", contador_pb=5999)
    maior = _lancar(client, impressora["id"], "2026-01", contador_pb=6001)

    assert menor.status_code == 400 and "menor que o anterior" in menor.json()["detail"]
    assert maior.status_code == 400 and "mês seguinte" in maior.json()["detail"]


def test_desativada_some_dos_meses_sem_lancamento(client):
    impressora = _criar(client)
    _lancar(client, impressora["id"], "2026-01", contador_pb=5100)
    client.put(f"/impressoras/{impressora['id']}", json={"nome": "Brother Adm", "setor": "Adm", "ativa": False})

    assert len(client.get("/impressoras/lancamentos", params={"mes": "2026-01"}).json()) == 1
    assert client.get("/impressoras/lancamentos", params={"mes": "2026-02"}).json() == []


def test_valor_da_fatura_aparece_no_resumo(client):
    impressora = _criar(client)

    linha = _lancar(client, impressora["id"], "2026-01", contador_pb=5100, valor_fatura=912.5).json()

    resumo = client.get("/impressoras/resumo", params={"ano": 2026}).json()
    assert linha["leitura"]["valor_fatura"] == 912.5
    assert resumo["impressoras"][0]["faturas"][:2] == [912.5, None]
    assert resumo["faturado"] == 912.5
    assert resumo["total"] == 900


def test_franquia_somada_no_contrato(client):
    comum = {"contrato": "21015", "franquia_compartilhada": True}
    principal = _criar(client, preco={"inicio": "2026-01", "mensalidade": 800, "franquia_pb": 1000, "preco_pb": 0.05},
                       contador_inicial_pb=0, **comum)
    extra = _criar(client, nome="Canon 2", preco={"inicio": "2026-01", "mensalidade": 200, "preco_pb": 0.05},
                   contador_inicial_pb=0, **comum)

    _lancar(client, principal["id"], "2026-01", contador_pb=900)
    _lancar(client, extra["id"], "2026-01", contador_pb=300)

    linhas = client.get("/impressoras/lancamentos", params={"mes": "2026-01"}).json()
    # 1200 páginas juntas, 200 acima da franquia: 10,00 de excedente rateado
    assert sum(l["calculo"]["valor_pb"] for l in linhas) == 10
    assert sum(l["calculo"]["total"] for l in linhas) == 1010


def test_exige_login(unauthenticated_client):
    assert unauthenticated_client.get("/impressoras/").status_code == 401


# --- PDFs dos contratos ---

PDF = b"%PDF-1.4\n%conteudo de teste\n"


def _enviar(client, impressora_id, nome="Contrato 123.pdf", conteudo=PDF):
    return client.post(f"/impressoras/{impressora_id}/contratos", files={"arquivo": (nome, conteudo, "application/pdf")})


def _pasta_temporaria(monkeypatch, tmp_path):
    import routers.impressoras as modulo
    monkeypatch.setattr(modulo, "DIRETORIO_CONTRATOS", tmp_path)


def test_pdf_do_contrato_envia_lista_baixa_e_remove(client, monkeypatch, tmp_path):
    _pasta_temporaria(monkeypatch, tmp_path)
    impressora = _criar(client)
    base = f"/impressoras/{impressora['id']}/contratos"

    assert client.get(base).json() == []
    assert _enviar(client, impressora["id"]).status_code == 201

    assert client.get(base).json() == [{"nome": "Contrato 123.pdf", "tamanho": len(PDF)}]
    baixado = client.get(f"{base}/Contrato 123.pdf")
    assert baixado.status_code == 200
    assert baixado.headers["content-type"] == "application/pdf"
    assert baixado.content == PDF

    assert client.delete(f"{base}/Contrato 123.pdf").status_code == 204
    assert client.get(base).json() == []
    assert client.get(f"{base}/Contrato 123.pdf").status_code == 404


def test_pdf_do_contrato_recusa_arquivo_invalido(client, monkeypatch, tmp_path):
    _pasta_temporaria(monkeypatch, tmp_path)
    impressora = _criar(client)

    assert _enviar(client, impressora["id"], nome="contrato.txt").status_code == 400
    assert _enviar(client, impressora["id"], nome="falso.pdf", conteudo=b"nao e pdf").status_code == 400
    assert _enviar(client, impressora["id"], nome=".pdf").status_code == 400
    assert _enviar(client, impressora["id"]).status_code == 201
    assert _enviar(client, impressora["id"]).status_code == 400  # mesmo nome de novo
    assert client.get(f"/impressoras/{impressora['id']}/contratos").json()[0]["nome"] == "Contrato 123.pdf"


def test_pdf_do_contrato_limita_o_tamanho(client, monkeypatch, tmp_path):
    import routers.impressoras as modulo
    _pasta_temporaria(monkeypatch, tmp_path)
    monkeypatch.setattr(modulo, "MAX_PDF_BYTES", 100)
    impressora = _criar(client)

    assert _enviar(client, impressora["id"], conteudo=PDF + b"x" * 200).status_code == 400
    assert client.get(f"/impressoras/{impressora['id']}/contratos").json() == []


def test_pdf_do_contrato_nao_sai_da_pasta_da_impressora(client, monkeypatch, tmp_path):
    _pasta_temporaria(monkeypatch, tmp_path)
    primeira = _criar(client)
    segunda = _criar(client, nome="Outra")
    (tmp_path / "segredo.pdf").write_bytes(PDF)
    _enviar(client, primeira["id"], nome="so-da-primeira.pdf")

    # nome com caminho não alcança arquivos fora da pasta
    assert client.get(f"/impressoras/{primeira['id']}/contratos/..%2Fsegredo.pdf").status_code in (400, 404)
    assert client.delete(f"/impressoras/{primeira['id']}/contratos/..%2Fsegredo.pdf").status_code in (400, 404)
    assert (tmp_path / "segredo.pdf").exists()
    # arquivo de uma impressora não aparece na outra
    assert client.get(f"/impressoras/{segunda['id']}/contratos").json() == []
    assert client.get(f"/impressoras/{segunda['id']}/contratos/so-da-primeira.pdf").status_code == 404
    # nome que não é PDF
    assert client.get(f"/impressoras/{primeira['id']}/contratos/estoque.db").status_code == 400


def test_pdf_do_contrato_exige_impressora_existente_e_login(client, monkeypatch, tmp_path):
    _pasta_temporaria(monkeypatch, tmp_path)

    assert client.get("/impressoras/999/contratos").status_code == 404
    assert _enviar(client, 999).status_code == 404

    impressora = _criar(client)
    client.headers.pop("Authorization", None)
    assert client.get(f"/impressoras/{impressora['id']}/contratos").status_code == 401


def test_lancamento_traz_vencimento_e_observacao(client):
    _criar(client, vencimento="2027-10-22", observacao="Contrato de teste")

    linha = client.get("/impressoras/lancamentos", params={"mes": "2026-01"}).json()[0]

    assert linha["vencimento"] == "2027-10-22"
    assert linha["observacao"] == "Contrato de teste"
