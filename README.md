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
| **Dashboard** | Saudação personalizada; saldo disponível; receitas, despesas e economia do mês com comparação ao mês anterior; gráfico de receitas vs. despesas (6 meses); despesas por categoria; últimas transações; metas em andamento; alertas inteligentes; resumo do assistente. |
| **Transações** | Criar, editar e excluir receitas e despesas (com confirmação); filtros por período (pré-definidos ou personalizado), tipo e categoria; busca por descrição; ordenação por data e valor; totais do filtro; aviso de possível lançamento duplicado. |
| **Assistente IA** | Chat em português com sugestões rápidas; respostas calculadas sobre os seus dados; blocos visuais (indicadores e rankings); registro de transações por mensagem com confirmação; histórico persistido. |
| **Metas** | Criar, editar e excluir metas com valor, acumulado e prazo; barra de progresso; valor mensal necessário para cumprir o prazo; aportes e retiradas; mensagens motivacionais. |
| **Cartões** | Cartões digitais estilizados (5 temas); bandeira, limite total, utilizado e disponível; dias de fechamento e vencimento; alerta de uso alto. **Não armazena número, CVV ou dados bancários.** |
| **Relatórios** | Evolução mensal de receitas e despesas; economia mensal; taxa de economia com referência de 20%; gastos por categoria; comparativo entre dois meses por categoria; histórico financeiro em tabela (3, 6 ou 12 meses). |
| **Educação financeira** | Conteúdos curtos (organização, reserva de emergência, controle de gastos, objetivos e hábitos); recomendações baseadas nos seus registros; regra 50/30/20 aplicada aos seus números. |
| **Configurações** | Nome para a saudação; carregar ou limpar os dados de demonstração; apagar todos os dados; informação sobre o modo do assistente. |

UX: layout responsivo (sidebar no desktop, barra inferior com menu "Mais" no mobile), estados de carregamento (skeleton), estados vazios, toasts de sucesso e erro, modais acessíveis (foco preso, Esc fecha), confirmação antes de excluir, formatação brasileira (R$ 1.250,00 e DD/MM/AAAA) e respeito a `prefers-reduced-motion`.

---

## 🔍 O que é real e o que é demonstrativo

| Recurso | Status |
|---|---|
| Cadastro, edição, exclusão e filtros de transações | ✅ **Implementado**, persistido no LocalStorage |
| Metas, aportes e cartões | ✅ **Implementado**, persistido no LocalStorage |
| Indicadores, relatórios, alertas e recomendações | ✅ **Implementado**, calculados sobre os dados registrados |
| Assistente: interpretação de perguntas e cálculos (modo local) | ✅ **Implementado**, com motor de regras próprio em TypeScript, sem API externa |
| Assistente: registro de transações por mensagem | ✅ **Implementado**, com confirmação obrigatória |
| Dados iniciais (transações, metas e cartões) | 🧪 **Demonstração**: fictícios, marcados com o selo "demo" e removíveis com um clique |
| Integração com LLM (Groq) | ✅ **Implementada e opcional**: backend em `server/` + `api/assistant.ts` chama a API da Groq com a chave guardada no servidor. Ativa quando `GROQ_API_KEY` e `VITE_ASSISTANT_API_URL` estão configurados; a interface exibe "IA conectada". Sem chave, o app usa o motor local e exibe "Modo demonstrativo inteligente". |
| Sincronização bancária / Open Finance | ❌ **Não existe**. O app não se conecta a bancos. |
| Contas de usuário / nuvem | ❌ **Não existe**. Os dados ficam apenas no navegador. |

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
| `server/vitePlugin.ts` | Expõe `POST /api/assistant` em `npm run dev` e `npm run preview`. |
| `api/assistant.ts` | A mesma rota como função serverless (formato Vercel Functions) para produção. |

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

