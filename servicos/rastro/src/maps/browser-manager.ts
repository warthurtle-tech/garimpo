import path from "node:path";
import fs from "node:fs/promises";
import { chromium, type BrowserContext, type Page } from "playwright";

/** Minutos sem busca até fechar o Chromium (RASTRO_OCIOSO_MIN; 0 = nunca). Lido na hora: o .env carrega depois dos imports. */
function ociosoMs() {
  const min = Number(process.env.RASTRO_OCIOSO_MIN || 5);
  return (Number.isFinite(min) && min >= 0 ? min : 5) * 60_000;
}

class BrowserManager {
  private context?: Promise<BrowserContext>;
  private idle?: NodeJS.Timeout;
  private closing: Promise<void> = Promise.resolve();
  /** A aba da busca. O serviço faz uma busca por vez; depois de um captcha, a mesma aba espera a próxima. */
  private current?: Page;
  readonly profileDir = path.resolve(process.cwd(), ".local", "rastro-profile");

  private async getContext() {
    if (this.context) return this.context;
    const opening: Promise<BrowserContext> = (async () => {
      // O perfil só abre num Chromium por vez: espera o ocioso terminar de fechar.
      await this.closing;
      await fs.mkdir(this.profileDir, { recursive: true });
      const context = await chromium.launchPersistentContext(this.profileDir, { headless: process.env.GOOGLE_MAPS_HEADLESS === "1", locale: "pt-BR", viewport: { width: 1440, height: 900 }, args: ["--lang=pt-BR"] });
      // Janela fechada (à mão ou por queda do Chromium): esquece o contexto para a próxima busca abrir outro,
      // em vez de responder erro_interno para sempre.
      context.on("close", () => { if (this.context !== opening) return; this.context = undefined; this.current = undefined; });
      return context;
    })();
    this.context = opening;
    opening.catch(() => { if (this.context === opening) this.context = undefined; });
    return opening;
  }
  /** Sem busca em andamento nem janela esperando captcha: fecha o Chromium e devolve a memória. O perfil fica no disco. */
  private closeWhenIdle() {
    clearTimeout(this.idle);
    const ms = ociosoMs();
    if (!ms || this.current) return;
    this.idle = setTimeout(() => {
      if (!this.context || this.current) return;
      const context = this.context; this.context = undefined;
      this.closing = context.then(c => c.close()).then(() => console.log("[rastro] Chromium fechado por falta de uso"), () => undefined);
    }, ms);
    this.idle.unref();
  }
  async page(): Promise<Page> {
    clearTimeout(this.idle);
    if (this.current && !this.current.isClosed()) { await this.current.bringToFront(); return this.current; }
    const context = await this.getContext();
    return this.current = context.pages().find(p => p.url() === "about:blank") || await context.newPage();
  }
  async release(page: Page, retain = false) {
    if (retain) { await page.bringToFront().catch(() => undefined); return; }
    this.current = undefined;
    await page.close().catch(() => undefined);
    this.closeWhenIdle();
  }
  async close() { clearTimeout(this.idle); await this.closing; if (this.context) await (await this.context).close().catch(() => undefined); this.context = undefined; }
}

export const mapsBrowser = new BrowserManager();
