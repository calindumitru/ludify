// How tall the page is in its host. A message in a chat takes the height the page asks for; a side pane or
// fullscreen has a height of its own, which a brief fills (`fills`, in the deck's brief.css). What the page
// asks for with a brief in front is always the height it has in a chat, never the filled one, so it can't grow by
// measuring itself. A deck in front still counts its own `min-height` of the frame (the deck's shell.html).
import type { App } from '@modelcontextprotocol/ext-apps/app-with-deps';

// How long the host has to follow what the page asked before a taller frame counts as one of a set height.
// This holds even when the host says `inline`: a side pane may still say so, and the asked height stays the same.
const SETTLE = 500;

/** Whether the host says the page's height is set. */
function hostSetsHeight(ctx: ReturnType<App['getHostContext']>): boolean {
  const box = ctx?.containerDimensions;
  return ctx?.displayMode === 'fullscreen' || ctx?.displayMode === 'pip' || (!!box && 'height' in box && typeof box.height === 'number');
}

/** Keeps the page's height and the host's in step, once the app is connected (without its own `autoResize`). */
export function followHost(app: App): void {
  const page = document.documentElement;
  let sent = '', asked = 0, waiting = 0, frame = 0;

  // The height in a chat: a filled brief counts as the height it has there (--tall).
  const natural = () => {
    const kept = page.style.height;
    page.style.height = 'max-content';
    let h = page.getBoundingClientRect().height;
    page.style.height = kept;
    const brief = [...document.querySelectorAll<HTMLElement>('.brief')].find(b => b.offsetHeight);
    if (brief) h += parseFloat(getComputedStyle(brief).getPropertyValue('--tall')) - brief.offsetHeight;
    return Math.ceil(h);
  };
  const settle = () => {
    clearTimeout(waiting);
    waiting = 0;
    if (hostSetsHeight(app.getHostContext())) page.classList.add('fills');
    else if (innerHeight === asked) page.classList.remove('fills'); // the host follows the page
    else if (innerHeight > asked && !page.classList.contains('fills')) waiting = window.setTimeout(() => page.classList.add('fills'), SETTLE);
  };
  const measure = () => {
    frame = 0;
    asked = natural();
    settle();
    const size = `${innerWidth} ${asked}`;
    if (size === sent) return;
    sent = size;
    void app.sendSizeChanged({ width: innerWidth, height: asked });
  };
  const soon = () => { frame ||= requestAnimationFrame(measure); };

  // A host that moves the page may size its frame anew, so it hears the height again.
  app.addEventListener('hostcontextchanged', () => { sent = ''; settle(); soon(); });
  addEventListener('resize', soon);
  const sizes = new ResizeObserver(soon);
  sizes.observe(page);
  sizes.observe(document.body);
  // A deck and its brief are equally tall in a set height; the body's class tells which is in front.
  new MutationObserver(soon).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  settle();
  soon();
}
