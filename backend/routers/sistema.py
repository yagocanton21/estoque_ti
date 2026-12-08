import os
import time
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter

router = APIRouter(prefix="/sistema", tags=["Sistema"])

# O backup roda uma vez por dia; as 2 horas a mais evitam aviso por pequeno atraso.
LIMITE_HORAS = 26


@router.get("/backup-diario")
def situacao_backup_diario():
    """Situação do backup diário do próprio Estoque TI.

    O scripts/backup_diario.sh atualiza o arquivo `ultimo_diario_ok` só depois de
    conferir a cópia no servidor de documentos.
    """
    pasta = Path(os.getenv("BACKUP_DIR", "/backups"))
    if not pasta.is_dir():
        # ambiente de desenvolvimento, sem a pasta de backups
        return {"atrasado": False, "ultimo": None}

    try:
        momento = (pasta / "ultimo_diario_ok").stat().st_mtime
    except FileNotFoundError:
        return {"atrasado": True, "ultimo": None}

    return {
        "atrasado": time.time() - momento > LIMITE_HORAS * 3600,
        "ultimo": datetime.fromtimestamp(momento, tz=timezone.utc).isoformat(),
    }
