# Spec: Gestão de licenças de ferramentas de IA

Status: implementada (branch `feat/licencas-ia`)
Data: 2026-12-02

## 1. Objetivo

Criar a aba **Licenças** no Estoque TI para controlar as assinaturas de ferramentas de IA da empresa (Claude Code, ChatGPT, Gemini, Copilot e outras). A tela responde a quatro perguntas:

- Quais assinaturas temos e quanto cada uma custa?
- Quem usa cada assinatura?
- Como cada uma é paga e quando renova?
- Quanto gastamos por mês no total e por pessoa?

## 2. Fora do escopo

- Guardar senhas, tokens de API ou códigos de recuperação. Credenciais ficam no gerenciador de senhas da equipe. O campo de observação deve avisar isso.
- Guardar número completo de cartão. Só os 4 últimos dígitos.
- Integração com as APIs de faturamento dos fornecedores.
- Controle de consumo por uso de API (tokens gastos).
- Histórico de alterações de preço. Pode entrar numa versão futura.

## 3. Conceitos

**Assinatura**: um plano contratado num fornecedor. Exemplos: "Claude Max - conta TI", "ChatGPT Plus - Família Silva", "Gemini Business".

**Membro**: uma pessoa que usa uma assinatura. Uma assinatura individual tem 1 membro. Um grupo familiar ou plano de equipe tem vários, até o limite de vagas.

Uma pessoa pode ser membro de várias assinaturas. O vínculo é pelo nome digitado, igual ao campo `pessoa` de Empréstimos. Não há cadastro central de pessoas.

## 4. Modelo de dados

### Tabela `licencas_assinaturas`

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| `id` | Integer PK | sim | |
| `ferramenta` | String(50), enum | sim | `claude`, `chatgpt`, `gemini`, `copilot`, `cursor`, `outro` |
| `nome` | String(150) | sim | Nome de exibição. Ex: "Claude Max - Yago". 2 a 150 caracteres, sem espaços nas pontas |
| `plano` | String(80) | sim | Texto livre: Pro, Max 5x, Plus, Team, Family, Business |
| `tipo` | String(20), enum | sim | `individual`, `familia`, `equipe` |
| `conta_titular` | String(150) | sim | E-mail ou login da conta dona da assinatura |
| `vagas` | Integer | sim | ≥ 1. `individual` força 1 |
| `valor` | Numeric(12,2) | sim | > 0. Valor em reais cobrado por ciclo. Assinatura cobrada em dólar: digitar o valor em reais da fatura |
| `ciclo` | String(10), enum | sim | `mensal`, `anual` |
| `forma_pagamento` | String(20), enum | sim | `cartao_empresa`, `cartao_pessoal_reembolso`, `boleto`, `pix`, `outro` |
| `cartao_final` | String(4) | não | Só dígitos, exatamente 4. Aceito só com forma de pagamento de cartão |
| `forma_pagamento_outra` | String(100) | só com `outro` | Texto livre obrigatório quando a forma é `outro` (ex: cartão do dono). Limpo nas outras formas |
| `responsavel_pagamento` | String(150) | não | Quem paga ou aprova o gasto |
| `proxima_renovacao` | Date | não | Só anual: data completa da renovação |
| `dia_cobranca` | Integer 1-31 | não | Só mensal: dia do mês da cobrança. A API calcula a próxima data (`proxima_cobranca`); dia 31 vira o último dia nos meses curtos |
| `status` | String(20), enum | sim | `ativa`, `teste`, `suspensa`, `cancelada`. Padrão `ativa` |
| `observacao` | String(1000) | não | |
| `criado_em` | DateTime UTC | sim | |
| `atualizado_em` | DateTime UTC | sim | |

Índices: `status`, `ferramenta`, `proxima_renovacao`.

### Tabela `licencas_membros`

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| `id` | Integer PK | sim | |
| `assinatura_id` | FK `licencas_assinaturas.id` | sim | `ON DELETE CASCADE` |
| `pessoa` | String(150) | sim | 2 a 150 caracteres |
| `conta_usada` | String(150) | não | E-mail que a pessoa usa no grupo, se diferente do titular |
| `desde` | Date | não | |
| `ativo` | Boolean | sim | Padrão `true`. Remover membro marca `false`, não apaga |
| `removido_em` | DateTime UTC | não | |

Restrição: não pode haver dois membros **ativos** com o mesmo `pessoa` (sem diferenciar maiúsculas) na mesma assinatura.

### Regras de negócio

1. Membros ativos de uma assinatura não podem passar de `vagas`. Excedeu: HTTP 400 "Assinatura sem vagas livres".
2. Reduzir `vagas` abaixo do número de membros ativos: HTTP 400.
3. `tipo = individual` exige `vagas = 1`.
4. `cartao_final` só é aceito quando `forma_pagamento` começa com `cartao_`. Trocar para outra forma limpa o campo.
5. Cancelar uma assinatura não remove os membros. A lista mostra a assinatura cancelada só com o filtro "Canceladas".
6. Custo mensal de uma assinatura = `valor`. Com `ciclo = anual`, divide por 12.
7. Custo por pessoa = custo mensal ÷ membros ativos. Sem membros: mostra "sem uso".
8. Status `cancelada` e `suspensa` não entram nos totais.
9. Licença `individual` não tem lista de membros: a pessoa vai no nome da licença (ex: "Claude Code - Gabriel"). Ela conta como 1 pessoa nos totais, não entra em vagas livres, e o custo por pessoa é o custo mensal inteiro.

