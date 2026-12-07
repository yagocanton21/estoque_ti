import concurrent.futures
from datetime import date, datetime, timedelta, timezone

from fastapi.testclient import TestClient

from models.licenca import proxima_data_do_dia

from main import app
from services.auth import criar_token_acesso


def _assinatura(**extra):
    dados = {
        "ferramenta": "claude",
        "nome": "Claude Max - TI",
        "plano": "Max 5x",
        "tipo": "equipe",
        "conta_titular": "ti@empresa.com",
        "vagas": 3,
        "valor": 600,
        "ciclo": "mensal",
        "forma_pagamento": "cartao_empresa",
        "cartao_final": "4321",
    }
    dados.update(extra)
    return dados


def _criar(client, **extra):
    resposta = client.post("/licencas/", json=_assinatura(**extra))
    assert resposta.status_code == 201, resposta.text
    return resposta.json()


def test_cria_assinatura_com_membros(client):
    criada = _criar(client, membros=[{"pessoa": " Ana Souza "}, {"pessoa": "Bruno", "conta_usada": "bruno@x.com"}])

    assert criada["nome"] == "Claude Max - TI"
    assert [m["pessoa"] for m in criada["membros"]] == ["Bruno", "Ana Souza"]  # sem conta vai ao fim
    assert criada["custo_mensal"] == 600
    assert criada["custo_por_pessoa"] == 300
    assert criada["status"] == "ativa"


def test_cria_assinatura_sem_membros(client):
    criada = _criar(client, tipo="familia", vagas=1)
    assert criada["membros"] == []
    assert criada["custo_por_pessoa"] is None


def test_individual_custa_o_valor_todo_para_uma_pessoa(client):
    criada = _criar(client, tipo="individual", vagas=1, valor=114)
    assert criada["custo_por_pessoa"] == 114


def test_recusa_dados_invalidos(client):
    casos = [
        _assinatura(valor=0),
        _assinatura(valor=-10),
        _assinatura(cartao_final="12a4"),
        _assinatura(cartao_final="123"),
        _assinatura(forma_pagamento="pix", cartao_final="1234"),
        _assinatura(tipo="individual", vagas=2),
        _assinatura(ferramenta="bard"),
        _assinatura(nome=" a "),
        _assinatura(vagas=1, membros=[{"pessoa": "Ana"}, {"pessoa": "Bia"}]),
        _assinatura(membros=[{"pessoa": "Ana"}, {"pessoa": "ANA"}]),
    ]
    for dados in casos:
        assert client.post("/licencas/", json=dados).status_code == 422, dados


def test_pix_sem_cartao_final_e_aceito(client):
    criada = _criar(client, forma_pagamento="pix", cartao_final=None)
    assert criada["cartao_final"] is None


def test_membro_alem_das_vagas_e_recusado(client):
    criada = _criar(client, vagas=2, membros=[{"pessoa": "Ana"}])

    assert client.post(f"/licencas/{criada['id']}/membros", json={"pessoa": "Bruno"}).status_code == 201
    resposta = client.post(f"/licencas/{criada['id']}/membros", json={"pessoa": "Carla"})
    assert resposta.status_code == 400
    assert resposta.json()["detail"] == "Assinatura sem vagas livres"


def test_membro_ativo_repetido_e_recusado(client):
    criada = _criar(client, membros=[{"pessoa": "Ana Souza"}])
    resposta = client.post(f"/licencas/{criada['id']}/membros", json={"pessoa": "ana souza"})
    assert resposta.status_code == 400


