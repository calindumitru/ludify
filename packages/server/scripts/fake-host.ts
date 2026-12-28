// A stand-in MCP Apps host for the checks (scripts/stand-in.ts opens it): puts a page in an
// iframe, answers its handshake with the official AppBridge under the given host name, then sends
// it a tool result (ludify_render's or ludify_plan's). Runs in the browser (bundled by esbuild);
// it is a test double, not a real host.
import { AppBridge, PostMessageTransport, type McpUiHostContext } from '@modelcontextprotocol/ext-apps/app-bridge';

/** Where the page is shown. With `height` the frame is that tall whatever the page asks, as a side pane
 * is; with `follow` it takes the height the page asks for plus `extra`, `after` that many ms, as a message in
 * a chat does; with neither it stays 760 px. `context` is what the host tells the page about it. */
export type Box = { height?: number; follow?: boolean; extra?: number; after?: number; context?: McpUiHostContext };

declare global {
  interface Window {
    opened: string[];
    messages: unknown[];
    asked: number;
    startHost(html: string, result: Record<string, unknown>, width: number, name?: string, box?: Box): Promise<void>;
    moveFrame(box: Box, width?: number): void;
  }
}

window.opened = [];
window.messages = [];
window.asked = 0; // the height the page last asked for; a real host makes its frame that tall
window.startHost = async (html, result, width, name = 'fake-host', box = {}) => {
  const frame = document.createElement('iframe');
  frame.style.cssText = `width:${width}px;height:${box.height ?? 760}px;border:0;display:block`;
  document.body.appendChild(frame);
  const bridge = new AppBridge(null, { name, version: '0' }, { openLinks: {}, message: { text: {} } }, { hostContext: box.context ?? {} });
  bridge.onopenlink = async ({ url }) => { window.opened.push(url); return {}; };
  bridge.onmessage = async params => { window.messages.push(params); return {}; };
  const follow = () => {
    const { extra = 0, after = 0 } = box, to = () => { if (box.follow && window.asked) frame.style.height = `${window.asked + extra}px`; };
    if (after) setTimeout(to, after); else to();
  };
  bridge.onsizechange = ({ height }) => { window.asked = height ?? 0; follow(); };
  window.moveFrame = (to, wide) => {
    box = to;
    if (wide) frame.style.width = `${wide}px`;
    if (box.height) frame.style.height = `${box.height}px`;
    follow();
    if (box.context) bridge.setHostContext(box.context);
  };
  bridge.oninitialized = () => { void bridge.sendToolResult(result as never); };
  await bridge.connect(new PostMessageTransport(frame.contentWindow!, frame.contentWindow!));
  frame.srcdoc = html;
};