## 5. API

Prefixo `/licencas`, protegido por `auth_guard` como os outros routers. Router em `backend/routers/licencas.py`, modelos em `backend/models/licenca.py`, schemas em `backend/schemas/licenca.py`.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/licencas/` | Lista assinaturas com membros ativos. Filtros: `q` (nome, plano, titular, pessoa), `ferramenta`, `status`, `forma_pagamento`. Padrão: tudo menos `cancelada` |
| GET | `/licencas/resumo` | KPIs (seção 6) |
| GET | `/licencas/{id}` | Detalhe com membros ativos e inativos |
| POST | `/licencas/` | Cria assinatura. Aceita lista opcional de membros |
| PUT | `/licencas/{id}` | Atualiza campos da assinatura |
| DELETE | `/licencas/{id}` | Apaga assinatura e membros. Só para cadastros errados; o caminho normal é cancelar |
| POST | `/licencas/{id}/membros` | Adiciona membro. Valida vagas |
| PUT | `/licencas/{id}/membros/{membro_id}` | Edita `pessoa`, `conta_usada`, `desde` |
| DELETE | `/licencas/{id}/membros/{membro_id}` | Remove membro (marca `ativo = false`, grava `removido_em`) |

A verificação de vagas é atômica: antes de contar os membros, a rota escreve na assinatura, o que trava a linha até o commit. Dois cadastros simultâneos não passam do limite. `renovacoes_proximas` conta as renovações vencidas e as dos próximos 7 dias, no fuso de Brasília.

Resposta de `GET /licencas/resumo`:

```json
{
  "custo_mensal": 1250.40,
  "assinaturas_ativas": 9,
  "pessoas_atendidas": 14,
  "vagas_livres": 3,
  "renovacoes_proximas": 2,
  "por_ferramenta": [
    {"ferramenta": "claude", "assinaturas": 3, "custo_mensal": 620.00}
  ]
}
```

## 6. Tela

Nova aba **Licenças** no `MenuLateral`, depois de **Empréstimos**. Valor da aba: `licencas`. Componentes em `frontend/src/components/licencas/`, seguindo o padrão de `relacao-ips/`.

### 6.1 KPIs no topo

- Custo mensal total (R$).
- Assinaturas ativas.
- Pessoas atendidas (pessoas distintas com membro ativo).

### 6.2 Filtros

Busca por texto, ferramenta, status, forma de pagamento. Mesmo visual de `FiltrosMaquinas`.

### 6.3 Lista

Uma linha ou card por assinatura, com:

- Ícone ou cor da ferramenta, nome e plano.
- Tipo e ocupação: "Família · 4/6 vagas".
- Valor e ciclo: "R$ 560,00/mês".
- Pagamento: "Cartão empresa •••• 4321".
- Próxima renovação, em destaque amarelo se faltar 7 dias ou menos e vermelho se já passou.
- Status como etiqueta.
- Avatares ou nomes dos membros. Até 3 visíveis, depois "+N".

Clicar abre o detalhe.

### 6.4 Modal de cadastro e edição

Campos da seção 4, agrupados:

1. **Ferramenta**: ferramenta, nome, plano, tipo, vagas, conta titular.
2. **Custo**: valor (R$) e ciclo.
3. **Pagamento**: forma, final do cartão (só com cartão), responsável, próxima renovação.
4. **Membros**: lista editável com pessoa e conta usada. Botão "Adicionar membro" desativado quando não há vagas.
5. **Observação**, com o texto de ajuda: "Não coloque senhas aqui. Use o gerenciador de senhas."

O campo de nome de pessoa sugere nomes já usados em outras assinaturas (autocomplete com os membros existentes).

### 6.5 Detalhe

Mostra os dados, os membros ativos, o histórico de membros removidos e o custo por pessoa. Ações: editar, cancelar assinatura, adicionar e remover membro.

### 6.6 Aviso no menu

Badge no item **Licenças** com o número de renovações vencidas ou nos próximos 7 dias, como o badge de problemas de backup.

### 6.7 Estados

- Lista vazia: "Nenhuma licença cadastrada" com botão de cadastro.
- Telas estreitas: KPIs em 2 colunas, cards em 1 coluna, como em `responsive.css`.
- Textos longos (nome, e-mail) cortam com reticências. Testar com `dev/piorCaso.ts`.

## 7. Migração

Nova revisão Alembic em `backend/migrations/versions/` com as duas tabelas. Sem migração de dados.

## 8. Testes

Backend (`backend/tests/test_licencas.py`):

- Criar assinatura válida, com e sem membros.
- Recusar: valor ≤ 0, `cartao_final` com letras ou com pagamento por pix, individual com 2 vagas.
- Recusar membro além das vagas e membro ativo repetido.
- Recusar redução de vagas abaixo dos membros ativos.
- Remover membro marca inativo e libera vaga.
- Resumo: soma os valores, converte anual para mensal, ignora canceladas e suspensas.
- Rotas exigem autenticação.

Frontend: teste manual com dados de pior caso e em tela estreita.

## 9. Decisões

1. Valor sempre em reais, num campo só. Sem moeda nem cotação de dólar.
2. Sem alerta por e-mail. O aviso de renovação fica só no badge do menu.
3. Membros digitados à mão. Sem integração com o AD.
4. Todo usuário com acesso ao sistema vê e edita as licenças, inclusive os valores.
5. Histórico de mudanças de valor e de plano fica para depois.