def test_remover_membro_libera_vaga_e_guarda_historico(client):
    criada = _criar(client, vagas=1, tipo="individual", membros=[{"pessoa": "Ana"}])
    membro_id = criada["membros"][0]["id"]

    removido = client.delete(f"/licencas/{criada['id']}/membros/{membro_id}")
    assert removido.status_code == 200
    assert removido.json()["ativo"] is False
    assert removido.json()["removido_em"] is not None

    assert client.delete(f"/licencas/{criada['id']}/membros/{membro_id}").status_code == 400
    # a mesma pessoa pode voltar depois de removida
    assert client.post(f"/licencas/{criada['id']}/membros", json={"pessoa": "Ana"}).status_code == 201

    detalhe = client.get(f"/licencas/{criada['id']}").json()
    assert len(detalhe["membros"]) == 1
    assert len(detalhe["membros_removidos"]) == 1


def test_editar_membro(client):
    criada = _criar(client, membros=[{"pessoa": "Ana"}, {"pessoa": "Bruno"}])
    ana, bruno = criada["membros"]

    resposta = client.put(f"/licencas/{criada['id']}/membros/{ana['id']}", json={"pessoa": "Ana Souza", "desde": "2026-01-10"})
    assert resposta.status_code == 200
    assert resposta.json()["pessoa"] == "Ana Souza"
    assert resposta.json()["desde"] == "2026-01-10"

    repetido = client.put(f"/licencas/{criada['id']}/membros/{ana['id']}", json={"pessoa": "BRUNO"})
    assert repetido.status_code == 400
    assert client.put(f"/licencas/{criada['id']}/membros/999", json={"pessoa": "X Y"}).status_code == 404


def test_nao_reduz_vagas_abaixo_dos_membros(client):
    criada = _criar(client, vagas=3, membros=[{"pessoa": "Ana"}, {"pessoa": "Bruno"}])

    resposta = client.put(f"/licencas/{criada['id']}", json=_assinatura(vagas=1, tipo="familia"))
    assert resposta.status_code == 400

    resposta = client.put(f"/licencas/{criada['id']}", json=_assinatura(vagas=2, tipo="familia", valor=99.9))
    assert resposta.status_code == 200
    assert resposta.json()["vagas"] == 2
    assert resposta.json()["valor"] == 99.9


def test_atualizar_e_excluir_inexistente(client):
    assert client.put("/licencas/999", json=_assinatura()).status_code == 404
    assert client.delete("/licencas/999").status_code == 404
    assert client.get("/licencas/999").status_code == 404
    assert client.post("/licencas/999/membros", json={"pessoa": "Ana"}).status_code == 404


def test_excluir_apaga_membros(client):
    criada = _criar(client, membros=[{"pessoa": "Ana"}])
    assert client.delete(f"/licencas/{criada['id']}").status_code == 204
    assert client.get(f"/licencas/{criada['id']}").status_code == 404


def test_lista_esconde_canceladas_e_filtra(client):
    _criar(client, nome="Claude Equipe", membros=[{"pessoa": "Marcos Lima"}])
    _criar(client, nome="ChatGPT Plus", ferramenta="chatgpt", forma_pagamento="pix", cartao_final=None)
    _criar(client, nome="Gemini antigo", ferramenta="gemini", status="cancelada")

    nomes = lambda r: [a["nome"] for a in r.json()]  # noqa: E731
    assert nomes(client.get("/licencas/")) == ["ChatGPT Plus", "Claude Equipe"]
    assert nomes(client.get("/licencas/?status=cancelada")) == ["Gemini antigo"]
    assert nomes(client.get("/licencas/?ferramenta=chatgpt")) == ["ChatGPT Plus"]
    assert nomes(client.get("/licencas/?forma_pagamento=pix")) == ["ChatGPT Plus"]
    assert nomes(client.get("/licencas/?q=marcos")) == ["Claude Equipe"]
    assert nomes(client.get("/licencas/?q=ti@empresa")) == ["ChatGPT Plus", "Claude Equipe"]
    assert client.get("/licencas/?status=invalido").status_code == 422


