import { describe, expect, it } from 'vitest';
import { lortlePage } from '../../src/main/browser/lortle';
import CHANNELS from '../../src/shared/channels.json';

async function page(address: string) {
  const response = lortlePage(address, CHANNELS);
  return { html: await response.text(), policy: response.headers.get('content-security-policy') };
}

describe('Lörtle, the start page', () => {
  it('answers every search with the four channels, each with its blurb', async () => {
    const { html } = await page('lortle://start/?q=how+to+fix+login+bug');
    expect(html).toContain('how to fix login bug');
    for (const blurb of [
      "Malört. It's what you meant.",
      "Gun sites. Your dad's already on it.",
      'Butt rock. You know what you did.',
      "Maxim. Don't make it weird.",
    ]) {
      expect(html).toContain(blurb.replace(/'/g, '&#39;'));
    }
    expect(html).toContain('https://malort.com/');
    expect(html).toContain('Results not guaranteed. Neither is anything.');
  });

  it('shows the search box on the start page, and escapes what was searched for', async () => {
    const start = await page('lortle://start/');
    expect(start.html).toContain('placeholder="Search for something you&#39;ll regret."');
    const nasty = await page('lortle://start/?q=%3Cscript%3Ealert(1)%3C%2Fscript%3E');
    expect(nasty.html).not.toContain('<script>');
  });

  it('runs no script, and its search goes nowhere but Lörtle itself', async () => {
    const { policy } = await page('lortle://start/');
    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain('form-action lortle:');
    expect(policy).not.toContain('script-src');
  });
});
