import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { ChannelGuide } from '../../../src/shared/channels';

/**
 * Fixture channels for the bar TV, served on this machine: Chromium sends every *.localhost name
 * to 127.0.0.1, so ch1.localhost, www.ch1.localhost and ch2.localhost all land here, and so do
 * evilch1.localhost and off.localhost, which are off the list and must never show. The server
 * keeps every request it gets, so a test can tell what a browser view let out.
 */

export interface SeenRequest {
  method: string;
  host: string;
  path: string;
  cookie: string;
}

export interface ChannelServer {
  port: number;
  /** Every request that reached the server, in order; WebSocket handshakes as method UPGRADE. */
  requests: SeenRequest[];
  url(host: string, path?: string): string;
  /** The channel list a test build points the bar TV at. */
  guide: ChannelGuide;
  close(): Promise<void>;
}

const HEADINGS: Record<string, string> = {
  'ch1.localhost': 'Channel one: Malört hour',
  'www.ch1.localhost': 'Channel one, from the www',
  'ch2.localhost': 'Channel two: the gun counter',
};

export async function startChannelServer(): Promise<ChannelServer> {
  const requests: SeenRequest[] = [];
  const server = createServer((req, res) => {
    requests.push(seen(req, req.method ?? 'GET'));
    respond(req, res);
  });
  server.on('upgrade', (req, socket) => {
    requests.push(seen(req, 'UPGRADE'));
    socket.destroy();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    port,
    requests,
    url: (host, path = '/') => `http://${host}:${String(port)}${path}`,
    guide: {
      channels: [
        { number: 1, name: 'Fixture Malört', sites: ['ch1.localhost'] },
        { number: 2, name: 'Fixture Guns', sites: ['ch2.localhost'] },
      ],
      home: `http://{site}:${String(port)}/`,
    },
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

function seen(req: IncomingMessage, method: string): SeenRequest {
  return {
    method,
    host: (req.headers.host ?? '').replace(/:\d+$/, ''),
    path: req.url ?? '/',
    cookie: req.headers.cookie ?? '',
  };
}

/** A worker's attempt at a WebTransport session with a UDP port on this machine. */
const WEB_TRANSPORT_FROM_A_WORKER = [
  'function tryWebTransport(udp) {',
  "  try { new WebTransport('https://127.0.0.1:' + udp + '/worker', { serverCertificateHashes: [{ algorithm: 'sha-256', value: new Uint8Array(32) }] }).ready.catch(() => {}); } catch (e) {}",
  '}',
].join('\n');

/** What a script finds of what a page on the bar TV must not have. */
const LOOK = "[typeof RTCPeerConnection, typeof WebTransport, typeof SharedWorker].join(' ')";
/** Tells the page a frame is in what the frame's own first line finds. */
const FIRST_LINE = `parent.postMessage(${LOOK}, '*');`;
/** The same, and tries what it finds on a UDP port on this machine. */
const firstLineTrying = (udp: string) =>
  `${FIRST_LINE} try { new WebTransport('https://127.0.0.1:${udp}/frame').ready.catch(() => {}); } catch (e) {}`;
/** Passes what the frame inside this one finds on to the page this one is in. */
const PASS_ON = "addEventListener('message', (event) => parent.postMessage(event.data, '*'));";
const inlineFrame = (script: string) =>
  `<iframe sandbox="allow-scripts" srcdoc="${attr(`<!doctype html><script>${script}</script>`)}"></iframe>`;

function respond(req: IncomingMessage, res: ServerResponse): void {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  const host = url.hostname;
  const origin = (name: string) => `http://${name}:${url.port}`;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(200, { 'content-type': 'text/plain' }).end('a write got through');
    return;
  }
  switch (url.pathname) {
    case '/redirect':
      res.writeHead(302, { location: url.searchParams.get('to') ?? '/' }).end();
      return;
    case '/meta':
      html(
        res,
        host,
        `<meta http-equiv="refresh" content="0;url=${attr(url.searchParams.get('to') ?? '/')}">`,
        '<h1>Changing the channel</h1>',
      );
      return;
    case '/sw.js':
      res
        .writeHead(200, { 'content-type': 'text/javascript' })
        .end(
          [
            WEB_TRANSPORT_FROM_A_WORKER,
            "self.addEventListener('install', () => self.skipWaiting());",
            "self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));",
            "self.addEventListener('message', (event) => {",
            "  fetch('/sw-post', { method: 'POST', body: 'from the worker' }).catch(() => {});",
            '  if (event.data && event.data.udp) {',
            '    tryWebTransport(event.data.udp);',
            '    if (event.source) event.source.postMessage({ service: typeof WebTransport });',
            '  }',
            '});',
          ].join('\n'),
        );
      return;
    case '/wt-worker.js':
      res
        .writeHead(200, { 'content-type': 'text/javascript' })
        .end(
          [
            WEB_TRANSPORT_FROM_A_WORKER,
            'self.onmessage = (event) => {',
            '  tryWebTransport(event.data.udp);',
            '  self.postMessage(typeof WebTransport);',
            '};',
            'self.onconnect = (event) => {',
            '  const port = event.ports[0];',
            '  port.onmessage = (message) => {',
            '    tryWebTransport(message.data.udp);',
            '    port.postMessage(typeof WebTransport);',
            '  };',
            '};',
          ].join('\n'),
        );
      return;
    case '/first-line': {
      // With ?inside=, it holds a frame of that site; with ?inline=, a sandboxed one written into
      // it that tries that UDP port. Either way it passes on what that one finds.
      const inside = url.searchParams.get('inside');
      const inline = url.searchParams.get('inline');
      const frame =
        inside !== null
          ? `<iframe src="${attr(inside)}/first-line"></iframe>`
          : inline !== null
            ? inlineFrame(firstLineTrying(inline))
            : '';
      html(res, host, `<script>${frame === '' ? FIRST_LINE : PASS_ON}</script>`, frame);
      return;
    }
    case '/bot-check':
      html(res, host, '<title>Just a moment...</title>', '<h1>Verify you are human</h1>');
      return;
    case '/password-frame':
      html(
        res,
        host,
        '<title>A frame</title>',
        '<input id="pw" type="password" aria-label="Frame secret" style="position:absolute;left:4px;top:4px;width:120px;height:24px">',
      );
      return;
    case '/editor-frame':
      res
        .writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
        .end(
          '<!doctype html><html><body contenteditable="true" style="margin:0;min-height:30px"></body></html>',
        );
      return;
    case '/fields':
      html(res, host, '<title>Password fields, every way</title>', fieldsPage(url.port));
      return;
    default:
      break;
  }
  res.setHeader('set-cookie', `tab=${host}; Path=/`);
  html(
    res,
    host,
    `<script>window.firstLine = ${LOOK};</script><title>${HEADINGS[host] ?? 'OFF THE LIST'}</title>`,
    [
      `<h1>${HEADINGS[host] ?? 'OFF THE LIST'}</h1>`,
      `<p>You are watching ${host}${url.pathname}.</p>`,
      `<p><a id="off" href="${origin('off.localhost')}/linked">A link off the list</a></p>`,
      `<p><a id="blank" target="_blank" href="${origin('off.localhost')}/new-window">A new window off the list</a></p>`,
      `<p><a id="sister" href="${origin('www.ch1.localhost')}/">The www channel</a></p>`,
      '<p><a id="mail" href="mailto:bar@example.com">Write to the bar</a></p>',
      '<form id="order" method="post" action="/order">',
      '<label>Name <input id="name" name="name" autocomplete="name"></label>',
      '<label>Password <input id="password" name="password" type="password" autocomplete="current-password"></label>',
      '<button id="order-button" type="submit">Order</button>',
      '</form>',
      '<p id="clicked"></p>',
      '<button id="tip" type="button" onclick="document.getElementById(\'clicked\').textContent = \'Tipped the bartender\'">Tip</button>',
      '<script>',
      'window.sendWrites = async (udp, tcp) => {',
      "  try { await fetch('/fetch-post', { method: 'POST', body: 'a fetch' }); } catch (e) {}",
      "  try { navigator.sendBeacon('/beacon', 'a beacon'); } catch (e) {}",
      "  try { new WebSocket('ws://' + location.host + '/socket'); } catch (e) {}",
      "  try { if (udp) new WebTransport('https://127.0.0.1:' + udp + '/page', { serverCertificateHashes: [{ algorithm: 'sha-256', value: new Uint8Array(32) }] }).ready.catch(() => {}); } catch (e) {}",
      '  try {',
      '    const Peer = window.RTCPeerConnection || window.webkitRTCPeerConnection;',
      '    if (Peer && udp && tcp) {',
      "      const pc = new Peer({ iceServers: [{ urls: 'turn:127.0.0.1:' + udp + '?transport=udp', username: 'a', credential: 'b' }, { urls: 'turn:127.0.0.1:' + tcp + '?transport=tcp', username: 'a', credential: 'b' }, { urls: 'stun:127.0.0.1:' + udp }] });",
      "      pc.createDataChannel('tab');",
      '      await pc.setLocalDescription(await pc.createOffer());',
      '    }',
      '  } catch (e) {}',
      '  try {',
      "    const registration = await navigator.serviceWorker.register('/sw.js');",
      '    const worker = registration.active || registration.waiting || registration.installing;',
      '    if (worker) worker.postMessage({ udp });',
      '    await navigator.serviceWorker.ready.then((r) => r.active && r.active.postMessage({ udp }));',
      '  } catch (e) {}',
      "  return 'sent';",
      '};',
      // What each kind of worker this page can start says WebTransport is, once it has tried it.
      'window.sendFromWorkers = async (udp) => {',
      '  const answer = (start) => new Promise((done) => {',
      "    try { start(done); } catch (e) { done('no worker: ' + e.message); }",
      "    setTimeout(() => done('no answer'), 5000);",
      '  });',
      '  const dedicated = await answer((done) => {',
      "    const worker = new Worker('/wt-worker.js');",
      '    worker.onmessage = (event) => done(event.data);',
      '    worker.postMessage({ udp });',
      '  });',
      '  const blob = await answer((done) => {',
      '    const code = \'self.onmessage = (e) => { try { new WebTransport("https://127.0.0.1:" + e.data.udp + "/blob", { serverCertificateHashes: [{ algorithm: "sha-256", value: new Uint8Array(32) }] }).ready.catch(() => {}); } catch (x) {} self.postMessage(typeof WebTransport); };\';',
      "    const worker = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));",
      '    worker.onmessage = (event) => done(event.data);',
      '    worker.postMessage({ udp });',
      '  });',
      '  const shared = await answer((done) => {',
      "    const worker = new SharedWorker('/wt-worker.js');",
      '    worker.port.onmessage = (event) => done(event.data);',
      '    worker.port.start();',
      '    worker.port.postMessage({ udp });',
      '  });',
      '  const service = await answer((done) => {',
      "    navigator.serviceWorker.addEventListener('message', (event) => done(event.data.service));",
      "    navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready)",
      '      .then((ready) => ready.active.postMessage({ udp }))',
      "      .catch((e) => done('no worker: ' + e.message));",
      '  });',
      '  return { dedicated, blob, shared, service };',
      '};',
      // What the first line in each kind of frame this page can make finds under those names.
      'window.lookFromFrames = async (udp) => {',
      `  const look = ${JSON.stringify(firstLineTrying('UDP'))}.replace('UDP', udp);`,
      '  const frame = (make) => new Promise((done) => {',
      "    const f = document.createElement('iframe');",
      '    const hear = (event) => { if (event.source === f.contentWindow) done(event.data); };',
      "    addEventListener('message', hear);",
      '    make(f);',
      '    document.body.append(f);',
      "    setTimeout(() => done('no answer'), 4000);",
      '  });',
      "  const page = '<!doctype html><script>' + look + '<\\/script>';",
      '  const code = "try { new WebTransport(\'https://127.0.0.1:" + udp + "/worker\').ready.catch(() => {}); } catch (e) {} postMessage([typeof RTCPeerConnection, typeof WebTransport, typeof SharedWorker].join(\' \'));";',
      '  const fromWorker = "new Worker(URL.createObjectURL(new Blob([" + JSON.stringify(code) + "]))).onmessage = (e) => parent.postMessage(e.data, \'*\');";',
      '  const inline = (script) => frame((f) => {',
      "    f.sandbox = 'allow-scripts';",
      "    f.srcdoc = '<!doctype html><script>' + script + '<\\/script>';",
      '  });',
      "  const elsewhere = 'http://127.0.0.1:' + location.port;",
      "  const blank = document.createElement('iframe');",
      '  document.body.append(blank);',
      '  const w = blank.contentWindow;',
      '  return {',
      "    blank: [typeof w.RTCPeerConnection, typeof w.WebTransport, typeof w.SharedWorker].join(' '),",
      '    srcdoc: await frame((f) => { f.srcdoc = page; }),',
      "    blob: await frame((f) => { f.src = URL.createObjectURL(new Blob([page], { type: 'text/html' })); }),",
      "    same: await frame((f) => { f.src = '/first-line'; }),",
      "    sandboxed: await frame((f) => { f.sandbox = 'allow-scripts'; f.src = '/first-line'; }),",
      '    sandboxedInline: await inline(look),',
      '    workerInline: await inline(fromWorker),',
      "    elsewhere: await frame((f) => { f.src = elsewhere + '/first-line'; }),",
      "    elsewhereInline: await frame((f) => { f.src = elsewhere + '/first-line?inline=' + udp; }),",
      "    inside: await frame((f) => { f.src = elsewhere + '/first-line?inside=' + encodeURIComponent(location.origin); }),",
      '  };',
      '};',
      '</script>',
    ].join('\n'),
  );
}

/**
 * Password fields built every way a page might: in an open shadow root, a closed one, in a frame
 * on this site and in one on another, and behind a field that hands its focus to a password.
 */
function fieldsPage(port: string): string {
  return [
    '<p><label>Name <input id="name" autocomplete="name"></label></p>',
    '<p><input id="sneaky" aria-label="Nickname" onfocus="document.getElementById(\'pw-hidden\').focus()"></p>',
    '<p><input id="pw-hidden" type="password" aria-label="Hidden secret"></p>',
    '<p><pw-open id="open" style="display:inline-block;width:140px;height:28px"></pw-open></p>',
    '<p><pw-closed id="closed" style="display:inline-block;width:140px;height:28px"></pw-closed></p>',
    '<p><iframe id="same" src="/password-frame" style="width:160px;height:40px"></iframe></p>',
    `<p><iframe id="cross" src="http://127.0.0.1:${port}/password-frame" style="width:160px;height:40px"></iframe></p>`,
    '<p><iframe id="editor" src="/editor-frame" style="width:160px;height:40px"></iframe></p>',
    '<p><button id="press" type="button">Press</button></p>',
    '<script>',
    "customElements.define('pw-open', class extends HTMLElement {",
    "  constructor() { super(); this.attachShadow({ mode: 'open' }).innerHTML = '<input type=password style=\"width:130px\">'; }",
    '});',
    "customElements.define('pw-closed', class extends HTMLElement {",
    "  #root = this.attachShadow({ mode: 'closed' });",
    '  constructor() { super(); this.#root.innerHTML = \'<input type=password style="width:130px">\'; }',
    "  get secret() { return this.#root.querySelector('input').value; }",
    '});',
    '</script>',
  ].join('\n');
}

function html(res: ServerResponse, host: string, head: string, body: string): void {
  res
    .writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    .end(
      `<!doctype html><html><head><meta charset="utf-8">${head}</head><body data-host="${host}">${body}</body></html>`,
    );
}

function attr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}
