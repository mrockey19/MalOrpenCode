/**
 * Chrome's own user agent, from the one Electron gives, which adds the app's name and its own.
 * Every product Chrome doesn't name goes, whatever it is called: Electron leaves out letters
 * that aren't ASCII, so the app's name doesn't arrive as it is spelled.
 */
export function plainUserAgent(electronUserAgent: string): string {
  return electronUserAgent.replace(/\s(?!AppleWebKit\/|Chrome\/|Safari\/)[^\s/()]+\/\S+/g, '');
}
