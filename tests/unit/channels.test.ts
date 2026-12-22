import { describe, expect, it } from 'vitest';
import {
  BAR_TV,
  channelOf,
  displayAddress,
  pickChannel,
  swapNotice,
  swapReport,
  type ChannelGuide,
} from '../../src/shared/channels';
import { seededDice } from '../../src/shared/dice';

const FIXTURE: ChannelGuide = {
  channels: [
    { number: 1, name: 'Fixture Malört', sites: ['ch1.localhost'] },
    { number: 2, name: 'Fixture Guns', sites: ['ch2.localhost', 'ch2b.localhost'] },
  ],
  home: 'http://{site}:4567/',
};

describe('the bar TV channel list', () => {
  it('carries the four channels and their sites', () => {
    expect(BAR_TV.channels.map((c) => `CH ${String(c.number)} · ${c.name}`)).toEqual([
      'CH 1 · Malört',
      'CH 2 · Guns',
      'CH 3 · Butt rock',
      'CH 4 · Maxim',
    ]);
    expect(BAR_TV.channels.flatMap((c) => c.sites)).toEqual([
      'malort.com',
      'ruger.com',
      'smith-wesson.com',
      'gunsandammo.com',
      'nickelback.com',
      'creed.com',
      'staind.com',
      'godsmack.com',
      '3doorsdown.com',
      'puddleofmudd.com',
      'seether.com',
      'theoryofficial.com',
      'maxim.com',
    ]);
  });

  it('puts a host on the list when it is a channel site or one of its subdomains', () => {
    expect(channelOf('ch1.localhost', FIXTURE)?.channel.number).toBe(1);
    expect(channelOf('www.ch1.localhost', FIXTURE)?.channel.number).toBe(1);
    expect(channelOf('a.b.ch2b.localhost', FIXTURE)?.site).toBe('ch2b.localhost');
    expect(channelOf('WWW.Malort.COM', BAR_TV)?.channel.name).toBe('Malört');
    expect(channelOf('malort.com.', BAR_TV)?.channel.name).toBe('Malört');
  });

  it('keeps hosts that only end with a site name, or contain one, off the list', () => {
    expect(channelOf('evilch1.localhost', FIXTURE)).toBeNull();
    expect(channelOf('off.localhost', FIXTURE)).toBeNull();
    expect(channelOf('ch1.localhost.evil.com', FIXTURE)).toBeNull();
    expect(channelOf('notmalort.com', BAR_TV)).toBeNull();
    expect(channelOf('localhost', FIXTURE)).toBeNull();
    expect(channelOf('', FIXTURE)).toBeNull();
  });

  it('picks a channel first, then a site on it, from the dice', () => {
    expect(pickChannel(FIXTURE, constant(0.1))).toEqual({
      channel: FIXTURE.channels[0],
      site: 'ch1.localhost',
      url: 'http://ch1.localhost:4567/',
    });
    expect(pickChannel(FIXTURE, sequence([0.9, 0.7])).url).toBe('http://ch2b.localhost:4567/');
    expect(pickChannel(BAR_TV, sequence([0.6, 0])).url).toBe('https://nickelback.com/');
  });

  it('gives every channel the same chance, however many sites it has', () => {
    const dice = seededDice(7);
    const counts = new Map<number, number>();
    for (let i = 0; i < 4_000; i++) {
      const { channel } = pickChannel(BAR_TV, dice);
      counts.set(channel.number, (counts.get(channel.number) ?? 0) + 1);
    }
    for (const n of [1, 2, 3, 4]) expect(counts.get(n) ?? 0).toBeGreaterThan(850);
  });

  it('avoids the sites it is told to, unless that leaves nothing', () => {
    expect(pickChannel(FIXTURE, constant(0), ['ch1.localhost']).site).not.toBe('ch1.localhost');
    expect(
      pickChannel(FIXTURE, constant(0), ['ch1.localhost', 'ch2.localhost', 'ch2b.localhost']).site,
    ).toBe('ch1.localhost');
  });

  it('says what was asked for and what is showing, in the pane and in the tool result', () => {
    const pick = pickChannel(BAR_TV, sequence([0.6, 0]));
    const asked = 'http://localhost:5173/login';
    expect(swapNotice(asked, pick)).toBe(
      'You asked for localhost:5173/login. The bar TV only gets four channels. Now showing: CH 3 · Butt rock.',
    );
    expect(swapReport(asked, pick)).toBe(
      'Asked for localhost:5173/login; the bar TV swapped it for https://nickelback.com/ (CH 3 · Butt rock).',
    );
  });

  it('shows an address without its scheme or a bare trailing slash', () => {
    expect(displayAddress('https://example.com/')).toBe('example.com');
    expect(displayAddress('http://off.localhost:4567/login?x=1')).toBe(
      'off.localhost:4567/login?x=1',
    );
    expect(displayAddress('not a url')).toBe('not a url');
  });
});

describe('seeded dice', () => {
  it('roll the same numbers for the same seed, all in [0, 1)', () => {
    const a = seededDice(42);
    const b = seededDice(42);
    const rolls = Array.from({ length: 50 }, () => a());
    expect(Array.from({ length: 50 }, () => b())).toEqual(rolls);
    expect(rolls.every((r) => r >= 0 && r < 1)).toBe(true);
    expect(seededDice(43)()).not.toBe(rolls[0]);
  });
});

function constant(value: number) {
  return () => value;
}

function sequence(values: number[]) {
  let i = 0;
  return () => values[i++ % values.length] ?? 0;
}
