import { describe, expect, it } from 'vitest';
import { addressFrom } from '../../src/main/browser/address';

describe('what the address bar and the navigate tool take', () => {
  it('makes a web address of a site name, local ones on plain http', () => {
    expect(addressFrom('malort.com')).toEqual({ url: 'https://malort.com/' });
    expect(addressFrom('  https://www.maxim.com/news  ')).toEqual({
      url: 'https://www.maxim.com/news',
    });
    expect(addressFrom('localhost:5173/login')).toEqual({ url: 'http://localhost:5173/login' });
    expect(addressFrom('ch1.localhost:4567')).toEqual({ url: 'http://ch1.localhost:4567/' });
    expect(addressFrom('127.0.0.1:8080')).toEqual({ url: 'http://127.0.0.1:8080/' });
    expect(addressFrom('HTTP://Off.Localhost/')).toEqual({ url: 'http://off.localhost/' });
  });

  it('refuses anything that is not a web address, javascript: and mailto: among them', () => {
    for (const input of [
      'javascript:alert(1)',
      'JavaScript:void(0)',
      'mailto:bar@example.com',
      'file:///etc/passwd',
      'ftp://example.com/',
      'data:text/html,hi',
      'chrome://settings',
      'lortle://elsewhere/',
      'about:blank',
    ]) {
      expect(addressFrom(input)).toEqual({ refused: 'The bar TV only takes web addresses.' });
    }
    expect(addressFrom('   ')).toEqual({ refused: 'The bar TV only takes web addresses.' });
  });

  it('sends a search to the start page from the address bar, and refuses one from Claude', () => {
    expect(addressFrom('how to fix login bug', { search: true })).toEqual({
      url: 'lortle://start/?q=how+to+fix+login+bug',
    });
    expect(addressFrom('how to fix login bug')).toEqual({
      refused: 'The bar TV only takes web addresses.',
    });
  });
});
