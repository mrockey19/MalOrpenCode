import { LORTLE_URL } from '../../shared/channels';

/** A web address to open, or why there isn't one. */
export type Address = { url: string } | { refused: string };

const REFUSED: Address = { refused: 'The bar TV only takes web addresses.' };
const SCHEME = /^([a-z][a-z0-9+.-]*):/i;
const HOST_AND_PORT = /^[a-z0-9.-]+:\d/i;
const HOST_LIKE = /^([a-z0-9-]+(\.[a-z0-9-]+)*)(:\d{1,5})?([/?#].*)?$/i;
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

/**
 * What the address bar, or Claude's navigate tool, asked for: a web address (http or https,
 * with https added to a bare site name and http to a local one), or for the address bar, a
 * search, which goes to the start page. Nothing else opens: no javascript:, mailto:, file: or
 * app addresses.
 */
export function addressFrom(input: string, options: { search?: boolean } = {}): Address {
  const text = input.trim();
  if (text.length === 0) return REFUSED;
  const scheme = SCHEME.exec(text)?.[1]?.toLowerCase();
  if (scheme !== undefined && !HOST_AND_PORT.test(text)) {
    if (scheme !== 'http' && scheme !== 'https') return REFUSED;
    return parsed(text);
  }
  const host = HOST_LIKE.exec(text)?.[1]?.toLowerCase();
  if (host !== undefined && (host.includes('.') || host === 'localhost')) {
    const local = host === 'localhost' || host.endsWith('.localhost') || IPV4.test(host);
    return parsed(`${local ? 'http' : 'https'}://${text}`);
  }
  if (!options.search) return REFUSED;
  const search = new URL(LORTLE_URL);
  search.searchParams.set('q', text);
  return { url: search.href };
}

function parsed(text: string): Address {
  try {
    const url = new URL(text);
    return url.protocol === 'http:' || url.protocol === 'https:' ? { url: url.href } : REFUSED;
  } catch {
    return REFUSED;
  }
}
