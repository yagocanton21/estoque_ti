import os
import time

ROTA = "/sistema/backup-diario"


def test_exige_autenticacao(unauthenticated_client):
    assert unauthenticated_client.get(ROTA).status_code == 401


def test_sem_pasta_de_backups_nao_avisa(client, tmp_path, monkeypatch):
    monkeypatch.setenv("BACKUP_DIR", str(tmp_path / "nao_existe"))
    assert client.get(ROTA).json() == {"atrasado": False, "ultimo": None}


def test_sem_nenhum_backup_concluido_avisa(client, tmp_path, monkeypatch):
    monkeypatch.setenv("BACKUP_DIR", str(tmp_path))
    assert client.get(ROTA).json() == {"atrasado": True, "ultimo": None}


def test_backup_recente_e_antigo(client, tmp_path, monkeypatch):
    monkeypatch.setenv("BACKUP_DIR", str(tmp_path))
    marca = tmp_path / "ultimo_diario_ok"
    marca.touch()
    assert client.get(ROTA).json()["atrasado"] is False

    antes = time.time() - 27 * 3600
    os.utime(marca, (antes, antes))
    resposta = client.get(ROTA).json()
    assert resposta["atrasado"] is True
    assert resposta["ultimo"]
