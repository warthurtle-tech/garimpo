/**
 * Confere o HTML que a IA montou antes de virar prévia: só uma página parada
 * (sem script, formulário ou iframe), só com as nossas fotos e só com links que
 * existem de verdade. O que não passa some, sem quebrar o resto.
 */

const RE_TAG = /<\/?[a-z][a-z0-9-]*(?:\s(?:"[^"]*"|'[^']*'|[^'">])*)?\/?>/gi;

/** Tira a cerca ```html e qualquer conversa em volta. null = não veio página inteira. */
export function extrairHtml(resposta: string): string | null {
  const ini = resposta.search(/<!doctype html|<html[\s>]/i);
  const fim = resposta.toLowerCase().lastIndexOf("</html>");
  if (ini < 0 || fim < ini) return null;
  const html = resposta.slice(ini, fim + 7);
  return /<body[\s>]/i.test(html) ? html : null;
}

const atributo = (tag: string, nome: string) => {
  const m = tag.match(new RegExp(`\\s${nome}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return m ? (m[2] ?? m[3] ?? m[4] ?? "").trim() : null;
};
const trocarAtributo = (tag: string, nome: string, valor: string) => tag.replace(new RegExp(`(\\s${nome}\\s*=\\s*)("[^"]*"|'[^']*'|[^\\s>]+)`, "i"), (_, a: string) => `${a}"${valor}"`);
const tirarAtributo = (tag: string, nome: string) => tag.replace(new RegExp(`\\s${nome}\\s*=\\s*("[^"]*"|'[^']*'|[^\\s>]+)`, "gi"), "");

const soVariavel = (v: string) => v.match(/^\{\{\s*(\w+)\s*\}\}/)?.[1] ?? null;
const ehFonte = (u: string) => /^https:\/\/fonts\.(googleapis|gstatic)\.com(\/|$)/i.test(u);

/**
 * A IA costuma pôr width e height na foto e esquecer o height: auto, e ela sai esticada.
 * O :where() não pesa nada: qualquer regra da página passa por cima.
 */
const BASE_CSS = "<style>:where(img){max-width:100%;height:auto}</style>";
const comBase = (html: string) => (/<head(\s[^>]*)?>/i.test(html) ? html.replace(/<head(\s[^>]*)?>/i, (h) => h + BASE_CSS) : html.replace(/<body[\s>]/i, (b) => BASE_CSS + b));

/**
 * @param tem variáveis com valor neste negócio (nome, whatsapp_link, foto_1…).
 */
export function limparSite(html: string, tem: Set<string>): string {
  const imagemOk = (u: string) => {
    const v = soVariavel(u);
    return v ? /^(logo|foto_\d+)$/.test(v) && tem.has(v) && /^\{\{\s*\w+\s*\}\}$/.test(u) : /^data:image\//i.test(u);
  };
  const css = (t: string) =>
    t
      .replace(/url\(\s*("[^"]*"|'[^']*'|[^)]*)\s*\)/gi, (inteiro, bruto: string) => {
        const u = bruto.trim().replace(/^["']|["']$/g, "");
        return imagemOk(u) || u.startsWith("#") || ehFonte(u) ? inteiro : "none";
      })
      .replace(/@import\s+(?!url\()[^;]+;/gi, (i) => (/fonts\.googleapis\.com/i.test(i) ? i : ""))
      .replace(/@import\s+none[^;]*;/gi, "");

  let s = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script\b[\s\S]*?(<\/script\s*>|$)/gi, "")
    .replace(/<(iframe|object|noscript|template|video|audio)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<\/?(script|iframe|object|embed|base|noscript|template|video|audio|source)\b[^>]*>/gi, "")
    .replace(/<meta\b[^>]*http-equiv[^>]*>/gi, "");

  s = s.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style\s*>)/gi, (_, a: string, meio: string, b: string) => a + css(meio) + b);

  s = s.replace(RE_TAG, (tag) => {
    const nome = tag.match(/^<\/?([a-z0-9-]+)/i)![1].toLowerCase();
    // Formulário não tem para onde ir: vira bloco comum.
    if (nome === "form") return tag.replace(/^(<\/?)form/i, "$1div").replace(/\s(action|method|target)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
    if (tag.startsWith("</")) return tag;
    let t = tag.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
    const estilo = atributo(t, "style");
    if (estilo && /url\(/i.test(estilo)) t = trocarAtributo(t, "style", css(estilo).replace(/"/g, "'"));
    if (nome === "link") return ehFonte(atributo(t, "href") ?? "") ? t : "";
    if (nome === "img") {
      if (!imagemOk(atributo(t, "src") ?? "")) return "";
      return tirarAtributo(t, "srcset");
    }
    const href = atributo(t, "href");
    if (href !== null) {
      const v = soVariavel(href);
      // {{whatsapp_link}}?text=… vale; outra variável ou link inventado volta para o topo.
      const ok = v ? tem.has(v) && /_link$/.test(v) : /^#/.test(href);
      if (!ok) return trocarAtributo(tirarAtributo(t, "target"), "href", "#");
      if (v) return trocarAtributo(tirarAtributo(tirarAtributo(t, "target"), "rel"), "href", href.replace(/"/g, "")).replace(/\s*(\/?)>$/, ' target="_blank" rel="noopener"$1>');
    }
    return t;
  });
  return comBase(s);
}

/** Aplica fn em cada pedaço de texto visível (fora de tag, style e svg). */
export function nosTextos(html: string, fn: (t: string) => string): string {
  const guardados: string[] = [];
  const guardar = (x: string) => `\u0000${guardados.push(x) - 1}\u0000`;
  const s = html.replace(/<(style|svg)\b[\s\S]*?<\/\1\s*>/gi, guardar).replace(RE_TAG, guardar).replace(/<!doctype[^>]*>/gi, guardar);
  const pronto = s
    .split(/(\u0000\d+\u0000)/)
    .map((p) => (p.startsWith("\u0000") ? p : p.trim() ? fn(p) : p))
    .join("");
  // svg guardado pode ter outro guardado dentro? Não: style/svg saem antes das tags soltas.
  return pronto.replace(/\u0000(\d+)\u0000/g, (_, i: string) => guardados[Number(i)]);
}

export function textoVisivel(html: string): string {
  const partes: string[] = [];
  nosTextos(html, (t) => {
    partes.push(t);
    return t;
  });
  return partes.join(" ").replace(/\s+/g, " ").trim();
}

/** Crédito das fotos do Google (obrigatório pelas regras deles): põe no fim se a IA esqueceu. */
export function garantirCreditos(html: string): string {
  if (/\{\{\s*creditos_fotos\s*\}\}/.test(html)) return html;
  const linha = `<p style="margin:0;padding:12px 20px;font-size:12px;opacity:.7;text-align:center">{{creditos_fotos}}</p>`;
  return /<\/footer\s*>(?![\s\S]*<\/footer)/i.test(html) ? html.replace(/<\/footer\s*>(?![\s\S]*<\/footer)/i, `${linha}</footer>`) : html.replace(/<\/body\s*>/i, `${linha}</body>`);
}
