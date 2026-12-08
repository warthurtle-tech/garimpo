# Prévias no seu domínio

Por padrão cada prévia publicada no Cloudflare Pages fica em `nome.garimpo-previas.pages.dev`.
Com um Worker na frente, todas ficam num endereço só, com a sua marca:

```
https://preview.seudominio.com.br/nome-da-previa/
```

O formato com barra usa o certificado grátis do Cloudflare. (`nome.preview.seudominio.com.br`
precisaria do Advanced Certificate Manager, que é pago.)

## Como ligar

1. O domínio precisa estar no Cloudflare.
2. Em `docs/previas-worker/wrangler.toml`, troque `preview.seudominio.com.br` pelo seu endereço.
   Se o projeto do Pages não for `garimpo-previas`, troque `PROJETO_GARIMPO` em `src/index.js`.
3. Publique o Worker:
   ```
   cd docs/previas-worker
   npx wrangler login
   npx wrangler deploy
   ```
4. No Garimpo, em **Conexões → Publicação → Cloudflare Pages**, preencha **Endereço das prévias**
   com `https://preview.seudominio.com.br`. As próximas publicações já saem com o link novo;
   republique as antigas para trocar o link delas.

## Prévias feitas fora do Garimpo

Tem sites de prévia publicados à mão (outro projeto do Pages, um Worker)? Ponha na lista `FIXAS`
do `src/index.js` (`"nome-no-endereco": "onde-ela-esta.pages.dev"`) e publique de novo. O Worker
reescreve os caminhos absolutos do HTML (`/assets/...`) e resolve o resto pelo Referer, então
sites de uma página feitos com Vite funcionam sem mudar nada. Sites com roteador no navegador
(React Router com BrowserRouter) não funcionam debaixo de uma pasta.
