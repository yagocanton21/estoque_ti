import time

from fastapi import APIRouter, HTTPException, Request, status, Depends
from schemas.auth import LoginRequest, LoginResponse, UsuarioAtualResponse
from services.auth import (
    verificar_credenciais,
    criar_token_acesso,
    obter_usuario_logado,
)

router = APIRouter(prefix="/auth", tags=["Autenticação"])


MAX_FALHAS_LOGIN = 10
JANELA_FALHAS_S = 300
# falhas recentes por IP (em memória: a API roda em um único processo)
_falhas_login: dict[str, list[float]] = {}


def _ip_cliente(request: Request) -> str:
    # atrás do nginx o cliente direto é o container do frontend
    return request.headers.get("x-real-ip") or (request.client.host if request.client else "")


@router.post("/login", response_model=LoginResponse)
def login(dados: LoginRequest, request: Request):
    ip = _ip_cliente(request)
    agora = time.monotonic()
    falhas = [t for t in _falhas_login.get(ip, []) if agora - t < JANELA_FALHAS_S]
    if len(falhas) >= MAX_FALHAS_LOGIN:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Muitas tentativas de login. Aguarde alguns minutos.",
        )

    if not verificar_credenciais(dados.username, dados.password):
        _falhas_login[ip] = [*falhas, agora]
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuário ou senha incorretos.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    _falhas_login.pop(ip, None)
    token, dias = criar_token_acesso(
        username=dados.username.strip(),
        manter_conectado=dados.manter_conectado,
    )

    return LoginResponse(
        access_token=token,
        token_type="bearer",
        expires_in_days=dias,
        username=dados.username.strip(),
    )


@router.get("/me", response_model=UsuarioAtualResponse)
def obter_usuario_atual(usuario: str = Depends(obter_usuario_logado)):
    return UsuarioAtualResponse(
        username=usuario,
        autenticado=True,
    )

