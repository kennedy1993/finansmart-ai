# syntax=docker/dockerfile:1

# ---------- 1) Build do frontend e do servidor ----------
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

# ---------- 2) Dependências de execução (somente pg e zod) ----------
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

# ---------- 3) Imagem final ----------
FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000

COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/dist-server ./dist-server
COPY --chown=node:node package.json ./

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||3000)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Segredos (DATABASE_URL, BREVO_API_KEY, GROQ_API_KEY e MERCADOPAGO_*) entram só em execução.
CMD ["node", "dist-server/index.js"]