def test_lista_agrupa_por_ferramenta_e_plano(client):
    _criar(client, nome="Gabriel", plano="Pro")
    _criar(client, nome="Impacto", ferramenta="gemini", plano="AI Pro")
    _criar(client, nome="Ana", plano="Max 5x")
    _criar(client, nome="Nelson", plano="Pro")

    nomes = [a["nome"] for a in client.get("/licencas/").json()]
    assert nomes == ["Ana", "Gabriel", "Nelson", "Impacto"]


def test_resumo(client):
    hoje = datetime.now(timezone(timedelta(hours=-3))).date()
    _criar(client, valor=600, vagas=3, membros=[{"pessoa": "Ana"}, {"pessoa": "Bruno"}],
           dia_cobranca=(hoje + timedelta(days=3)).day)
    _criar(client, ferramenta="chatgpt", valor=1200, ciclo="anual", tipo="familia", vagas=2,
           membros=[{"pessoa": "ana"}], proxima_renovacao=(hoje - timedelta(days=1)).isoformat())
    _criar(client, ferramenta="gemini", valor=100, tipo="individual", vagas=1, status="teste",
           proxima_renovacao=(hoje + timedelta(days=30)).isoformat())
    _criar(client, ferramenta="gemini", valor=999, status="cancelada", membros=[{"pessoa": "Zé"}])
    _criar(client, ferramenta="copilot", valor=999, status="suspensa")

    resumo = client.get("/licencas/resumo").json()
    assert resumo["custo_mensal"] == 800  # 600 + 1200/12 + 100
    assert resumo["assinaturas_ativas"] == 3
    assert resumo["pessoas_atendidas"] == 3  # Ana e ana são a mesma pessoa; a individual conta 1
    assert resumo["vagas_livres"] == 2  # 1 + 1; a individual não tem vagas
    assert resumo["renovacoes_proximas"] == 2
    assert resumo["por_ferramenta"][0] == {"ferramenta": "claude", "assinaturas": 1, "custo_mensal": 600}


def test_resumo_por_ferramenta(client):
    _criar(client, ferramenta="office365", valor=500, vagas=10, membros=[{"pessoa": "Ana"}])
    _criar(client, ferramenta="office365", valor=1200, ciclo="anual", vagas=5)
    _criar(client, ferramenta="claude", valor=600)

    resumo = client.get("/licencas/resumo?ferramenta=office365").json()
    assert resumo["custo_mensal"] == 600  # 500 + 1200/12
    assert resumo["assinaturas_ativas"] == 2
    assert resumo["vagas_total"] == 15
    assert resumo["pessoas_atendidas"] == 1


def test_valor_por_vaga_calcula_o_total(client):
    criada = _criar(client, vagas=34, valor=1, valor_por_vaga=110.88)
    assert criada["valor"] == 3769.92

    dados = _assinatura(vagas=35, valor=1, valor_por_vaga=110.88)
    dados.pop("membros", None)
    atualizada = client.put(f"/licencas/{criada['id']}", json=dados).json()
    assert atualizada["valor"] == 3880.8
    assert atualizada["valor_por_vaga"] == 110.88


def test_membros_em_ordem_numerica_da_conta(client):
    criada = _criar(client, vagas=4, membros=[
        {"pessoa": "Sem conta"},
        {"pessoa": "Dez", "conta_usada": "licenca10@empresa.com"},
        {"pessoa": "Dois", "conta_usada": "licenca2@empresa.com"},
        {"pessoa": "Um", "conta_usada": "Licenca1@empresa.com"},
    ])
    assert [m["pessoa"] for m in criada["membros"]] == ["Um", "Dois", "Dez", "Sem conta"]


def test_total_de_internet(client):
    _criar(client, ferramenta="internet", nome="Provedor A", tipo="individual", vagas=1, valor=300)
    _criar(client, ferramenta="internet", nome="Provedor B", tipo="individual", vagas=1, valor=199.9)
    _criar(client, ferramenta="claude", valor=600)

    resumo = client.get("/licencas/resumo?ferramenta=internet").json()
    assert resumo["custo_mensal"] == 499.9
    assert resumo["assinaturas_ativas"] == 2


