import { describe, expect, it } from 'vitest';
import {
  checkRequest,
  isServiceWorkerScript,
  isTopLevelAllowed,
} from '../../src/main/browser/checkpoint';
import { LORTLE_URL, type ChannelGuide } from '../../src/shared/channels';

const GUIDE: ChannelGuide = {
  channels: [
    { number: 1, name: 'One', sites: ['ch1.localhost'] },
    { number: 2, name: 'Two', sites: ['ch2.localhost'] },
  ],
};

const page = (url: string, method = 'GET') =>
  checkRequest({ method, resourceType: 'mainFrame', url }, GUIDE);

describe('the bar TV checkpoint', () => {
  it('lets channel pages and their subdomains load as top-level pages', () => {
    expect(page('http://ch1.localhost:4567/')).toEqual({ action: 'allow' });
    expect(page('https://www.ch1.localhost/menu')).toEqual({ action: 'allow' });
    expect(page('http://ch2.localhost/', 'HEAD')).toEqual({ action: 'allow' });
  });

  it('swaps every other top-level web page', () => {
    for (const url of [
      'http://off.localhost/',
      'http://evilch1.localhost/',
      'https://example.com/login',
      'http://127.0.0.1:5173/',
      'http://localhost:5173/',
    ]) {
      expect(page(url)).toEqual({ action: 'swap' });
    }
  });

  it('cancels anything that is not GET or HEAD, wherever it goes', () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'CONNECT', 'post']) {
      expect(page('http://ch1.localhost/form', method)).toEqual({ action: 'cancel' });
      expect(
        checkRequest({ method, resourceType: 'xhr', url: 'http://ch1.localhost/api' }, GUIDE),
      ).toEqual({ action: 'cancel' });
    }
    expect(
      checkRequest({ method: 'POST', resourceType: 'ping', url: 'http://ch1.localhost/b' }, GUIDE),
    ).toEqual({ action: 'cancel' });
  });

  it('cancels WebSockets and request types it does not know', () => {
    expect(
      checkRequest({ method: 'GET', resourceType: 'webSocket', url: 'ws://ch1.localhost/' }, GUIDE),
    ).toEqual({ action: 'cancel' });
    expect(
      checkRequest({ method: 'GET', resourceType: 'xhr', url: 'wss://ch1.localhost/' }, GUIDE),
    ).toEqual({ action: 'cancel' });
    for (const resourceType of ['other', 'prefetch', '']) {
      expect(
        checkRequest({ method: 'GET', resourceType, url: 'http://ch1.localhost/x' }, GUIDE),
      ).toEqual({ action: 'cancel' });
    }
  });

  it("lets a channel page's own parts load from anywhere, by GET", () => {
    for (const resourceType of [
      'subFrame',
      'stylesheet',
      'script',
      'image',
      'font',
      'media',
      'xhr',
    ]) {
      expect(
        checkRequest({ method: 'GET', resourceType, url: 'https://cdn.example.com/a' }, GUIDE),
      ).toEqual({ action: 'allow' });
    }
  });

  it('opens the local start page, and no other address that is not on the web', () => {
    expect(page(LORTLE_URL)).toEqual({ action: 'allow' });
    expect(page(`${LORTLE_URL}?out=1`)).toEqual({ action: 'allow' });
    for (const url of [
      'file:///etc/passwd',
      'lortle://elsewhere/',
      'chrome://settings/',
      'devtools://devtools/',
      'data:text/html,hi',
      'ftp://ch1.localhost/',
      'not a url',
    ]) {
      expect(page(url)).toEqual({ action: 'cancel' });
    }
    expect(
      checkRequest({ method: 'GET', resourceType: 'image', url: 'file:///Users/x.png' }, GUIDE),
    ).toEqual({ action: 'cancel' });
  });

  it('knows which top-level pages may show', () => {
    expect(isTopLevelAllowed('http://www.ch1.localhost/', GUIDE)).toBe(true);
    expect(isTopLevelAllowed(LORTLE_URL, GUIDE)).toBe(true);
    expect(isTopLevelAllowed('about:blank', GUIDE)).toBe(false);
    expect(isTopLevelAllowed('https://example.com/', GUIDE)).toBe(false);
  });

  it("knows a service worker's script by its header, whatever its case", () => {
    expect(isServiceWorkerScript({ Accept: '*/*', 'Service-Worker': 'script' })).toBe(true);
    expect(isServiceWorkerScript({ 'service-worker': 'script' })).toBe(true);
    expect(isServiceWorkerScript({ Accept: '*/*' })).toBe(false);
  });
});
