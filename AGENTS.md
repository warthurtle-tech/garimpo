<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Gastar menos máquina (regras para agentes)

O computador que desenvolve é o mesmo que roda o Garimpo no ar. Medido no histórico: o que mais gastou foram capturas de tela refeitas, checagem de tipos repetida e deploys em sequência.

- **Capturas de tela:** abra um navegador só e reaproveite para todas as páginas e larguras. Durante o trabalho, fotografe só a tela que mudou, em uma largura; passe por todas as telas, larguras e temas uma vez, no fim.
- **Tipos:** `npm run typecheck` depois de um conjunto de mudanças, não a cada arquivo. O `next build` já confere os tipos: antes de um build ou deploy, não rode os dois.
- **Servidor de desenvolvimento:** um por cópia do projeto. Antes de subir outro, veja se já há um na porta. Encerre o que você abriu ao terminar.
- **Build de conferência:** use sempre a mesma pasta, `GARIMPO_DIST=.next-verifica npx next build`, para o cache do Next valer. Pasta nova a cada vez é build do zero.
- **Deploy no Docker:** junte as mudanças e suba uma vez, só o serviço que mudou (`docker compose build sistema`). Não rode deploy e capturas ao mesmo tempo.
- **Imagens antigas:** guarde a imagem no ar e uma de volta. Para conferir o espaço: `docker system df`. Peça a confirmação do dono antes de apagar imagem ou cache.
- **Esperas:** espere pela condição (linha no log, porta respondendo), com limite de tempo, em vez de `sleep` fixo.
