import { PACKAGE_NAME } from '../brand';

/**
 * The messages the preload script posts to the page when main hands over a port, one name per
 * port.
 */
export const ENGINE_PORT = `${PACKAGE_NAME}:engine-port`;
export const TERMINAL_PORT = `${PACKAGE_NAME}:terminal-port`;
export const BROWSER_PORT = `${PACKAGE_NAME}:browser-port`;
