/**
 * Finds in a text what may not leave this Mac: who works on it, its folders, the names of other
 * projects, addresses and keys. It judges each match by itself, so one that may stand never
 * excuses another on the same line.
 */
import { recordingIn } from './fixture-file';
import { CREDENTIAL_EXPIRES_AT, streamedTexts } from './scrub';
import type { Mac } from './this-mac';

export interface Private {
  mac: Mac;
  /** The names and the addresses in the private repository's history. */
  authors: string[];
  addresses: string[];
  /** The names of other projects. */
  words: string[];
  /** What may stand though the owner's name is in it, as whole words: the account, the bundle id. */
  allowed: string[];
}

interface Rule {
  what: string;
  pattern: RegExp;
  /** Whether a match may stand after all. */
  passes?: (match: RegExpExecArray, text: string) => boolean;
}

/** Addresses that reach nobody. */
const NOBODY =
  /^(?:[^@]*no-?reply@.*|.*@users\.noreply\.github\.com|.*@(?:.*\.)?example\.(?:com|org|net))$/;

const KEYS = [
  /\bsk-[\w-]{20,}/,
  /\bgh[pousr]_\w{20,}/,
  /\bgithub_pat_\w{20,}/,
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/,
  /\bAIza[\w-]{30,}/,
  /\bxox[a-z]-[\w-]{10,}/,
  /\bnpm_\w{30,}/,
  /\blin_api_\w{20,}/,
  /\bglpat-[\w-]{20,}/,
  /\b[sr]k_(?:live|test)_\w{16,}/,
  /\bwhsec_\w{24,}/,
  /\bya29\.[\w-]{20,}/,
  /\bGOCSPX-[\w-]{20,}/,
  /\bhf_\w{30,}/,
  /\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
];

/** Each private detail in a file, its name or a message, as a line that says where and what. */
export function privateDetails(place: string, text: string, secrets: Private): string[] {
  const rules = rulesFor(secrets).filter(
    // The lockfile is npm's: it names packages and their versions, some of which read as addresses.
    ({ what }) => !(what === ADDRESS && place === 'pnpm-lock.yaml'),
  );
  const found = matches(rules, text).map(
    ({ what, match, line }) => `${place}:${String(line)}: ${what} ("${match}")`,
  );
  // A path that runs across a recording's pieces is whole only once they are put together.
  const recording = recordingIn(text);
  const streamed = (recording === null ? [] : streamedTexts(recording)).flatMap((said) =>
    matches(rules, said).map(
      ({ what, match }) => `${place}, across streamed pieces: ${what} ("${match}")`,
    ),
  );
  return [...new Set([...found, ...streamed])];
}

const ADDRESS = 'an email address';

function rulesFor({ mac, authors, addresses, words, allowed }: Private): Rule[] {
  const { user, nameParts } = mac.person;
  const whole = (text: string) => `(?<![\\w.-])${literally(text)}(?![\\w])`;
  const mayStand = new RegExp(allowed.map((text) => whole(plain(text))).join('|'), 'g');
  const stands: Rule['passes'] = (match, text) =>
    [...text.matchAll(mayStand)].some(
      (span) =>
        span.index <= match.index && match.index + match[0].length <= span.index + span[0].length,
    );
  const anywhere = (what: string, texts: string[], passes?: Rule['passes']): Rule[] =>
    texts.map((text) => ({
      what,
      pattern: new RegExp(literally(plain(text)), 'g'),
      ...(passes && { passes }),
    }));
  return [
    ...anywhere("this Mac's user name", [user], stands),
    ...anywhere("one of this Mac's names", mac.names, stands),
    ...anywhere("part of its owner's name", nameParts, stands),
    ...authors.map((name) => ({
      what: "a name from the private repository's history",
      pattern: new RegExp(whole(plain(name)), 'g'),
      passes: stands,
    })),
    ...anywhere("an address from the private repository's history", addresses),
    ...anywhere("this Mac's temp folder", [mac.tempFolderId, dashed(mac.tempFolderId)]),
    { what: "a Mac's temp folder", pattern: /\bvar[/-]folders[/-]\w+[/-][\w-]{20,}/g },
    {
      what: 'the date a sign-in runs out',
      pattern: /credential_expires_at\W{0,5}(\d[^"',\s}]*)/g,
      passes: (match) => match[1] === plain(CREDENTIAL_EXPIRES_AT),
    },
    ...words.map((word) => ({ what: 'a private word', pattern: anySpelling(word) })),
    {
      what: ADDRESS,
      pattern: /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/g,
      passes: ([address]) => NOBODY.test(address),
    },
  ];
}

function matches(rules: Rule[], text: string) {
  const searched = plain(text);
  const found = rules.flatMap(({ what, pattern, passes }) =>
    [...searched.matchAll(pattern)]
      .filter((match) => !(passes?.(match, searched) ?? false))
      .map((match) => ({ what, match: match[0], line: lineAt(searched, match.index) })),
  );
  // A key is known by its exact letters.
  const keys = KEYS.flatMap((pattern) =>
    [...text.matchAll(new RegExp(pattern, 'g'))].map((match) => ({
      what: 'a key',
      match: `${match[0].slice(0, 8)}…`,
      line: lineAt(text, match.index),
    })),
  );
  return [...found, ...keys];
}

const lineAt = (text: string, place: number) => text.slice(0, place).split('\n').length;

/** The text as it is searched: in small letters, and with one kind of apostrophe. */
function plain(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'");
}

/**
 * A name however it is written: as one word, or as several with spaces, hyphens or underscores
 * between them. Where its words part can't be told from the name, so they may part anywhere.
 */
function anySpelling(word: string): RegExp {
  const letters = [...plain(word).replace(/[\s_-]+/g, '')];
  return new RegExp(letters.map(literally).join('[\\s_-]*'), 'g');
}

const dashed = (text: string) => text.replace(/[^A-Za-z0-9]/g, '-');

const literally = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
