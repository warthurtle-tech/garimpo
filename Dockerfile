# Sistema (Next.js). Rastro e WhatsApp têm os próprios Dockerfiles em servicos/.
FROM node:22-bookworm-slim AS base
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*

FROM base AS build
COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
COPY scripts ./scripts
RUN npm ci
COPY . .
# O cliente do Prisma sai diferente para SQLite e Postgres, então o build precisa saber o banco.
# O .env entra como segredo (não fica na imagem); sem ele vale o --build-arg ou o SQLite.
ARG DATABASE_URL
RUN --mount=type=secret,id=env,target=/app/.env node scripts/db.mjs --gerar && npx next build

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app ./
EXPOSE 3000
# Aplica as tabelas (idempotente) e sobe.
CMD ["sh", "-c", "node scripts/db.mjs && npx next start -p 3000"]
