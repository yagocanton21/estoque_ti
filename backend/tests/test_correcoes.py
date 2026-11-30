from routers import auth as router_auth
from routers import itens as router_itens


def criar_item(client, nome="Mouse USB", quantidade=2):
    return client.post("/itens/", json={"nome": nome, "quantidade": quantidade}).json()


def test_entrega_soma_estoque_uma_unica_vez_e_vincula_pelo_nome(client):
    item = criar_item(client)
    compra = client.post("/lista-compras/", json={"nome": "  mouse   usb ", "quantidade": 3}).json()

    entregue = client.post(f"/lista-compras/{compra['id']}/entregar")
    assert entregue.status_code == 200
    assert entregue.json()["status"] == "entregue"
    assert entregue.json()["item_id"] == item["id"]
    assert entregue.json()["data_compra"]

    assert client.post(f"/lista-compras/{compra['id']}/entregar").status_code == 409
    assert client.get(f"/itens/{item['id']}").json()["quantidade"] == 5
    assert len(client.get("/movimentacoes/").json()) == 1


def test_entrega_sem_cadastro_no_estoque(client):
    compra = client.post("/lista-compras/", json={"nome": "Cadeira"}).json()
    resposta = client.post(f"/lista-compras/{compra['id']}/entregar")
    assert resposta.status_code == 200
    assert resposta.json()["item_id"] is None
    assert client.post("/lista-compras/999/entregar").status_code == 404


def test_lista_de_compras_recusa_item_inexistente_e_duplicado(client):
    item = criar_item(client)
    corpo = {"nome": "Mouse USB", "item_id": item["id"]}
    assert client.post("/lista-compras/", json={**corpo, "item_id": 999}).status_code == 404
    assert client.post("/lista-compras/", json=corpo).status_code == 201
    assert client.post("/lista-compras/", json=corpo).status_code == 409


def test_filtro_de_pendentes_considera_todas_as_paginas(client):
    for numero in range(12):
        client.post("/lista-compras/", json={"nome": f"Cabo {numero}"})
    alvo = client.post("/lista-compras/", json={"nome": "Monitor"}).json()
    client.post(f"/lista-compras/{alvo['id']}/orcamentos", json={"fornecedor": "Kalunga", "preco_unitario": 10})
    client.put(f"/lista-compras/{alvo['id']}", json={"status": "comprado"})

    for filtro in ("q=monit", "q=kalunga", "status=comprado"):
        dados = client.get(f"/lista-compras/pendentes/paginado?{filtro}").json()
        assert dados["total"] == 1
        assert dados["items"][0]["id"] == alvo["id"]


def test_foto_url_maliciosa_nao_apaga_arquivos(client, tmp_path, monkeypatch):
    uploads = tmp_path / "uploads"
    uploads.mkdir()
    banco = tmp_path / "estoque.db"
    banco.write_text("dados")
    monkeypatch.setattr(router_itens, "DIRETORIO_UPLOADS", str(uploads))

    for url in ("/uploads/../estoque.db", str(banco), "estoque.db"):
        item = client.post("/itens/", json={"nome": "Alvo", "quantidade": 0, "foto_url": url}).json()
        assert client.delete(f"/itens/{item['id']}").status_code == 204
    assert banco.exists()


def test_foto_propria_do_item_e_apagada(client, tmp_path, monkeypatch):
    monkeypatch.setattr(router_itens, "DIRETORIO_UPLOADS", str(tmp_path))
    item = criar_item(client, quantidade=0)
    foto = tmp_path / f"{item['id']}_foto.jpg"
    foto.write_text("x")
    client.put(f"/itens/{item['id']}", json={"nome": "Mouse USB", "quantidade": 0, "foto_url": f"/uploads/{foto.name}"})
    assert client.delete(f"/itens/{item['id']}").status_code == 204
    assert not foto.exists()


def test_login_com_acento_e_limite_de_tentativas(unauthenticated_client, monkeypatch):
    router_auth._falhas_login.clear()
    monkeypatch.setenv("AUTH_PASSWORD", "senhação_123")
    certo = {"username": "admin_teste", "password": "senhação_123"}
    errado = {**certo, "password": "errada_á"}

    assert unauthenticated_client.post("/auth/login", json=certo).status_code == 200
    for _ in range(router_auth.MAX_FALHAS_LOGIN):
        assert unauthenticated_client.post("/auth/login", json=errado).status_code == 401
    assert unauthenticated_client.post("/auth/login", json=certo).status_code == 429
    router_auth._falhas_login.clear()
