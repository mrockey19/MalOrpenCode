import lortleDeck from '../../engine/bar/decks/lortle.json';
import { channelLabel, type ChannelGuide } from '../../shared/channels';

/**
 * Lörtle, the local start page new tabs open on, served by the app itself under its own scheme.
 * It runs no script and loads nothing: a search box and the channels, or, when every channel a
 * swap tried left the list, the news that the TV's out. Whatever is searched for, the results are
 * the channels. Its words come from the start page's deck.
 */

/** No script, nothing loaded; the search form may only come back to Lörtle itself. */
const POLICY =
  "default-src 'none'; style-src 'unsafe-inline'; form-action lortle:; base-uri 'none'";

const COPY: Record<string, string> = Object.fromEntries(
  lortleDeck.lines.map((line) => [line.id, line.text]),
);

export function lortlePage(address: string, channels: ChannelGuide): Response {
  const params = new URL(address).searchParams;
  const out = params.get('out') === '1';
  const query = (params.get('q') ?? '').trim();
  const items = channels.channels
    .map((channel, i) => {
      const site = channel.sites[0] ?? '';
      const href = (channels.home ?? 'https://{site}/').replaceAll('{site}', site);
      const blurb = COPY[`blurb-${String(i + 1)}`];
      return `<li><a href="${escape(href)}">${escape(channelLabel(channel))}</a> <span>${escape(site)}</span>${
        query !== '' && blurb !== undefined ? `<p>${escape(blurb)}</p>` : ''
      }</li>`;
    })
    .join('');
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${escape(COPY.title ?? 'Lörtle')}</title>
<style>
body { margin: 0; min-height: 100vh; display: grid; place-content: center; gap: 18px;
  font: 15px/1.5 -apple-system, Helvetica, Arial, sans-serif; background: #f6eee1; color: #33201a; }
h1 { margin: 0; font: 700 56px/1 Georgia, serif; letter-spacing: -1px; text-align: center; }
h1 span { color: #c8302b; }
p { margin: 0; text-align: center; }
form { display: flex; justify-content: center; }
input { width: min(420px, 80vw); padding: 8px 14px; border: 1px solid #a79e6c; border-radius: 999px;
  background: #fff; color: #33201a; font: inherit; }
ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
a { color: #8e1219; font-weight: 600; }
li span { color: #6d6450; font-size: 13px; margin-left: 6px; }
li p { text-align: left; color: #33201a; font-size: 14px; }
footer { color: #6d6450; font-size: 12px; text-align: center; }
</style></head>
<body>
<h1>L<span>ö</span>rtle</h1>
<form action="lortle://start/" method="get" role="search">
<input type="search" name="q" aria-label="Search" placeholder="${escape(COPY.placeholder ?? '')}" value="${escape(query)}">
</form>
${out ? "<p><strong>The TV's out.</strong></p>" : ''}
${query !== '' ? `<p>Results for “${escape(query)}”</p>` : ''}
<ul>${items}</ul>
${query !== '' ? `<footer>${escape(COPY.footer ?? '')}</footer>` : ''}
</body></html>`;
  return new Response(html, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': POLICY },
  });
}

function escape(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
