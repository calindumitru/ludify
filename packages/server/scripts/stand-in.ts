// Opens a page (the player or the form) in the stand-in host (scripts/fake-host.ts) in headless
// Chromium and hands it a tool result, for player-check, brief-check and form-check. Page and
// console errors go into the caller's list.
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import type { Browser, Frame, Page } from 'playwright';
import type { Box } from './fake-host.ts';

const entry = fileURLToPath(new URL('fake-host.ts', import.meta.url));
const harness = (await build({ entryPoints: [entry], bundle: true, format: 'iife', write: false, target: 'es2022' })).outputFiles[0].text;

export type Opts = { width: number; height?: number; host?: string; dark?: boolean; reduce?: boolean; storage?: boolean; again?: Page; box?: Box };

// With `storage` the host sits on a real https origin, so localStorage and the clipboard work in the frame; without it the
// host is about:blank, where every use of localStorage throws. `again` reopens the chat in that page.
const ORIGIN = 'https://host.test/', BLANK = '<!doctype html><body style="margin:0"></body>';

export async function openInHost(browser: Browser, html: string, result: unknown, name: string, errs: string[], { width, height = 780, host, dark, reduce, storage, again, box }: Opts) {
  const page = again ?? await browser.newPage({ viewport: { width, height }, colorScheme: dark ? 'dark' : 'light', reducedMotion: reduce ? 'reduce' : 'no-preference' });
  if (!again) page.on('pageerror', e => errs.push(`${name}: ${e.message}`));
  if (!again) page.on('console', m => { if (m.type() === 'error' && !/ERR_(INTERNET_DISCONNECTED|NAME_NOT_RESOLVED|CONNECTION)/.test(m.text())) errs.push(`${name}: ${m.text()}`); });
  if (storage) {
    if (!again) await page.route(ORIGIN, r => r.fulfill({ contentType: 'text/html', body: BLANK }));
    await page.goto(ORIGIN);
  } else await page.setContent(BLANK);
  await page.addScriptTag({ content: harness });
  const t0 = Date.now();
  await page.evaluate(args => {
    const [p, r, w, h, b] = JSON.parse(args) as Parameters<typeof window.startHost>;
    return window.startHost(p, r, w, h ?? undefined, b ?? undefined);
  }, JSON.stringify([html, result, width, host, box]));
  await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.readyState === 'complete');
  return { page, frame: page.frames()[1], t0 };
}

/** The page's own width against the frame's (a brief scrolls inside main, so main's counts too), once main's slide-in animations end (a card enters from 18 px to the right). */
export async function sideways(frame: Frame, where: string, errs: string[]) {
  const [sw, vw] = await frame.evaluate(async () => {
    const moving = document.getAnimations().filter(a => (a.effect as KeyframeEffect | null)?.target?.closest('main'));
    await Promise.race([Promise.all(moving.map(a => a.finished.catch(() => {}))), new Promise(r => setTimeout(r, 1000))]);
    const main = document.querySelector('main');
    return [Math.max(document.documentElement.scrollWidth, main ? main.scrollWidth - main.clientWidth + innerWidth : 0), innerWidth];
  });
  if (sw > vw) errs.push(`${where}: scrolls sideways (${sw}px in ${vw}px)`);
  return `${sw}/${vw}px`;
}
