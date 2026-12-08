// Prévias no seu domínio: endereço único das prévias (ex.: preview.seudominio.com.br).
//
//   preview.seudominio.com.br/<nome>/...  ->  prévia publicada pelo Garimpo (<nome>.garimpo-previas.pages.dev)
//                                      ou uma prévia feita à mão (lista FIXAS abaixo)
//
// As prévias que usam caminhos absolutos (/assets/..., /images/...) continuam funcionando:
// o HTML tem os links reescritos para /<nome>/..., e o que sobrar (CSS, JS buscando /images)
// é resolvido pelo Referer, que aponta para a prévia aberta.

const PROJETO_GARIMPO = "garimpo-previas"; // projeto do Cloudflare Pages usado pelo Garimpo

// Prévias feitas fora do Garimpo: nome no endereço -> onde ela está de verdade.
const FIXAS = {
  // "nome-no-endereco": "onde-ela-esta.pages.dev",
};

const NOME_VALIDO = /^[a-z0-9](?:[a-z0-9-]{0,26}[a-z0-9])?$/;

const INICIO = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Prévias</title><style>html,body{height:100%;margin:0}body{display:flex;align-items:center;justify-content:center;font:15px/1.5 system-ui,sans-serif;color:#333;background:#fafafa}</style></head><body><p>Prévias de sites. Use o link que você recebeu.</p></body></html>`;

const pagina = (corpo, status = 200) =>
  new Response(corpo, { status, headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex" } });

const destinoDe = (nome) => FIXAS[nome] ?? `${nome}.${PROJETO_GARIMPO}.pages.dev`;

function primeiroSegmento(caminho) {
  const s = caminho.split("/")[1] ?? "";
  return NOME_VALIDO.test(s) ? s : null;
}

// Reescreve "/algo" para "/<nome>/algo" nos atributos que apontam para o próprio site.
class Prefixar {
  constructor(nome, atributo) {
    this.nome = nome;
    this.atributo = atributo;
  }
  element(el) {
    const v = el.getAttribute(this.atributo);
    if (!v) return;
    if (this.atributo === "srcset") {
      el.setAttribute("srcset", v.split(",").map((p) => p.trim().replace(/^\/(?!\/)/, `/${this.nome}/`)).join(", "));
    } else if (v.startsWith("/") && !v.startsWith("//") && !v.startsWith(`/${this.nome}/`)) {
      el.setAttribute(this.atributo, `/${this.nome}${v}`);
    }
  }
}

async function buscar(nome, resto, req) {
  const alvo = new URL(req.url);
  alvo.hostname = destinoDe(nome);
  alvo.protocol = "https:";
  alvo.port = "";
  alvo.pathname = resto || "/";
  const h = new Headers(req.headers);
  h.delete("host");
  h.delete("cookie");
  const r = await fetch(alvo, { method: req.method, headers: h, body: req.method === "GET" || req.method === "HEAD" ? undefined : req.body, redirect: "manual" });

  const headers = new Headers(r.headers);
  headers.set("x-robots-tag", "noindex");
  headers.delete("set-cookie");
  // Redirecionamento interno da prévia: mantém dentro de /<nome>/
  const loc = headers.get("location");
  if (loc) {
    const l = new URL(loc, alvo);
    if (l.hostname === alvo.hostname) headers.set("location", `/${nome}${l.pathname}${l.search}`);
  }
  // Prévia que não existe (ou foi tirada do ar) no Pages
  if (r.status === 404 && (resto === "/" || resto === "")) return pagina(INICIO.replace("Use o link que você recebeu.", "Essa prévia não existe ou já saiu do ar."), 404);

  const resp = new Response(r.body, { status: r.status, statusText: r.statusText, headers });
  if (!(headers.get("content-type") ?? "").includes("text/html")) return resp;
  return new HTMLRewriter()
    .on("a[href]", new Prefixar(nome, "href"))
    .on("link[href]", new Prefixar(nome, "href"))
    .on("script[src]", new Prefixar(nome, "src"))
    .on("img[src]", new Prefixar(nome, "src"))
    .on("img[srcset]", new Prefixar(nome, "srcset"))
    .on("source[src]", new Prefixar(nome, "src"))
    .on("source[srcset]", new Prefixar(nome, "srcset"))
    .on("video[src]", new Prefixar(nome, "src"))
    .on("video[poster]", new Prefixar(nome, "poster"))
    .on("audio[src]", new Prefixar(nome, "src"))
    .on("form[action]", new Prefixar(nome, "action"))
    .transform(resp);
}

export default {
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/" || url.pathname === "") return pagina(INICIO);
    if (url.pathname === "/robots.txt") return new Response("User-agent: *\nDisallow: /\n", { headers: { "content-type": "text/plain" } });

    const nome = primeiroSegmento(url.pathname);
    const ref = req.headers.get("referer");
    const doRef = ref && new URL(ref).hostname === url.hostname ? primeiroSegmento(new URL(ref).pathname) : null;

    // Arquivo pedido com caminho absoluto de dentro de uma prévia (ex.: /images/x.jpg vindo de /napitoys/)
    if (doRef && nome !== doRef && !(nome && FIXAS[nome])) return buscar(doRef, url.pathname, req);

    if (!nome) return pagina(INICIO, 404);
    // /napitoys -> /napitoys/ (para os caminhos relativos funcionarem)
    if (url.pathname === `/${nome}`) return Response.redirect(`${url.origin}/${nome}/${url.search}`, 301);
    return buscar(nome, url.pathname.slice(nome.length + 1), req);
  },
};
