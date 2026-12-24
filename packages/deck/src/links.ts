// Inside an MCP Apps host the host opens links (the page that embeds the deck or the brief sets
// window.ludifyHost.openLink); in a plain browser they open in a new tab.
type Host = { openLink?: (url: string) => unknown };

export function openLink(e: Event, a: HTMLAnchorElement): void {
  const host = (window as { ludifyHost?: Host }).ludifyHost;
  if (a.protocol !== 'https:') { e.preventDefault(); return; }
  if (!host || typeof host.openLink !== 'function') return;
  e.preventDefault();
  Promise.resolve().then(() => host.openLink!(a.href)).catch(() => {});
}
