# syntax=docker/dockerfile:1

# ---------- 1) Build do frontend ----------
FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
# Endereço do backend do assistente embutido no bundle (NÃO é segredo).
# Deixe vazio (--build-arg VITE_ASSISTANT_API_URL=) para gerar um app só com o modo local.
ARG VITE_ASSISTANT_API_URL=/api/assistant
ENV VITE_ASSISTANT_API_URL=$VITE_ASSISTANT_API_URL
RUN npm run build

# ---------- 2) Imagem final ----------
FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000

# O servidor só precisa do zod (sem dependências próprias); React, Recharts etc. já estão no bundle de dist/.
COPY --from=build --chown=node:node /app/node_modules/zod ./node_modules/zod
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
COPY --chown=node:node server ./server

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||3000)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# A chave GROQ_API_KEY é passada só em tempo de execução (docker run --env-file / compose), nunca na imagem.
CMD ["node", "server/index.ts"]
