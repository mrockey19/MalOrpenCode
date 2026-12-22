import { channelOf, LORTLE_URL, type ChannelGuide } from '../../shared/channels';

/**
 * The bar TV's one checkpoint: every request a browser view makes is checked here before it
 * leaves (typed, driven by Claude, linked, a form or a redirect). Only GET and HEAD go out, never
 * a WebSocket, a service worker's script or a request of a type this doesn't know, and a
 * top-level page off the channel list is swapped for a channel page before anything of it loads.
 */

export type Checked = { action: 'allow' } | { action: 'cancel' } | { action: 'swap' };

export interface RequestFacts {
  method: string;
  resourceType: string;
  url: string;
}

/** The parts of a page that may load from any web address, by GET or HEAD. */
const PAGE_PARTS = new Set([
  'subFrame',
  'stylesheet',
  'script',
  'image',
  'font',
  'object',
  'xhr',
  'ping',
  'cspReport',
  'media',
]);

const ALLOW: Checked = { action: 'allow' };
const CANCEL: Checked = { action: 'cancel' };

export function checkRequest(request: RequestFacts, channels: ChannelGuide): Checked {
  const method = request.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') return CANCEL;
  const url = parse(request.url);
  if (url === null) return CANCEL;
  if (request.resourceType === 'mainFrame') {
    if (isStartPage(url)) return ALLOW;
    if (!isWeb(url)) return CANCEL;
    return channelOf(url.hostname, channels) ? ALLOW : { action: 'swap' };
  }
  if (!PAGE_PARTS.has(request.resourceType) || !isWeb(url)) return CANCEL;
  return ALLOW;
}

/**
 * Whether a request is for a service worker's script, which the browser marks with a header of
 * its own. No service worker may start: it runs apart from the tabs and can be under way before
 * a tab's driver has reached it, with WebTransport still there to send past this checkpoint.
 */
export function isServiceWorkerScript(headers: Record<string, string>): boolean {
  return Object.keys(headers).some((name) => name.toLowerCase() === 'service-worker');
}

/** Whether a page may be the one a tab shows: a channel page or the local start page. */
export function isTopLevelAllowed(address: string, channels: ChannelGuide): boolean {
  const url = parse(address);
  if (url === null) return false;
  if (isStartPage(url)) return true;
  return isWeb(url) && channelOf(url.hostname, channels) !== null;
}

/** The local start page, whatever it was asked to say (`?out=1`, a search). */
export function isStartPage(url: URL): boolean {
  const start = new URL(LORTLE_URL);
  return url.protocol === start.protocol && url.host === start.host && url.pathname === '/';
}

function isWeb(url: URL): boolean {
  return url.protocol === 'http:' || url.protocol === 'https:';
}

function parse(address: string): URL | null {
  try {
    return new URL(address);
  } catch {
    return null;
  }
}
