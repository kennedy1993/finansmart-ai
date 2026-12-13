# 💸 FinanSmart AI

> **Sua vida financeira sob controle. Sua inteligência financeira em evolução.**

O FinanSmart AI é um aplicativo web de finanças pessoais com um **assistente conversacional** que entende perguntas em português, consulta os dados registrados e responde com cálculos reais: quanto você gastou, onde mais gasta, quanto economizou, quanto vai economizar até dezembro e o que dá para cortar.

Projeto desenvolvido a partir do desafio **"App de Organização de Finanças Pessoais com Vibe Coding"** da [DIO](https://www.dio.me/). O enunciado original está preservado integralmente na seção [Desafio original — DIO](#-desafio-original--dio).

![Dashboard do FinanSmart AI](docs/screenshots/dashboard.png)

---

## Sumário

- [O problema](#-o-problema)
- [Público-alvo](#-público-alvo)
- [Funcionalidades](#-funcionalidades)
- [O que é real e o que é demonstrativo](#-o-que-é-real-e-o-que-é-demonstrativo)
- [O assistente inteligente](#-o-assistente-inteligente)
- [Tecnologias](#️-tecnologias)
- [Como instalar e executar](#-como-instalar-e-executar)
- [Contas e banco de dados](#-contas-e-banco-de-dados)
- [Docker](#-docker)
- [Arquitetura](#️-arquitetura)
- [Estrutura de pastas](#-estrutura-de-pastas)
- [Regras de negócio](#-regras-de-negócio)
- [Qualidade e validação](#-qualidade-e-validação)
- [PRD utilizado](#-prd-utilizado)
- [Screenshots](#-screenshots)
- [Limitações e próximos passos](#-limitações-e-próximos-passos)
- [Aprendizados](#-aprendizados)
- [Desafio original — DIO](#-desafio-original--dio)

---

## 🎯 O problema

Muita gente desiste de controlar as finanças porque os apps exigem muita digitação, mostram números sem contexto e não ajudam a decidir o que fazer. O FinanSmart AI ataca isso de três formas:

1. **Conversa em vez de formulário**: dá para registrar um gasto escrevendo "gastei 45 no mercado ontem".
2. **Números com significado**: os indicadores vêm acompanhados de comparações, alertas e recomendações.
3. **Planejamento acionável**: o assistente monta planos de economia e projeções com base no histórico real.

## 👥 Público-alvo

Pessoas que querem organizar a vida financeira, de iniciantes que nunca controlaram gastos a usuários que já acompanham o patrimônio e querem entender melhor seus hábitos de consumo.

---

## ✨ Funcionalidades

| Área | O que faz |
|---|---|
| **Conta** | Cadastro com confirmação de e-mail; login e recuperação de senha por link; sessão segura; dados vinculados à conta e acessíveis de qualquer dispositivo; editar nome; sair; excluir a conta com todos os dados. |
| **Dashboard** | Saudação personalizada; saldo disponível; receitas, despesas e economia do mês com comparação ao mês anterior; gráfico de receitas vs. despesas (6 meses); despesas por categoria; últimas transações; metas em andamento; alertas inteligentes; resumo do assistente. |
| **Transações** | Criar, editar e excluir receitas e despesas (com confirmação); filtros por período (pré-definidos ou personalizado), tipo e categoria; busca por descrição; ordenação por data e valor; totais do filtro; aviso de possível lançamento duplicado. |
| **Assistente IA** | Chat em português com sugestões rápidas; respostas calculadas sobre os seus dados; blocos visuais (indicadores e rankings); registro de transações por mensagem com confirmação; histórico salvo neste navegador. |
| **Metas** | Criar, editar e excluir metas com valor, acumulado e prazo; barra de progresso; valor mensal necessário para cumprir o prazo; aportes e retiradas; mensagens motivacionais. |
| **Cartões** | Cartões digitais estilizados (5 temas); bandeira, limite total, utilizado e disponível; dias de fechamento e vencimento; alerta de uso alto. **Não armazena número, CVV ou dados bancários.** |
| **Relatórios** | Evolução mensal de receitas e despesas; economia mensal; taxa de economia com referência de 20%; gastos por categoria; comparativo entre dois meses por categoria; histórico financeiro em tabela (3, 6 ou 12 meses). |
| **Educação financeira** | Conteúdos curtos (organização, reserva de emergência, controle de gastos, objetivos e hábitos); recomendações baseadas nos seus registros; regra 50/30/20 aplicada aos seus números. |
| **Configurações** | Nome e e-mail da conta; sair; carregar ou limpar os dados de demonstração; apagar todos os dados; excluir a conta; informação sobre o modo do assistente. |

UX: layout responsivo (sidebar no desktop, barra inferior com menu "Mais" no mobile), estados de carregamento (skeleton), estados vazios, toasts de sucesso e erro, modais acessíveis (foco preso, Esc fecha), confirmação antes de excluir, formatação brasileira (R$ 1.250,00 e DD/MM/AAAA) e respeito a `prefers-reduced-motion`.

---

## 🔍 O que é real e o que é demonstrativo

| Recurso | Status |
|---|---|
| Contas de usuário (cadastro, login, logout, exclusão) | ✅ **Implementado**: senha com hash scrypt, sessão em cookie HttpOnly, dados isolados por usuário |
| Cadastro, edição, exclusão e filtros de transações | ✅ **Implementado**, persistido no banco (PostgreSQL em produção, SQLite local) |
| Metas, aportes e cartões | ✅ **Implementado**, persistido no banco |
| Indicadores, relatórios, alertas e recomendações | ✅ **Implementado**, calculados sobre os dados registrados |
| Assistente: interpretação de perguntas e cálculos (modo local) | ✅ **Implementado**, com motor de regras próprio em TypeScript, sem API externa |
| Assistente: registro de transações por mensagem | ✅ **Implementado**, com confirmação obrigatória |
| Dados iniciais (transações, metas e cartões) | 🧪 **Demonstração**: fictícios, marcados com o selo "demo" e removíveis com um clique |
| Integração com LLM (Groq) | ✅ **Implementada e opcional**: o backend em `server/` chama a API da Groq com a chave guardada no servidor. Ativa quando `GROQ_API_KEY` e `VITE_ASSISTANT_API_URL` estão configurados; a interface exibe "IA conectada". Sem chave, o app usa o motor local e exibe "Modo demonstrativo inteligente". |
| Sincronização bancária / Open Finance | ❌ **Não existe**. O app não se conecta a bancos. |
| Verificação de e-mail / recuperação de senha | ✅ **Implementadas** com links de uso único e expiração; dependem de configuração do Brevo |
| Política de privacidade / termos de uso | ⚠️ **Rascunhos disponíveis no app**; precisam de revisão jurídica antes do lançamento público |
| Planos pagos / assinatura | 🟡 **Implementada no código**: Free e Pro por R$ 25/mês via checkout Mercado Pago; requer credenciais e validação em produção |

---

## 🤖 O assistente inteligente

O **FinanSmart Assistant** tem dois modos. O **modo local** (padrão, sem chave) funciona 100% no navegador, em três etapas:

```
mensagem ──► normalização ──► classificação de intenção ──► extração de entidades ──► cálculo sobre os dados ──► resposta
             (minúsculas,       (21 intenções, regras         (valor, período,           (src/lib/finance.ts)      (texto + blocos
              sem acentos)       ordenadas por prioridade)     categoria, data,                                       visuais + ações)
                                                               forma de pagamento)
```

**Perguntas que ele entende** (e variações):

| Exemplo | O que acontece |
|---|---|
| "Quanto gastei este mês?" | Total de despesas, maior categoria e comparação com o **mesmo intervalo de dias** do mês anterior |
| "Qual categoria está consumindo mais dinheiro?" | Ranking de categorias com participação percentual |
| "Quanto consegui economizar nos últimos 30 dias?" | Receitas, despesas, economia e taxa de economia no intervalo exato |
| "Se eu continuar gastando assim, quanto vou economizar até dezembro?" | Projeção baseada na média dos últimos meses **completos** |
| "Me ajude a economizar R$ 500 por mês." | Compara com a economia média e propõe cortes por categoria flexível até cobrir a diferença |
| "Quais despesas posso reduzir?" | Potencial de redução por categoria, com dicas práticas |
| "Quero juntar 5 mil em 10 meses" | Valor mensal necessário e viabilidade frente à economia média |
| "Quanto gastei com alimentação em novembro?" | Total da categoria, maior lançamento e média histórica |
| "Compare este mês com o mês passado" | Receitas, despesas, economia e categorias que mais variaram |
| "Como estão minhas metas?" / "E meus cartões?" | Progresso, aporte mensal necessário e uso de limite |
| "O que é reserva de emergência?" | Explicação com os **seus** números (ex.: faixa ideal de reserva) |
| "Gastei 45,90 no mercado ontem no débito" | Monta um rascunho (Alimentação, 11/12, débito) e só salva depois que você confirma |

**Princípios:**

- **Nunca inventa números.** Toda cifra vem de `src/lib/finance.ts` aplicada aos dados salvos. Sem dados, o assistente diz que não há dados.
- **Transparência.** O cabeçalho do chat mostra o modo ativo ("Modo demonstrativo inteligente" ou "IA conectada") e um tooltip explica como as respostas são geradas.
- **Tom educativo.** Recomendações vêm com aviso de que não constituem aconselhamento financeiro profissional e não prometem rentabilidade.

### Modo "IA conectada" (Groq)

A camada `src/services/assistant/providers.ts` define a interface `AssistantProvider`, com duas implementações:

- `LocalRuleProvider`: o motor descrito acima.
- `RemoteProxyProvider`: ativado quando `VITE_ASSISTANT_API_URL` está definido. Envia `POST { message, history, snapshot }` para o backend e espera `{ text: string }`. Em caso de falha (rede, timeout, limite da API), volta para o motor local e avisa o usuário. O **registro de transações por mensagem continua sempre local**, com confirmação.

O backend faz parte deste repositório:

| Arquivo | Papel |
|---|---|
| `server/assistantHandler.ts` | Valida a requisição (Zod, limites de tamanho), monta o prompt de sistema em pt-BR e chama a API da Groq (`openai/gpt-oss-120b` por padrão). Não repassa detalhes de erro do provedor ao navegador. |
| `server/api.ts` | Rota `POST /api/assistant`: **exige login**, aplica limite por minuto e cota mensal por plano. `GET /api/assistant/usage` retorna o uso da conta atual. |

O `snapshot` contém apenas agregados (totais do mês, série de 6 meses, categorias, metas e limites), não a lista de transações. O prompt de sistema instrui o modelo a **usar só esses números, nunca inventar valores** e manter tom educativo.

**A chave nunca vai para o navegador.** Ela fica em `GROQ_API_KEY` (sem prefixo `VITE_`), lida apenas pelo código de servidor. O `.env` é ignorado pelo git.

```bash
cp .env.example .env
# Edite o .env:
# GROQ_API_KEY=sua-chave            # https://console.groq.com/keys
# GROQ_MODEL=                       # opcional
# VITE_ASSISTANT_API_URL=/api/assistant
npm run dev
```

**Deploy:** com Docker (veja [Docker](#-docker)). Cadastre `GROQ_API_KEY` nas variáveis de ambiente do servidor, nunca no código.

#### Cotas mensais por plano

A IA conectada usa cotas por conta, aplicadas e persistidas no servidor:

| Plano | Preço | Chamadas remotas por mês |
|---|---:|---:|
| Free | R$ 0 | 4 |
| Pro | R$ 25/mês | 20 |

O período reinicia no primeiro dia de cada mês (UTC). Apenas perguntas encaminhadas à IA conectada consomem a cota; o registro de transações por mensagem e o assistente local continuam disponíveis. Ao esgotar a cota, o backend rejeita novas chamadas remotas e o app responde no modo local. O restante do app continua acessível no Free.

O checkout mensal do Pro é hospedado pelo Mercado Pago. O servidor só ativa o Pro após validar a assinatura do webhook, confirmar o pagamento e consultar a assinatura diretamente no Mercado Pago. O cancelamento interrompe cobranças futuras e mantém o acesso Pro até o fim do período pago. Nunca permita que o navegador altere o plano diretamente.

#### Configuração do Mercado Pago

A integração está no código, mas não aceita cobranças até que as credenciais de produção estejam configuradas e o fluxo tenha sido validado na conta vendedora:

1. Crie uma aplicação em **Suas integrações** no Mercado Pago e conclua a verificação da conta de vendedor.
2. Configure no servidor `MERCADOPAGO_ACCESS_TOKEN` e `MERCADOPAGO_WEBHOOK_SECRET`. Não use prefixo `VITE_` e nunca coloque esses valores no GitHub ou no navegador.
3. Configure `APP_BASE_URL` para a origem HTTPS pública do FinanSmart. O servidor envia `https://<APP_BASE_URL>/api/webhooks/mercadopago` como URL de notificação da assinatura.
4. Teste checkout, confirmação, renovação, cancelamento e rebaixamento usando as credenciais de teste do Mercado Pago antes de habilitar as credenciais de produção.

O preço e a moeda (`R$ 25` / `BRL` por mês) são fixados no servidor; o navegador não pode escolher um valor. As chaves de teste e produção devem ficar separadas. A aplicação também precisa de `GROQ_API_KEY` configurada para entregar a cota de IA conectada anunciada nos planos.

---

## 🛠️ Tecnologias

| Tecnologia | Uso |
|---|---|
| [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/) | Interface e tipagem estrita (sem `any`) |
| [Vite](https://vite.dev/) | Dev server e build com code splitting por página |
| [Tailwind CSS v4](https://tailwindcss.com/) | Design system com tokens (`@theme`) |
| [React Router](https://reactrouter.com/) | Navegação e rotas com carregamento sob demanda |
| [Recharts](https://recharts.org/) | Gráficos de barras e linhas |
| [Lucide React](https://lucide.dev/) | Ícones |
| [React Hook Form](https://react-hook-form.com/) + [Zod](https://zod.dev/) | Formulários e validação (inclusive dos dados lidos do armazenamento) |
| [Vitest](https://vitest.dev/) | Testes unitários (regras financeiras, assistente) e testes da API contra banco real |
| [Node.js](https://nodejs.org/) (`node:http`, `node:crypto`, `node:sqlite`) | Servidor da API, hash de senhas (scrypt) e SQLite embutido, sem dependências nativas |
| [PostgreSQL 16 Alpine](https://www.postgresql.org/) + [node-postgres](https://node-postgres.com/) | Banco relacional de produção (Docker) |
| SQLite 3 | Banco isolado para desenvolvimento local e testes |
| [Docker](https://www.docker.com/) + Compose | Imagem de produção e orquestração com o PostgreSQL |

Framer Motion não foi adicionado: as microinterações usam animações CSS leves, o que evita uma dependência a mais.

---

## 🚀 Como instalar e executar

Pré-requisitos: **Node.js 22.13+** (por causa do SQLite embutido, `node:sqlite`) e npm. Para rodar com PostgreSQL, **Docker**.

```bash
git clone https://github.com/kennedy1993/finansmart-ai.git
cd finansmart-ai
npm install
cp .env.example .env   # configure Brevo para habilitar e-mails; GROQ_API_KEY é opcional
npm run dev            # http://localhost:5173
```

No desenvolvimento, a API roda dentro do próprio servidor do Vite e usa **SQLite** no arquivo `data/finansmart.db`, criado automaticamente (fica fora do git). Para habilitar cadastros e recuperação de senha, configure `BREVO_API_KEY` e `EMAIL_FROM` no `.env`, usando um remetente já verificado na sua conta Brevo. Sem essas variáveis, novas contas e solicitações de e-mail são recusadas claramente; contas já verificadas continuam podendo entrar.

| Script | Descrição |
|---|---|
| `npm run dev` | Frontend + API (SQLite em `data/`) com recarregamento automático |
| `npm run build` | Checagem de tipos + build do frontend (`dist/`) e do servidor (`dist-server/`) |
| `npm start` | Servidor de produção (lê o `.env`; PostgreSQL se `DATABASE_URL` existir, senão SQLite) |
| `npm run preview` | `build` + `start` |
| `npm run typecheck` | Apenas a checagem de tipos |
| `npm test` | Testes (Vitest), com SQLite em memória |
| `npm run test:e2e` | Fluxos críticos da interface no Chromium (Playwright) |

Para executar os testes de navegador pela primeira vez, instale o Chromium com `npx playwright install chromium`. A suíte E2E inicia um Vite isolado, usa SQLite em memória e simula as respostas da API; não envia e-mails nem chama a Groq. O workflow do GitHub Actions executa testes unitários, E2E e build em pushes e pull requests.

---

## 🔐 Contas e banco de dados

**Dois bancos, um único código.** A camada `server/db/` define uma interface mínima (`query`, `run`, `transaction`) com dois drivers:

| Ambiente | Banco | Como é escolhido |
|---|---|---|
| Produção (Docker) | **PostgreSQL 16 Alpine** | `DATABASE_URL` definido |
| Desenvolvimento local | **SQLite 3** em `data/finansmart.db` | sem `DATABASE_URL` |
| Testes | **SQLite 3** em memória (`:memory:`), isolado a cada execução | `SQLITE_PATH=:memory:` |

O SQL das migrações (`server/db/migrations.ts`) é o mesmo para os dois bancos. Elas são aplicadas automaticamente na inicialização e registradas em `schema_migrations`. Valores monetários são gravados em **centavos (BIGINT)** e as datas como texto ISO, o que evita erros de arredondamento e diferenças entre os bancos.

Tabelas: `users`, `sessions`, `auth_tokens`, `legal_acceptances`, `assistant_usage`, `transactions`, `goals` e `cards`. Todas as tabelas de dados têm `user_id` com `ON DELETE CASCADE`, e **toda consulta filtra pelo usuário da sessão**: um usuário nunca lê nem altera dados de outro (há teste para isso).

**Segurança da autenticação**

- Senhas com **scrypt** (`node:crypto`) e salt aleatório. A senha nunca é gravada, só o hash.
- Sessão em cookie **`HttpOnly` + `SameSite=Lax`**, com `Secure` automático em HTTPS. No banco fica apenas o **SHA-256 do token**, então um vazamento da tabela não permite sequestrar sessões. Validade de 30 dias; o logout invalida o token no servidor.
- Proteção contra **CSRF**: requisições que alteram dados exigem o cabeçalho `X-FinanSmart-Request`, que outro site não consegue enviar.
- Login com mensagem genérica ("E-mail ou senha incorretos"), tempo de resposta igual para e-mail existente ou não, e **limite de tentativas** por IP e por e-mail.
- Novas contas precisam confirmar o e-mail. Tokens de confirmação e redefinição são aleatórios, armazenados apenas como hash, expiram e só podem ser usados uma vez. Redefinir a senha encerra as sessões existentes.
- O cadastro registra a versão dos Termos e da Política de Privacidade aceitos. A verificação e a recuperação usam links entregues pela Brevo.
- Validação de todos os dados **no servidor** (Zod) e restrições `CHECK` no banco (valores positivos, dias de 1 a 31, tipos válidos).
- **Excluir conta** (exige a senha) apaga o usuário e todos os dados vinculados.

**API**

| Método e rota | Descrição |
|---|---|
| `POST /api/auth/register` · `POST /api/auth/login` · `POST /api/auth/logout` | Cadastro, login e logout |
| `POST /api/auth/verify-email` · `POST /api/auth/resend-verification` | Confirmar ou reenviar a confirmação do e-mail |
| `POST /api/auth/password-reset/request` · `POST /api/auth/password-reset` | Solicitar e concluir a recuperação de senha |
| `GET` / `PATCH` / `DELETE /api/auth/me` | Usuário atual, alterar nome, excluir conta |
| `GET` / `POST` / `DELETE /api/{transactions,goals,cards}` | Listar, criar e apagar todos |
| `PUT` / `DELETE /api/{transactions,goals,cards}/:id` | Editar e excluir um registro |
| `POST /api/{...}/bulk` · `DELETE /api/{...}/demo` | Inserção em lote (atômica) e remoção dos dados de demonstração |
| `POST /api/assistant` | Pergunta ao assistente (Groq) |
| `GET /api/health` · `GET /healthz` | Saúde da API e do banco |

**E-mail transacional (Brevo):** defina `BREVO_API_KEY` e `EMAIL_FROM` no `.env`, usando um remetente verificado na sua conta Brevo. `EMAIL_FROM` aceita `Nome <email@dominio.com>` ou apenas `email@dominio.com`. `APP_BASE_URL` define a origem dos links enviados em produção (por exemplo, `https://app.seudominio.com`). No Vite, os links usam `DEV_APP_BASE_URL` ou `http://localhost:5173`; no servidor local/Docker, o padrão deriva da porta de execução. Nunca compartilhe nem versione a chave.

As páginas públicas `/privacidade` e `/termos` contêm rascunhos com o responsável, o e-mail de contato e a retenção de backups do Heroku informados. **Obtenha revisão jurídica antes de aceitar usuários pagantes.**

O histórico do chat continua só no navegador, separado por usuário e apagado no logout.

---

## 🐳 Docker

O `compose.yaml` sobe dois serviços: **`db`** (PostgreSQL 16 Alpine, com volume persistente) e **`app`** (build do frontend + servidor Node que serve o app e a API). O app só inicia depois que o banco está saudável e aplica as migrações sozinho.

```bash
cp .env.example .env        # POSTGRES_PASSWORD; BREVO_API_KEY/EMAIL_FROM para e-mails; GROQ_API_KEY opcional
docker compose up -d --build
# abra http://localhost:3000
```

| Comando | O que faz |
|---|---|
| `docker compose up -d --build` | Gera a imagem e sobe app + banco em segundo plano |
| `docker compose logs -f app` | Acompanha os logs do app |
| `docker compose down` | Para os containers (**os dados continuam** no volume `pgdata`) |
| `docker compose down -v` | Para e **apaga o banco** (irreversível) |
| `docker exec finansmart-db pg_dump -U finansmart finansmart > backup.sql` | Backup do banco |

O banco **não expõe porta** para fora: só o app o acessa, pela rede interna do Compose.

**Segredos fora da imagem:** o `.env` está no `.dockerignore`, então **nunca entra na imagem**. A senha do banco e as chaves `BREVO_API_KEY`, `GROQ_API_KEY` e `MERCADOPAGO_*` são passadas somente ao iniciar os containers. A imagem pode ser publicada em um registry sem expor nada.

| Variável | Quando | Padrão | Descrição |
|---|---|---|---|
| `POSTGRES_PASSWORD` | Compose | — | Senha do PostgreSQL (obrigatória no Compose; só letras e números) |
| `DATABASE_URL` | execução | montada pelo Compose | Conexão PostgreSQL. Sem ela, o servidor usa SQLite |
| `SQLITE_PATH` | execução | `data/finansmart.db` | Arquivo do SQLite (quando não há `DATABASE_URL`) |
| `GROQ_API_KEY` | execução | — | Chave da Groq. Sem ela, o app funciona no modo local. |
| `GROQ_MODEL` | execução | `openai/gpt-oss-120b` | Modelo da Groq |
| `BREVO_API_KEY` | execução | — | Chave da API Brevo, necessária para enviar e-mails de verificação e recuperação |
| `EMAIL_FROM` | execução | — | Remetente verificado na conta Brevo |
| `MERCADOPAGO_ACCESS_TOKEN` | execução | — | Token privado da aplicação Mercado Pago para criar e cancelar assinaturas |
| `MERCADOPAGO_WEBHOOK_SECRET` | execução | — | Segredo para validar notificações de assinatura do Mercado Pago |
| `APP_BASE_URL` | execução | origem local derivada da porta | Origem pública usada nos links de e-mail em produção |
| `DEV_APP_BASE_URL` | desenvolvimento | `http://localhost:5173` | Origem dos links de e-mail no servidor Vite |
| `PORT` | execução | `3000` | Porta do servidor |
| `RATE_LIMIT_PER_MIN` | execução | `20` | Perguntas ao assistente por usuário por minuto |
| `REGISTER_RATE_LIMIT_PER_HOUR` | execução | `10` | Contas novas por IP por hora |
| `COOKIE_SECURE` | execução | `auto` | `auto` (Secure quando HTTPS), `true` ou `false` |
| `TRUST_PROXY` | execução | `false` | Use `true` só atrás de um proxy reverso confiável (para ler o IP real em `X-Forwarded-For`) |
| `VITE_ASSISTANT_API_URL` | build (`--build-arg`) | `/api/assistant` | Endereço do backend embutido no frontend; vazio = só modo local |

Detalhes da imagem: build em etapas sobre `node:24-alpine` (a imagem final leva só `pg` e `zod` como dependências), roda como usuário sem privilégios (`node`), tem `HEALTHCHECK`, faz cache longo dos arquivos com hash em `assets/` e devolve `index.html` nas rotas da SPA. Funciona em qualquer host que rode containers (uma VPS com Docker, Render, Railway, Fly.io etc.). Em produção, use HTTPS (por exemplo, Caddy ou Nginx na frente) e `TRUST_PROXY=true`.

### Heroku

O buildpack usa Node.js `24.x`, alinhado à versão do Docker. O add-on Heroku Postgres fornece `DATABASE_URL`; em dynos, o adaptador PostgreSQL usa TLS e valida o certificado com o bundle de CAs da plataforma. Para links de autenticação e cookies atrás do proxy, configure `APP_BASE_URL` com a origem HTTPS do app e `TRUST_PROXY=true`. Configure `BREVO_API_KEY` e `EMAIL_FROM` com um remetente verificado na conta Brevo; `GROQ_API_KEY` habilita a IA conectada no servidor. O arquivo versionado `.env.production` define o endpoint público `/api/assistant` no build do frontend; não coloque segredos nele. Para vendas, adicione `MERCADOPAGO_ACCESS_TOKEN` e `MERCADOPAGO_WEBHOOK_SECRET` somente depois de criar e testar a aplicação Mercado Pago.

O banco atual está no plano Heroku Postgres Essential-0. O Heroku mantém proteção física contínua para os bancos Postgres, mas o Essential não oferece restauração por rollback. Nesta aplicação, os backups lógicos diários foram agendados para 03:00 UTC; o Heroku documenta retenção de 7 cópias diárias e 1 semanal nesse plano. Backups manuais são mantidos por quantidade (até 5 no Essential), sem prazo fixo de expiração, e devem ser excluídos quando não forem mais necessários. Consulte a [documentação oficial de backups do Heroku Postgres](https://devcenter.heroku.com/articles/heroku-postgres-backups) e a [documentação de proteção contínua](https://devcenter.heroku.com/articles/heroku-postgres-data-safety-and-continuous-protection).

### Azure

O roteiro para preparar o piloto no Azure for Students pelo Cloud Shell, incluindo HTTPS, monitoramento e teste de restauração, está em [infra/azure/README.md](infra/azure/README.md). Ele não provisiona recursos automaticamente; revise os custos e o crédito antes de executar comandos que geram cobrança.

---

## 🏗️ Arquitetura

```
┌──────────────────────────── UI (React) ────────────────────────────┐
│ pages/  ──►  components/ (ui, charts, layout, features)             │
│     │                                                               │
│     ▼                                                               │
│ hooks/ (useFinance, useMonthSummary, useAssistantChat, useToast)    │
│     │                                                               │
│     ▼                                                               │
│ context/FinanceContext ── estado global + ações (CRUD, demo)        │
└─────┬───────────────────────────────────────────────┬───────────────┘
      │                                               │
      ▼                                               ▼
services/ (transaction, goal, card, auth)        services/assistant/
      │  EntityService<T>                           parsers → intents → engine
      ▼                                             providers (Local | RemoteProxy)
services/storage/CollectionStore<T>  ◄── interface           │
      │                                                       ▼
      ▼                                             lib/finance.ts + lib/insights.ts
ApiCollection (fetch + validação Zod)                (funções puras, testadas)
      │
══════╪══════════════════════ HTTP (cookie de sessão) ══════════════════════
      ▼
server/api.ts ── auth (scrypt, sessões, CSRF, rate limit) ── assistantHandler ──► Groq
      │
      ▼
server/repositories.ts (sempre filtrado por user_id) + validation.ts (Zod)
      │
      ▼
server/db/ ── Database (query · run · transaction) ──► PostgreSQL 16 | SQLite 3
```

**Decisões importantes:**

- **Cálculos centralizados e puros** (`src/lib/finance.ts`). Dashboard, relatórios, alertas e assistente usam as mesmas funções, o que garante números consistentes em toda a interface. A aritmética é feita em centavos para evitar erros de ponto flutuante (0,1 + 0,2).
- **Persistência trocável.** Os serviços dependem da interface `CollectionStore<T>`. A troca do LocalStorage pela API foi feita escrevendo só a classe `ApiCollection`; páginas e hooks não mudaram.
- **Validação dos dois lados.** O servidor valida tudo que recebe (Zod + `CHECK` no banco) e o navegador valida tudo que recebe do servidor.
- **Um código, dois bancos.** SQL portável e uma interface de banco mínima permitem usar PostgreSQL em produção e SQLite local e nos testes, sem ORM.
- **Datas sem fuso.** Datas são strings `AAAA-MM-DD` interpretadas no horário local, o que evita o clássico bug de `new Date('2026-12-01')` virar 30/11.
- **Dados de demonstração relativos a hoje.** São gerados de forma determinística a partir da data atual, então o app sempre abre com 6 meses de histórico coerente.

---

## 📁 Estrutura de pastas

```
src/
├── app/                 # App, rotas (protegidas e públicas), navegação e ErrorBoundary
├── pages/               # Entrar, Criar conta, Dashboard, Transações, Assistente, Metas, Cartões, Relatórios, Educação, Configurações
├── components/
│   ├── auth/            # Layout das telas de entrada e campo de senha
│   ├── settings/        # Diálogo de exclusão de conta
│   ├── ui/              # Button, Modal, ConfirmDialog, Field, StatCard, Delta, Feedback (EmptyState, Skeleton…)
│   ├── charts/          # IncomeExpenseChart, TrendChart, CategoryBreakdown, tema e tooltip
│   ├── layout/          # AppLayout, Sidebar, MobileNav, DemoBanner
│   ├── assistant/       # Renderização de mensagens e cartão de confirmação
│   ├── transactions/    # Formulário e linha de transação
│   ├── goals/           # Formulário de meta e aportes
│   ├── cards/           # Cartão digital e formulário
│   └── dashboard/       # Lista de alertas
├── context/             # AuthContext (sessão), FinanceContext (dados) e ToastContext (notificações)
├── hooks/               # useFinance, useMonthSummary, useAssistantChat, useToday, useToast
├── domain/              # Tipos, categorias e schemas Zod
├── lib/                 # finance.ts (regras de negócio) e insights.ts (alertas)
├── services/
│   ├── api/             # Cliente HTTP (cookie de sessão, cabeçalho anti-CSRF, erros)
│   ├── storage/         # Interface CollectionStore + ApiCollection (+ chat no navegador)
│   ├── assistant/       # parsers, intents, engine, providers
│   └── *Service.ts      # Transações, metas, cartões, autenticação e chat
├── data/                # Gerador de dados de demonstração
├── utils/               # Datas, formatação pt-BR, ids
└── __tests__/           # Testes unitários
server/
├── db/                  # Interface Database, drivers PostgreSQL e SQLite, migrações
├── auth/                # Hash de senha (scrypt) e sessões
├── api.ts               # Rotas da API (auth, coleções, assistente)
├── repositories.ts      # Acesso aos dados, sempre filtrado por usuário
├── validation.ts        # Validação dos dados recebidos (Zod)
├── assistantHandler.ts  # Chamada à Groq
├── bootstrap.ts         # Configuração + banco + migrações + API
├── vitePlugin.ts        # API dentro do `npm run dev`
├── index.ts             # Servidor de produção (API + arquivos estáticos)
└── __tests__/           # Testes da API (SQLite; PostgreSQL opcional)
Dockerfile, compose.yaml # Imagem e orquestração (app + PostgreSQL 16)
```

---

## 📐 Regras de negócio

| Regra | Implementação |
|---|---|
| Saldo = Receitas − Despesas | `calcTotals()`, sobre todas as transações |
| Economia mensal = Receitas do período − Despesas do período | `calcTotals(filterByMonth())` |
| Taxa de economia = (Economia ÷ Receitas) × 100 | `savingsRate()`, que retorna `null` sem receitas (exibido como "—") |
| Limite disponível = Limite total − Limite utilizado | `availableLimit()` |
| Progresso da meta = (Acumulado ÷ Desejado) × 100 | `goalProgress()`, limitado a 100% |
| Sem valores negativos | Validação Zod nos formulários e no servidor, e `CHECK` no banco |
| Metas com valor > 0 | Validação Zod |
| Limite utilizado ≤ limite total | Validação Zod no formulário e no servidor |
| Excluídas não contam | O estado é a fonte única, e os indicadores são recalculados a cada mudança |
| Sem duplicação | IDs gerados no servidor (UUID), e-mail único por conta, aviso de lançamento idêntico e botão bloqueado durante o envio |
| Dados de um usuário são só dele | Toda consulta filtra por `user_id` da sessão; exclusão da conta remove tudo (`ON DELETE CASCADE`) |
| Meses não se misturam | `filterByMonth()` compara a chave `AAAA-MM`; mês corrente é comparado com o **mesmo intervalo de dias** do anterior |

---

## ✅ Qualidade e validação

Verificações executadas durante o desenvolvimento:

- `npm run typecheck`: sem erros (TypeScript strict).
- `npm run build`: build de produção sem erros ou avisos.
- `npm test`: **55 testes**. São 39 de cálculos financeiros, formatação pt-BR e interpretação do assistente, mais 16 da API contra um **SQLite em memória**: cadastro, login, mensagem genérica de erro, sessão em cookie `HttpOnly`, bloqueio sem login, CSRF, CRUD com valores exatos em centavos, validação no servidor, **isolamento entre usuários**, lote atômico, remoção da demonstração, logout invalidando o token, exclusão de conta e limite de tentativas de login.
- A mesma suíte da API roda contra **PostgreSQL 16** quando `TEST_DATABASE_URL` está definido (usa um schema temporário). Resultado: **31/31** nos dois bancos.
- **Backend do assistente** testado com `npm run preview`: resposta real da Groq em pt-BR usando os números do snapshot; `GET` retorna 405; mensagem vazia retorna 400; o chat exibe "IA conectada" sem erros no console; nenhuma chave aparece em `dist/`.
- **Contas de ponta a ponta no navegador**, em `npm run dev` (SQLite) e no Docker (PostgreSQL): redirecionamento para login, validações do cadastro, conta com e sem demonstração, persistência após recarregar e após novo login, assistente autenticado, logout, senha errada, isolamento entre usuários, layout mobile e exclusão de conta. Também foi conferido que os dados sobrevivem à recriação dos containers.
- **Docker** testado: `docker compose up` sobe o container saudável (`healthz`), rotas da SPA respondem, tentativas de *path traversal* são bloqueadas, o limite de requisições devolve 429 após 20 chamadas por minuto, o chat no navegador exibe "IA conectada" sem erros, e a imagem não contém `.env` nem a chave.
- **Teste de ponta a ponta no navegador** (Chrome headless, script local fora do repositório), cobrindo: criar, validar, editar e excluir transação; aviso de duplicidade; persistência após recarregar; busca e filtros; perguntas ao assistente; registro de gasto pelo chat com confirmação; criação de meta (bloqueio de valor zero) e aporte; cartão (bloqueio de limite usado maior que o total); limpeza dos dados de demonstração; ausência de rolagem horizontal em 390px. **Nenhum erro ou aviso no console.**

---

## 📝 PRD utilizado

```txt
# Contexto
Aplicativo web de organização de finanças pessoais, FinanSmart AI, com aparência de fintech
premium e um assistente financeiro conversacional em português brasileiro.

# Problema
Pessoas desistem de controlar gastos porque os apps exigem muita entrada manual, mostram
números sem contexto e não ajudam a decidir o que fazer.

# Público-alvo
De iniciantes que querem organizar as finanças a usuários que acompanham patrimônio e
hábitos de consumo.

# Funcionalidades-chave
1. Dashboard com indicadores reais do mês, comparação com o mês anterior, gráficos,
   últimas transações, metas, alertas e resumo do assistente.
2. Transações completas: receitas e despesas, edição, exclusão, filtros, busca e ordenação.
3. Assistente financeiro (FinanSmart Assistant) que entende perguntas em português, consulta
   os dados, calcula, identifica excessos, sugere economia, ajuda com metas e explica
   indicadores, sem inventar dados e deixando claro quando opera em modo demonstrativo.
4. Metas financeiras com progresso, prazo e mensagens motivacionais.
5. Cartões de crédito com limites e datas, sem dados sensíveis.
6. Relatórios: evolução mensal, categorias, comparativo entre períodos, taxa de economia e histórico.
7. Educação financeira com recomendações contextualizadas pelos hábitos registrados.

# Regras
Saldo = Receitas − Despesas; Taxa de economia = Economia ÷ Receitas × 100;
Limite disponível = Total − Utilizado; Progresso = Acumulado ÷ Desejado × 100.
Sem valores negativos, sem duplicação, sem misturar meses nos indicadores mensais.

# Restrições
pt-BR, BRL (R$ 1.250,00), DD/MM/AAAA. Persistência local (LocalStorage) substituível por
backend. Nenhuma chave secreta no frontend. Sem integração bancária. Recomendações educativas,
não aconselhamento profissional. Dados de demonstração claramente identificados e removíveis.

# Entregável
MVP funcional em React + TypeScript + Vite + Tailwind, responsivo, com build de produção
sem erros e README documentado.
```

---

## 📸 Screenshots

> As imagens abaixo foram capturadas do próprio app com os **dados de demonstração**. Substitua ou adicione as suas em `docs/screenshots/`.

| Dashboard | Assistente |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Assistente](docs/screenshots/assistente.png) |

| Registro por conversa | Relatórios |
|---|---|
| ![Registro de transação pelo chat](docs/screenshots/assistente-registro.png) | ![Relatórios](docs/screenshots/relatorios.png) |

| Metas | Cartões | Mobile |
|---|---|---|
| ![Metas](docs/screenshots/metas.png) | ![Cartões](docs/screenshots/cartoes.png) | ![Assistente no mobile](docs/screenshots/mobile-assistente.png) |

<!-- Adicione aqui prints ou vídeos das interações com a IA usadas no processo de Vibe Coding. -->

---

## 🧭 Limitações e próximos passos

**Limitações atuais**

- O envio de e-mails depende de configurar `BREVO_API_KEY` e `EMAIL_FROM` com um remetente verificado na conta Brevo.
- O checkout Mercado Pago depende de configurar e testar `MERCADOPAGO_ACCESS_TOKEN` e `MERCADOPAGO_WEBHOOK_SECRET` no ambiente de produção; sem isso, novas assinaturas ficam desativadas.
- A Política de Privacidade e os Termos de Uso são rascunhos e precisam de revisão jurídica antes do lançamento público.
- Os limites de requisições ficam em memória: zeram quando o servidor reinicia e não são compartilhados entre réplicas.
- No modo local, o assistente reconhece um conjunto amplo, mas finito, de intenções. Perguntas fora do escopo recebem uma resposta honesta de "não entendi", com sugestões.
- O limite utilizado dos cartões é informado manualmente; ele não é derivado das transações no crédito.
- Não há orçamento por categoria (teto mensal) nem transações recorrentes automáticas.

**Próximos passos**

1. Configurar a API e um remetente verificado na Brevo e testar entrega/recuperação no ambiente publicado.
2. Preencher os dados pendentes e obter revisão jurídica da Política de Privacidade e dos Termos de Uso.
3. Configurar as credenciais do Mercado Pago e validar o fluxo completo de assinatura em produção.
4. Expor os cálculos locais como "ferramentas" (tool calling) que o modelo pode chamar.
5. Orçamentos por categoria com alertas de teto.
6. Vínculo de despesas no crédito a um cartão para calcular a fatura automaticamente.
7. Exportação de relatórios (CSV/PDF) e importação de extratos (OFX/CSV).
8. PWA com instalação no celular.

---

## 💡 Aprendizados

> Espaço para registrar sua reflexão sobre o processo, conforme pede o desafio da DIO.

- **O que funcionou bem?**
  - _..._
- **O que não funcionou como o esperado?**
  - _..._
- **O que aprendi sobre conversar com IAs?**
  - _..._

---

## 📚 Desafio original — DIO

> O conteúdo abaixo é o README original do repositório do desafio, mantido na íntegra (apenas os níveis de título foram ajustados para se encaixar neste documento).

### 💸 App de Organização de Finanças Pessoais com Vibe Coding

Aprenda a **criar soluções com IA** de forma criativa, guiando ferramentas como o **Copilot** e o **Lovable** com uma comunicação simples e natural. O foco é desenvolver o conceito de um **App de Organização de Finanças Pessoais**, mas, acima de tudo, aprender o **jeito Vibe de programar com IA**.

#### ✨ O que é Vibe Coding

**Vibe Coding** é uma forma leve e criativa de desenvolver com IA, baseada em **conversas naturais e bem estruturadas**. Você não precisa escrever código linha por linha. Em vez disso, aprende a **guiar a IA** descrevendo suas ideias de forma clara, com **intenção e contexto**. Em outras palavras:

> Você mostra a vibe da sua ideia e a IA transforma em solução (ou em um caminho para ela).

#### 🎯 Desafio

Problema: Muitas pessoas não conseguem manter um controle financeiro porque os aplicativos exigem muita entrada de dados manual, e a criação de orçamentos é vista como algo tedioso. 

Precisamos de uma solução que permita **controlar as finanças por meio de uma conversa simples**, com **agentes de IA** capazes de criar **planos de economia personalizados e automatizados**. Você deve utilizar as ideias de **Vibe Coding** e **MVP (Produto Mínimo Viável)** para desenvolver o **conceito de um aplicativo** que resolva o problema citado.

> [!IMPORTANT]
> Você **não precisa construir o código**! O foco está em **usar a IA como sua parceira criativa**, transformando boas ideias e prompts em conceitos funcionais que simulam um produto real.

#### 🪄 Etapas do Desafio

##### 1. Saber o que Pedir é a Chave! Otimize seus Prompts!

Antes de pedir para a IA "criar um app", é importante definir com clareza o que você quer construir e por quê. Para isso, você vai criar um **PRD (Product Requirements Document)** simplificado, uma especificação que serve como _briefing_ para a IA entender sua ideia.

Um bom PRD deve descrever o problema, quem será beneficiado, as principais funcionalidades e o que você espera que a IA entregue. Use o modelo abaixo como ponto de partida e adapte conforme o seu estilo:

```txt
# Contexto
Quero criar um aplicativo de Organização de Finanças Pessoais que funcione por meio de conversas com o usuário.  
A ideia é facilitar o controle financeiro de forma simples e natural, sem formulários manuais ou planilhas complexas.

# Problema
Muitas pessoas desistem de controlar seus gastos porque os apps atuais exigem muita entrada manual e pouca personalização.  
Quero resolver isso com uma experiência de conversa e recomendações automáticas de economia.

# Público-Alvo
Pessoas que querem começar a organizar suas finanças de forma prática e sem complicação, principalmente iniciantes.

# Funcionalidades-Chave
1. Registrar gastos via chat em linguagem natural.  
2. Classificar automaticamente as transações.  
3. Definir e acompanhar metas financeiras.  
4. Receber dicas de economia do “Agente Financeiro”.  
5. Visualizar relatórios simples e personalizados.

# Entregável da IA
Gerar um plano de MVP com as principais telas, recursos necessários e um esboço de validação inicial.  
Usar tom educativo e linguagem acessível, em português.
```

Depois de preencher o modelo, use o Copilot Web para revisar e melhorar o seu prompt antes de ir ao Lovable. A ideia é lapidar o texto até que ele fique claro, direto e reflita exatamente a sua intenção.

> [!TIP]
> Pense no PRD/Prompt como “o briefing que a IA precisa para entender sua vibe”. Portanto, quanto mais claro e intencional for o texto, mais próximas do ideal serão as respostas da IA.

##### 2. Explorando o Lovable na Prática

Com seu PRD pronto e revisado, é hora de colocar a IA em ação. Abra o Lovable, cole seu prompt completo e peça o plano inicial do MVP do seu aplicativo. Como o plano gratuito limita você a 5 interações por dia, seja estratégico:
- Faça perguntas diretas e construtivas, como “crie o fluxo de telas com base nas funcionalidades listadas” ou “gere uma versão resumida do plano de MVP”;
- Priorize clareza nas instruções para aproveitar ao máximo cada resposta;

Durante essa etapa, você pode orientar a IA para três entregas principais:
1. Agente Financeiro: defina o comportamento e o tom de voz de um consultor financeiro pessoal, alinhado ao público e objetivo do app.
2. Fluxo de Telas: peça à IA para gerar o fluxo conceitual de telas com base nas funcionalidades descritas no PRD, simulando a interação por conversa.
3. Plano de MVP: solicite um resumo das 5 funcionalidades principais, dos recursos necessários e um plano de validação inicial (como medir se o app cumpre seu propósito).

> [!TIP]
> Se preferir, você pode fazer tudo com o **Copilot**. O importante é exercitar a habilidade de transformar intenções em instruções claras e testar os limites da IA como parceira criativa.

##### 3. Entregando o Desafio na DIO

Finalize seu projeto criando um **repositório no GitHub** (pode ser um **fork** deste).  
No README do seu repositório, inclua:

- Seu **prompt final** (PRD);  
- Prints ou pequenos vídeos das interações com a IA;  
- Um resumo do que o seu **App de Finanças Pessoais** faz;  
- Uma breve **reflexão sobre o processo**:
  - O que funcionou bem?  
  - O que não funcionou como o esperado?  
  - O que aprendeu sobre conversar com IAs?

> [!TIP]
> Publique seu repositório e compartilhe o link na plataforma da DIO! Sua entrega é a prova de que você domina o raciocínio de Vibe Coding, mesmo sem escrever uma única linha de código.

#### 💬 Conclusão

Vibe Coding é sobre clareza, curiosidade e criatividade, não sobre perfeição técnica. O verdadeiro objetivo aqui é aprender a pensar junto com a IA, transformando ideias em conceitos reais e enxergando a tecnologia como uma extensão do seu raciocínio criativo. Cada interação é um experimento, quanto mais clara for sua intenção, mais surpreendente será o resultado.
