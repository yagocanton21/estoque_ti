def cotacao(fornecedor, preco, frete=0, selecionado=False):
    return {"fornecedor": fornecedor, "preco_unitario": preco, "frete": frete, "selecionado": selecionado}


def test_cria_pedido_com_cotacoes_e_marca_a_menor(client):
    resposta = client.post("/lista-compras/cotacao", json={
        "nome": " SSD 480GB ",
        "quantidade": 2,
        # menor total com 2 unidades: Beta (200) contra Alfa (210)
        "orcamentos": [cotacao("Alfa", 90, 30), cotacao("Beta", 100)],
    })
    assert resposta.status_code == 201
    pedido = resposta.json()
    assert pedido["nome"] == "SSD 480GB"
    assert pedido["status"] == "pendente"
    assert [o["fornecedor"] for o in pedido["orcamentos"] if o["selecionado"]] == ["Beta"]


def test_respeita_vencedora_escolhida_e_valida_limites(client):
    base = {"nome": "Monitor", "quantidade": 1}
    escolhida = client.post("/lista-compras/cotacao", json={
        **base, "orcamentos": [cotacao("Cara", 500, selecionado=True), cotacao("Barata", 400)],
    }).json()
    assert [o["fornecedor"] for o in escolhida["orcamentos"] if o["selecionado"]] == ["Cara"]

    for invalidas in ([], [cotacao("A", 1)] * 4, [cotacao("A", 1, selecionado=True)] * 2, [cotacao("A", 0)]):
        assert client.post("/lista-compras/cotacao", json={**base, "orcamentos": invalidas}).status_code == 422
    assert len(client.get("/lista-compras/").json()) == 1


def test_item_duplicado_nao_deixa_registro_pela_metade(client):
    item = client.post("/itens/", json={"nome": "Mouse", "quantidade": 0}).json()
    corpo = {"nome": "Mouse", "item_id": item["id"], "orcamentos": [cotacao("A", 10)]}
    assert client.post("/lista-compras/cotacao", json=corpo).status_code == 201
    assert client.post("/lista-compras/cotacao", json=corpo).status_code == 409
    assert client.post("/lista-compras/cotacao", json={**corpo, "item_id": 999}).status_code == 404
    pedidos = client.get("/lista-compras/").json()
    assert len(pedidos) == 1 and len(pedidos[0]["orcamentos"]) == 1


def test_cota_pedido_existente_uma_unica_vez(client):
    pedido = client.post("/lista-compras/", json={"nome": "Teclado"}).json()
    corpo = {"quantidade": 3, "orcamentos": [cotacao("A", 50)]}
    resposta = client.post(f"/lista-compras/{pedido['id']}/cotacao", json=corpo)
    assert resposta.status_code == 201
    assert resposta.json()["quantidade"] == 3
    assert resposta.json()["orcamentos"][0]["selecionado"] is True
    assert client.post(f"/lista-compras/{pedido['id']}/cotacao", json=corpo).status_code == 409
    assert client.post("/lista-compras/999/cotacao", json=corpo).status_code == 404
