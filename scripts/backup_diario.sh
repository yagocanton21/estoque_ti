#!/usr/bin/env bash
# Backup diário do banco do Estoque TI, com cópia para o servidor de documentos.
#
# Roda na VM pelo cron do usuário (horário em UTC):
#   0 5 * * * ~/projetos/estoque_ti/scripts/backup_diario.sh >> ~/projetos/estoque_ti/backups/backup_diario.log 2>&1
#
# Precisa de:
#   - smbclient instalado (sudo apt install smbclient)
#   - arquivo de credenciais do compartilhamento, só leitura do dono (chmod 600):
#       ~/.credenciais-backup-estoque
#     com as linhas:
#       username=<usuário>
#       password=<senha>
#       domain=<domínio>
#
# Variáveis opcionais: SMB_COMPARTILHAMENTO, SMB_PASTA, SMB_CREDENCIAIS, DIAS_LOCAIS.

set -euo pipefail

PROJETO="$(cd "$(dirname "$0")/.." && pwd)"
SMB_COMPARTILHAMENTO="${SMB_COMPARTILHAMENTO:-//192.168.10.9/Documentos}"
SMB_PASTA="${SMB_PASTA:-Ti/Yago Canton/Backup Estoque TI}"
SMB_CREDENCIAIS="${SMB_CREDENCIAIS:-$HOME/.credenciais-backup-estoque}"
DIAS_LOCAIS="${DIAS_LOCAIS:-30}"

nome="diario-$(date -u +%Y%m%d-%H%M%S).db"
cd "$PROJETO"

echo "=== $(date -u '+%Y-%m-%d %H:%M:%S') UTC: backup $nome"

# 1. Cópia consistente do SQLite, com PRAGMA integrity_check (feita dentro do container).
#    stdin fechado: o exec não consome o resto do script.
docker compose exec -T api python /app/tools/backup_database.py --output "/backups/$nome" < /dev/null

arquivo="$PROJETO/backups/$nome"
if [ ! -s "$arquivo" ]; then
  echo "ERRO: backup não encontrado em $arquivo"
  exit 1
fi

# 2. Cópia para o servidor de documentos. Cria a pasta se ainda não existir.
if [ ! -r "$SMB_CREDENCIAIS" ]; then
  echo "ERRO: arquivo de credenciais $SMB_CREDENCIAIS não encontrado"
  exit 1
fi

pasta_atual=""
comandos=""
IFS='/' read -ra partes <<< "$SMB_PASTA"
for parte in "${partes[@]}"; do
  pasta_atual="${pasta_atual:+$pasta_atual/}$parte"
  # mkdir de uma pasta que já existe só avisa; o smbclient segue
  comandos+="mkdir \"$pasta_atual\"; "
done
comandos+="cd \"$SMB_PASTA\"; lcd \"$PROJETO/backups\"; put \"$nome\""

smbclient "$SMB_COMPARTILHAMENTO" -A "$SMB_CREDENCIAIS" -c "$comandos" 2>&1 \
  | grep -v "NT_STATUS_OBJECT_NAME_COLLISION" || true

# confere se o arquivo chegou com o mesmo tamanho
tamanho_local=$(stat -c %s "$arquivo")
tamanho_remoto=$(smbclient "$SMB_COMPARTILHAMENTO" -A "$SMB_CREDENCIAIS" \
  -c "cd \"$SMB_PASTA\"; ls \"$nome\"" 2>/dev/null | awk -v n="$nome" '$1 == n {print $3}')
if [ "$tamanho_remoto" != "$tamanho_local" ]; then
  echo "ERRO: cópia no servidor com tamanho '${tamanho_remoto:-ausente}', esperado $tamanho_local"
  exit 1
fi
echo "Copiado para $SMB_COMPARTILHAMENTO/$SMB_PASTA/$nome ($tamanho_local bytes)"

# 3. Na VM ficam só os diários dos últimos dias; no servidor ficam todos.
find "$PROJETO/backups" -maxdepth 1 -name 'diario-*.db' -mtime +"$DIAS_LOCAIS" -print -delete

echo "OK"
