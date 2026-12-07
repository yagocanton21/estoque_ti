def _item(client, **extra):
    dados = {"nome": "Mouse", "quantidade": 0, **extra}
    resposta = client.post("/itens/", json=dados)
    assert resposta.status_code == 201, resposta.text
    return resposta.json()


def _compra(client, item_id, quantidade, preco, frete=0):
    resposta = client.post("/lista-compras/cotacao", json={
        "item_id": item_id, "nome": "Mouse", "quantidade": quantidade,
        "orcamentos": [{"fornecedor": "Loja", "preco_unitario": preco, "frete": frete}],
    })
    assert resposta.status_code == 201, resposta.text
    return resposta.json()["id"]


def test_valor_em_estoque_avisa_itens_sem_preco(client):
    _item(client, quantidade=3, preco_unitario=10.5)
    _item(client, nome="Teclado", quantidade=2)
    _item(client, nome="Cabo", quantidade=0)

    resumo = client.get("/itens/resumo-financeiro").json()
    assert resumo["valor_estoque"] == 31.5
    assert resumo["itens_sem_preco"] == 1  # o Cabo não tem unidade parada
    assert len(resumo["meses"]) == 6


def test_entrega_atualiza_preco_e_entra_no_gasto_do_mes(client):
    item = _item(client, preco_unitario=10)
    compra = _compra(client, item["id"], 4, 25, frete=8)
    assert client.get("/itens/resumo-financeiro").json()["meses"][0]["total"] == 0  # ainda pendente

    assert client.post(f"/lista-compras/{compra}/entregar").status_code == 200

    assert client.get(f"/itens/{item['id']}").json()["preco_unitario"] == 25
    resumo = client.get("/itens/resumo-financeiro").json()
    assert resumo["meses"][0] == {"mes": resumo["meses"][0]["mes"], "total": 108, "compras": 1, "compras_sem_preco": 0}
    assert resumo["valor_estoque"] == 100


def test_entrega_faz_a_media_com_o_estoque(client):
    item = _item(client, quantidade=4, preco_unitario=200)
    compra = _compra(client, item["id"], 4, 301)
    assert client.post(f"/lista-compras/{compra}/entregar").status_code == 200

    atualizado = client.get(f"/itens/{item['id']}").json()
    assert atualizado["quantidade"] == 8
    assert atualizado["preco_unitario"] == 250.5


def test_editar_sem_enviar_preco_mantem_o_preco(client):
    item = _item(client, preco_unitario=10)
    dados = {"nome": "Mouse novo", "quantidade": 0}
    assert client.put(f"/itens/{item['id']}", json=dados).json()["preco_unitario"] == 10
    assert client.put(f"/itens/{item['id']}", json={**dados, "preco_unitario": None}).json()["preco_unitario"] is None
    assert client.put(f"/itens/{item['id']}", json={**dados, "preco_unitario": -1}).status_code == 422
