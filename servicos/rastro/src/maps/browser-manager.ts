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
  private active = 0;
  private waiters: Array<() => void> = [];
  private sessions = new Map<string, Page>();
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
      context.on("close", () => { if (this.context !== opening) return; this.context = undefined; this.sessions.clear(); this.active = 0; this.waiters.splice(0).forEach(w => w()); });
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
    if (!ms || this.active > 0 || this.sessions.size) return;
    this.idle = setTimeout(() => {
      if (!this.context || this.active > 0 || this.sessions.size) return;
      const context = this.context; this.context = undefined;
      this.closing = context.then(c => c.close()).then(() => console.log("[rastro] Chromium fechado por falta de uso"), () => undefined);
    }, ms);
    this.idle.unref();
  }
  async page(sessionId: string): Promise<Page> {
    clearTimeout(this.idle);
    const retained = this.sessions.get(sessionId); if (retained && !retained.isClosed()) { await retained.bringToFront(); return retained; }
    if (this.active >= 2) await new Promise<void>(resolve => this.waiters.push(resolve));
    this.active++;
    try {
      const context = await this.getContext();
      const existing = context.pages().find(p => p.url() === "about:blank");
      const page = existing || await context.newPage(); this.sessions.set(sessionId, page); return page;
    } catch (error) { this.freeSlot(); throw error; }
  }
  private freeSlot() { this.active = Math.max(0, this.active - 1); this.waiters.shift()?.(); this.closeWhenIdle(); }
  async release(sessionId: string, page: Page, retain = false) { if (retain) { await page.bringToFront().catch(() => undefined); return; } this.sessions.delete(sessionId); await page.close().catch(() => undefined); this.freeSlot(); }
  async focus(sessionId: string) { const page = this.sessions.get(sessionId); if (page && !page.isClosed()) { await page.bringToFront(); return true; } return false; }
  async close() { clearTimeout(this.idle); await this.closing; if (this.context) await (await this.context).close().catch(() => undefined); this.context = undefined; }
  async executablePath() { return chromium.executablePath(); }
}

const globalState = globalThis as unknown as { rastroMapsBrowser?: BrowserManager };
export const mapsBrowser = globalState.rastroMapsBrowser ||= new BrowserManager();