**Deploy:** com Docker (veja [Docker](#-docker)) ou na Vercel. Na Vercel, cadastre `GROQ_API_KEY` nas variáveis de ambiente do projeto (nunca no código) e `VITE_ASSISTANT_API_URL=/api/assistant`; a pasta `api/` vira a função serverless automaticamente.

> ⚠️ O endpoint é público: qualquer pessoa com a URL do app pode gerar chamadas que consomem a sua cota da Groq. O servidor Docker limita as requisições por IP (`RATE_LIMIT_PER_MIN`, padrão 20), mas não há autenticação. Considere isso antes de divulgar o link.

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
| [Vitest](https://vitest.dev/) | Testes unitários das regras financeiras e do assistente |

Framer Motion não foi adicionado: as microinterações usam animações CSS leves, o que evita uma dependência a mais.

---

## 🚀 Como instalar e executar

Pré-requisitos: **Node.js 20+** e npm.

```bash
git clone <url-do-seu-fork>
cd <pasta-do-projeto>
npm install
npm run dev        # http://localhost:5173
```

| Script | Descrição |
|---|---|
| `npm run dev` | Ambiente de desenvolvimento |
| `npm run build` | Checagem de tipos + build de produção em `dist/` |
| `npm run preview` | Serve o build de produção localmente |
| `npm run typecheck` | Apenas a checagem de tipos |
| `npm test` | Testes unitários (Vitest) |

Na primeira abertura o app carrega dados de demonstração. Para começar do zero, use **"Limpar dados fictícios"** no banner ou vá em **Configurações**.

> **Deploy:** é uma SPA. Configure o fallback de rotas para `index.html`. O modo "IA conectada" precisa de um backend: a imagem Docker abaixo ou uma função serverless (ex.: Vercel). Em hosts só estáticos (GitHub Pages) o app funciona no modo local.

---

## 🐳 Docker

A imagem contém o build do frontend e um servidor Node próprio (`server/index.ts`, sem dependências extras) que serve o app, a rota `POST /api/assistant` e um `GET /healthz`.

```bash
cp .env.example .env        # coloque sua GROQ_API_KEY (opcional)
docker compose up -d --build
# abra http://localhost:3000
```

| Comando | O que faz |
|---|---|
| `docker compose up -d --build` | Gera a imagem e sobe o container em segundo plano |
| `docker compose logs -f` | Acompanha os logs |
| `docker compose down` | Para e remove o container |

Sem Compose:

```bash
docker build -t finansmart-ai .
docker run -d -p 3000:3000 --env-file .env --name finansmart-ai finansmart-ai
```

**Segurança da chave:** o `.env` está no `.dockerignore`, então **nunca entra na imagem**. A `GROQ_API_KEY` é passada somente ao iniciar o container (`env_file` / `--env-file`, ou as variáveis de ambiente do seu provedor). A imagem pode ser publicada em um registry sem expor a chave.

| Variável | Quando | Padrão | Descrição |
|---|---|---|---|
| `GROQ_API_KEY` | execução | — | Chave da Groq. Sem ela, o app funciona no modo local. |
| `GROQ_MODEL` | execução | `openai/gpt-oss-120b` | Modelo da Groq |
| `PORT` | execução | `3000` | Porta do servidor |
| `RATE_LIMIT_PER_MIN` | execução | `20` | Perguntas ao assistente por IP por minuto |
| `TRUST_PROXY` | execução | `false` | Use `true` só atrás de um proxy reverso confiável (para ler o IP real em `X-Forwarded-For`) |
| `VITE_ASSISTANT_API_URL` | build (`--build-arg`) | `/api/assistant` | Endereço do backend embutido no frontend; vazio = só modo local |

Detalhes da imagem: build em duas etapas sobre `node:24-alpine`, roda como usuário sem privilégios (`node`), tem `HEALTHCHECK`, faz cache longo dos arquivos com hash em `assets/` e devolve `index.html` nas rotas da SPA. Funciona em qualquer host que rode containers (Render, Railway, Fly.io, Google Cloud Run, uma VPS etc.).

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
services/ (transaction, goal, card, settings)    services/assistant/
      │  EntityService<T> (id, timestamps)          parsers → intents → engine
      ▼                                             providers (Local | RemoteProxy ──► /api/assistant ──► Groq)
services/storage/CollectionStore<T>  ◄── interface           │
      │                                                       │
      ▼                                                       ▼
LocalStorageCollection (validação Zod)          lib/finance.ts + lib/insights.ts
                                                 (funções puras, testadas)
```

**Decisões importantes:**

- **Cálculos centralizados e puros** (`src/lib/finance.ts`). Dashboard, relatórios, alertas e assistente usam as mesmas funções, o que garante números consistentes em toda a interface. A aritmética é feita em centavos para evitar erros de ponto flutuante (0,1 + 0,2).
- **Persistência trocável.** Os serviços dependem da interface `CollectionStore<T>`, não do LocalStorage. Migrar para Supabase ou outra API significa escrever uma classe `SupabaseCollection` que implemente os mesmos métodos assíncronos. Páginas e hooks não mudam.
- **Dados lidos são validados.** Cada registro vindo do LocalStorage passa por um schema Zod, e itens corrompidos são descartados em vez de quebrar o app.
- **Datas sem fuso.** Datas são strings `AAAA-MM-DD` interpretadas no horário local, o que evita o clássico bug de `new Date('2026-12-01')` virar 30/11.
- **Dados de demonstração relativos a hoje.** São gerados de forma determinística a partir da data atual, então o app sempre abre com 6 meses de histórico coerente.

---

## 📁 Estrutura de pastas

```
src/
├── app/                 # App, rotas, navegação e ErrorBoundary
├── pages/               # Dashboard, Transações, Assistente, Metas, Cartões, Relatórios, Educação, Configurações
├── components/
│   ├── ui/              # Button, Modal, ConfirmDialog, Field, StatCard, Delta, Feedback (EmptyState, Skeleton…)
│   ├── charts/          # IncomeExpenseChart, TrendChart, CategoryBreakdown, tema e tooltip
│   ├── layout/          # AppLayout, Sidebar, MobileNav, DemoBanner
│   ├── assistant/       # Renderização de mensagens e cartão de confirmação
│   ├── transactions/    # Formulário e linha de transação
│   ├── goals/           # Formulário de meta e aportes
│   ├── cards/           # Cartão digital e formulário
│   └── dashboard/       # Lista de alertas
├── context/             # FinanceContext (dados) e ToastContext (notificações)
├── hooks/               # useFinance, useMonthSummary, useAssistantChat, useToday, useToast
├── domain/              # Tipos, categorias e schemas Zod
├── lib/                 # finance.ts (regras de negócio) e insights.ts (alertas)
├── services/
│   ├── storage/         # Interface CollectionStore + implementação LocalStorage
│   ├── assistant/       # parsers, intents, engine, providers
│   └── *Service.ts      # Transações, metas, cartões e configurações
├── data/                # Gerador de dados de demonstração
├── utils/               # Datas, formatação pt-BR, ids
└── __tests__/           # Testes unitários
server/                  # Handler do assistente (Groq), plugin do Vite (dev/preview) e servidor de produção (Docker)
api/                     # Função serverless POST /api/assistant (Vercel)
Dockerfile, compose.yaml # Imagem e orquestração para deploy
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
| Sem valores negativos | Validação Zod nos formulários e no armazenamento |
| Metas com valor > 0 | Validação Zod |
| Limite utilizado ≤ limite total | Validação Zod |
| Excluídas não contam | O estado é a fonte única, e os indicadores são recalculados a cada mudança |
| Sem duplicação | IDs únicos (`crypto.randomUUID`), aviso de lançamento idêntico e botão bloqueado durante o envio |
| Meses não se misturam | `filterByMonth()` compara a chave `AAAA-MM`; mês corrente é comparado com o **mesmo intervalo de dias** do anterior |

---

## ✅ Qualidade e validação

Verificações executadas durante o desenvolvimento:

- `npm run typecheck`: sem erros (TypeScript strict).
- `npm run build`: build de produção sem erros ou avisos.
- `npm test`: **39 testes** cobrindo cálculos financeiros, formatação pt-BR, interpretação de valores, períodos, categorias e datas, classificação de 19 frases de exemplo e respostas do assistente sobre dados conhecidos.
- **Backend do assistente** testado com `npm run preview`: resposta real da Groq em pt-BR usando os números do snapshot; `GET` retorna 405; mensagem vazia retorna 400; o chat exibe "IA conectada" sem erros no console; nenhuma chave aparece em `dist/`.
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

- Os dados ficam no navegador: não há sincronização entre dispositivos, e limpar os dados do navegador apaga tudo.
- No modo local, o assistente reconhece um conjunto amplo, mas finito, de intenções. Perguntas fora do escopo recebem uma resposta honesta de "não entendi", com sugestões.
- O endpoint `/api/assistant` não tem autenticação; no Docker há limite de requisições em memória (reinicia junto com o container e não é compartilhado entre réplicas).
- O limite utilizado dos cartões é informado manualmente; ele não é derivado das transações no crédito.
- Não há orçamento por categoria (teto mensal) nem transações recorrentes automáticas.

**Próximos passos**

1. Backend com autenticação (ex.: Supabase) implementando `CollectionStore<T>`.
2. Autenticação no `/api/assistant` e expor os cálculos locais como "ferramentas" (tool calling) que o modelo pode chamar.
3. Orçamentos por categoria com alertas de teto.
4. Vínculo de despesas no crédito a um cartão para calcular a fatura automaticamente.
5. Exportação de relatórios (CSV/PDF) e importação de extratos (OFX/CSV).
6. PWA com uso offline e instalação no celular.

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
