# Só o Chromium sem tela (o único que o Rastro abre). A imagem oficial do Playwright traz também Firefox, WebKit
# e o Chromium com janela: ~1 GB a mais para baixar. A versão do navegador segue a do playwright no package-lock.
FROM node:22-bookworm-slim
WORKDIR /app
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund
RUN npx playwright install --with-deps --only-shell chromium && rm -rf /var/lib/apt/lists/*
COPY . .
ENV RASTRO_HOST=0.0.0.0 GOOGLE_MAPS_HEADLESS=1
EXPOSE 4310
# Direto no node: sem o npm e o lançador do tsx parados na memória, e o SIGTERM chega no serviço.
CMD ["node", "--import", "tsx", "src/index.ts"]