def test_resumo_vazio(client):
    resumo = client.get("/licencas/resumo").json()
    assert resumo == {
        "custo_mensal": 0,
        "assinaturas_ativas": 0,
        "pessoas_atendidas": 0,
        "vagas_total": 0,
        "vagas_livres": 0,
        "renovacoes_proximas": 0,
        "por_ferramenta": [],
    }


def test_membros_simultaneos_nao_passam_das_vagas(client):
    criada = _criar(client, vagas=3)
    token, _ = criar_token_acesso("admin_teste")

    def adicionar(indice):
        with TestClient(app, headers={"Authorization": f"Bearer {token}"}) as local:
            return local.post(f"/licencas/{criada['id']}/membros", json={"pessoa": f"Pessoa {indice}"}).status_code

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as executor:
        codigos = list(executor.map(adicionar, range(8)))

    assert codigos.count(201) == 3
    assert codigos.count(400) == 5
    assert len(client.get(f"/licencas/{criada['id']}").json()["membros"]) == 3


def test_rotas_exigem_login(unauthenticated_client):
    assert unauthenticated_client.get("/licencas/").status_code == 401
    assert unauthenticated_client.get("/licencas/resumo").status_code == 401
    assert unauthenticated_client.post("/licencas/", json=_assinatura()).status_code == 401


def test_forma_de_pagamento_outra_exige_descricao(client):
    sem_texto = _assinatura(forma_pagamento="outro", cartao_final=None)
    assert client.post("/licencas/", json=sem_texto).status_code == 422
    assert client.post("/licencas/", json={**sem_texto, "forma_pagamento_outra": "   "}).status_code == 422

    criada = _criar(client, forma_pagamento="outro", cartao_final=None, forma_pagamento_outra=" Cartão do dono ")
    assert criada["forma_pagamento_outra"] == "Cartão do dono"


def test_descricao_outra_some_ao_trocar_a_forma(client):
    criada = _criar(client, forma_pagamento="outro", cartao_final=None, forma_pagamento_outra="Pix do Nelson")
    resposta = client.put(f"/licencas/{criada['id']}", json=_assinatura(forma_pagamento="pix", cartao_final=None, forma_pagamento_outra="Pix do Nelson"))
    assert resposta.status_code == 200
    assert resposta.json()["forma_pagamento_outra"] is None


def test_proxima_data_do_dia():
    assert proxima_data_do_dia(10, date(2026, 12, 2)) == date(2026, 12, 10)
    assert proxima_data_do_dia(2, date(2026, 12, 2)) == date(2026, 12, 2)
    assert proxima_data_do_dia(1, date(2026, 12, 2)) == date(2027, 1, 1)
    assert proxima_data_do_dia(31, date(2027, 2, 10)) == date(2027, 2, 28)
    assert proxima_data_do_dia(31, date(2028, 2, 10)) == date(2028, 2, 29)
    assert proxima_data_do_dia(30, date(2027, 1, 31)) == date(2027, 2, 28)


def test_mensal_guarda_so_o_dia_e_anual_a_data(client):
    mensal = _criar(client, ciclo="mensal", dia_cobranca=15, proxima_renovacao="2027-03-01")
    assert mensal["dia_cobranca"] == 15
    assert mensal["proxima_renovacao"] is None
    assert mensal["proxima_cobranca"][8:10] == "15"

    anual = _criar(client, ciclo="anual", dia_cobranca=15, proxima_renovacao="2027-03-01")
    assert anual["dia_cobranca"] is None
    assert anual["proxima_cobranca"] == "2027-03-01"

    assert client.post("/licencas/", json=_assinatura(dia_cobranca=32)).status_code == 422
    assert client.post("/licencas/", json=_assinatura(dia_cobranca=0)).status_code == 422
