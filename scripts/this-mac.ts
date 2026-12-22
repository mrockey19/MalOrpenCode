/**
 * What names the person at this Mac: what the recordings are scrubbed of, and what may not be in a
 * public copy.
 */
import { execFileSync } from 'node:child_process';
import { homedir, hostname, userInfo } from 'node:os';

export interface Person {
  user: string;
  home: string;
  /** The parts of their full name, as macOS knows it, of three letters or more. */
  nameParts: string[];
}

export interface Mac {
  person: Person;
  /** Everything it is called: in Settings, on the local network, and by its own shell. */
  names: string[];
  /** The part of the temp folder's path that is this account's alone. */
  tempFolderId: string;
}

/** Throws where one of them can't be told: a check that doesn't know what to look for finds nothing. */
export function thisMac(): Mac {
  const mac = {
    person: thisPerson(),
    names: computerNames(),
    tempFolderId:
      /\/var\/folders\/[^/]+\/([^/]+)\//.exec(ask('getconf', 'DARWIN_USER_TEMP_DIR'))?.[1] ?? '',
  };
  if (mac.person.nameParts.length === 0 || mac.names.length === 0 || mac.tempFolderId === '') {
    throw new Error(
      "Couldn't tell whose Mac this is: its owner's name, its own or its temp folder.",
    );
  }
  return mac;
}

export function thisPerson(): Person {
  return {
    user: userInfo().username,
    home: homedir(),
    nameParts: ask('id', '-F')
      .split(/\s+/)
      .filter((part) => part.length >= 3),
  };
}

/** Everything this computer is called, a Mac or not. */
export function computerNames(): string[] {
  const names = ['ComputerName', 'LocalHostName', 'HostName'].map((key) =>
    ask('scutil', '--get', key),
  );
  return [...new Set([...names, hostname().replace(/\.local$/, '')])].filter((n) => n !== '');
}

/** Whether a text names somebody or something, as a word of its own and in any case. */
export function mentions(text: string, name: string): boolean {
  const plain = (words: string) => words.normalize('NFC').replace(/[\u2018\u2019]/g, "'");
  const literally = plain(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\p{L}\\p{N}])${literally}(?![\\p{L}\\p{N}])`, 'iu').test(plain(text));
}

/** What a command answers, or nothing: not every Mac has every name, and Linux has no `id -F`. */
function ask(command: string, ...args: string[]): string {
  try {
    return execFileSync(command, args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}
