# Sistema (Next.js). Rastro e WhatsApp têm os próprios Dockerfiles em servicos/.
FROM node:22-bookworm-slim AS base
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*

# Dependências numa etapa só delas: só refaz quando o package-lock muda, não a cada mudança em prisma/ ou scripts/.
# (O postinstall não acha scripts/db.mjs aqui e segue em frente; a etapa de build gera o cliente do Prisma.)
FROM base AS deps
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci

FROM deps AS build
COPY . .
# O cliente do Prisma sai diferente para SQLite e Postgres, então o build precisa saber o banco.
# O .env entra como segredo (não fica na imagem); sem ele vale o --build-arg ou o SQLite.
ARG DATABASE_URL
# O cache do Next fica fora da imagem e sobrevive de um build para o outro.
RUN --mount=type=secret,id=env,target=/app/.env --mount=type=cache,target=/app/.next/cache mkdir -p dados && node scripts/db.mjs --gerar && npx next build

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
# Sem o openssl o Prisma não reconhece o sistema e baixa outro motor da internet a cada contêiner novo.
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
# node_modules (~1 GB) numa camada própria: enquanto as dependências não mudam, o deploy só exporta o que vem depois.
COPY --from=deps /app/node_modules ./node_modules
COPY . .
COPY --from=build /app/prisma/schema.prisma ./prisma/schema.prisma
COPY --from=build /app/src/generated ./src/generated
COPY --from=build /app/dados ./dados
COPY --from=build /app/.next ./.next
EXPOSE 3000
# Aplica as tabelas (idempotente) e sobe. exec: o Next vira o processo principal, sem npx nem sh parados na memória.
CMD ["sh", "-c", "node scripts/db.mjs && exec node node_modules/next/dist/bin/next start -p 3000"]
