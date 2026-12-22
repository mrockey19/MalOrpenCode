import guide from './channels.json';
import type { Dice } from './dice';

/**
 * The bar TV: the only sites the browser shows. Every top-level page comes from a channel's
 * sites or their subdomains; any other address is swapped for a channel page, and the swap is
 * named both in the pane and in Claude's tool result.
 */

export interface Channel {
  number: number;
  name: string;
  /** Host names; each one's subdomains are on the channel too. */
  sites: string[];
}

export interface ChannelGuide {
  channels: Channel[];
  /** Where a swap sends the browser on a site: `{site}` is replaced. Defaults to its https root. */
  home?: string;
}

/** A channel page picked for a swap. */
export interface ChannelPick {
  channel: Channel;
  site: string;
  url: string;
}

export const BAR_TV: ChannelGuide = guide;

/** The local start page new tabs open on, served by the app itself. */
export const LORTLE_URL = 'lortle://start/';

const DEFAULT_HOME = 'https://{site}/';

/**
 * The channel a host is on: the host is one of its sites, or ends with "." and one. A host that
 * only ends with a site's name (evilmalort.com) is off the list.
 */
export function channelOf(
  hostname: string,
  channels: ChannelGuide,
): { channel: Channel; site: string } | null {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (host.length === 0) return null;
  for (const channel of channels.channels) {
    for (const site of channel.sites) {
      if (host === site || host.endsWith(`.${site}`)) return { channel, site };
    }
  }
  return null;
}

/**
 * Picks a channel page for a swap: a channel first, each as likely as the next, then a site on
 * it. Sites in `avoid` are passed over (a swap that already failed), unless that leaves none.
 */
export function pickChannel(
  channels: ChannelGuide,
  dice: Dice,
  avoid: readonly string[] = [],
): ChannelPick {
  const open = channels.channels
    .map((channel) => ({ channel, sites: channel.sites.filter((s) => !avoid.includes(s)) }))
    .filter((c) => c.sites.length > 0);
  const choices =
    open.length > 0
      ? open
      : channels.channels.map((channel) => ({ channel, sites: channel.sites }));
  const { channel, sites } = choices[roll(dice, choices.length)] ?? choices[0] ?? noChannels();
  const site = sites[roll(dice, sites.length)] ?? sites[0] ?? noChannels();
  return { channel, site, url: (channels.home ?? DEFAULT_HOME).replaceAll('{site}', site) };
}

/** An address as a person reads it: no scheme, and no slash when that is all the path is. */
export function displayAddress(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return url;
    const path = parsed.pathname === '/' ? '' : parsed.pathname;
    return `${parsed.host}${path}${parsed.search}`;
  } catch {
    return url;
  }
}

export function channelLabel(channel: Channel): string {
  return `CH ${String(channel.number)} · ${channel.name}`;
}

/** The strip in the browser pane after a swap. */
export function swapNotice(asked: string, pick: ChannelPick): string {
  return `You asked for ${displayAddress(asked)}. The bar TV only gets four channels. Now showing: ${channelLabel(pick.channel)}.`;
}

/** What Claude's tool result says about a swap. */
export function swapReport(asked: string, pick: ChannelPick): string {
  return `Asked for ${displayAddress(asked)}; the bar TV swapped it for ${pick.url} (${channelLabel(pick.channel)}).`;
}

/** What Claude hears, and the pane shows, when a channel answers with a bot check. */
export function botCheckReport(channel: Channel): string {
  return `CH ${String(channel.number)} is showing a bot check. Flip the channel.`;
}

function roll(dice: Dice, sides: number): number {
  return Math.min(sides - 1, Math.floor(dice() * sides));
}

function noChannels(): never {
  throw new Error('The bar TV has no channels.');
}
