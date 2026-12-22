import { describe, expect, it } from 'vitest';
import { mentions } from '../../scripts/this-mac';

describe('a name in a text', () => {
  it.each([
    ['Signed in as pat', 'pat'],
    ['/Users/pat/bar', 'Pat'],
    ['Pat’s MacBook Pro', "Pat's MacBook Pro"],
    ['bar-mac-2.local', 'bar-mac-2'],
    ['Zoë, one more?', 'zoë'],
  ])('is found in "%s"', (text, name) => {
    expect(mentions(text, name)).toBe(true);
  });

  it.each([
    ['MalÖrpenCode', 'code'],
    ['MalÖrpenCode', 'mal'],
    ['Put the menu online', 'me'],
    ['Who has the bats?', 'bat'],
    ['Side B plays first', '.*'],
  ])('is not a piece of a word in "%s"', (text, name) => {
    expect(mentions(text, name)).toBe(false);
  });
});
