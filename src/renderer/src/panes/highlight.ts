import {
  createCssVariablesTheme,
  createHighlighterCore,
  type HighlighterCore,
  type LanguageInput,
} from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import { PACKAGE_NAME } from '../../../shared/brand';

/**
 * Syntax colours for the file viewer and diffs. Colours are CSS variables (`--shiki-token-*` in
 * the theme), so a theme restyles code without highlighting again. Grammars load the first time
 * a file needs them, and the regex engine is plain JavaScript: no WebAssembly, which the page's
 * content-security policy doesn't allow.
 */

/** One coloured run of text. */
export interface Token {
  text: string;
  color?: string;
  italic?: boolean;
  bold?: boolean;
}

/** Bigger files are shown plain: colouring them would hold up the window. */
const MAX_CHARS = 200_000;
const MAX_LINES = 5_000;

const GRAMMARS = {
  c: () => import('shiki/langs/c.mjs'),
  cpp: () => import('shiki/langs/cpp.mjs'),
  csharp: () => import('shiki/langs/csharp.mjs'),
  css: () => import('shiki/langs/css.mjs'),
  diff: () => import('shiki/langs/diff.mjs'),
  docker: () => import('shiki/langs/docker.mjs'),
  dotenv: () => import('shiki/langs/dotenv.mjs'),
  go: () => import('shiki/langs/go.mjs'),
  graphql: () => import('shiki/langs/graphql.mjs'),
  hcl: () => import('shiki/langs/hcl.mjs'),
  html: () => import('shiki/langs/html.mjs'),
  ini: () => import('shiki/langs/ini.mjs'),
  java: () => import('shiki/langs/java.mjs'),
  javascript: () => import('shiki/langs/javascript.mjs'),
  json: () => import('shiki/langs/json.mjs'),
  jsonc: () => import('shiki/langs/jsonc.mjs'),
  jsx: () => import('shiki/langs/jsx.mjs'),
  kotlin: () => import('shiki/langs/kotlin.mjs'),
  lua: () => import('shiki/langs/lua.mjs'),
  make: () => import('shiki/langs/make.mjs'),
  markdown: () => import('shiki/langs/markdown.mjs'),
  php: () => import('shiki/langs/php.mjs'),
  python: () => import('shiki/langs/python.mjs'),
  ruby: () => import('shiki/langs/ruby.mjs'),
  rust: () => import('shiki/langs/rust.mjs'),
  scss: () => import('shiki/langs/scss.mjs'),
  shellscript: () => import('shiki/langs/shellscript.mjs'),
  sql: () => import('shiki/langs/sql.mjs'),
  swift: () => import('shiki/langs/swift.mjs'),
  terraform: () => import('shiki/langs/terraform.mjs'),
  toml: () => import('shiki/langs/toml.mjs'),
  tsx: () => import('shiki/langs/tsx.mjs'),
  typescript: () => import('shiki/langs/typescript.mjs'),
  xml: () => import('shiki/langs/xml.mjs'),
  yaml: () => import('shiki/langs/yaml.mjs'),
} satisfies Record<string, () => Promise<{ default: LanguageInput }>>;

type Language = keyof typeof GRAMMARS;

const BY_EXTENSION: Record<string, Language> = {
  c: 'c',
  h: 'c',
  cc: 'cpp',
  cpp: 'cpp',
  hpp: 'cpp',
  cs: 'csharp',
  css: 'css',
  diff: 'diff',
  patch: 'diff',
  env: 'dotenv',
  go: 'go',
  graphql: 'graphql',
  gql: 'graphql',
  hcl: 'hcl',
  html: 'html',
  htm: 'html',
  ini: 'ini',
  java: 'java',
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  json: 'json',
  jsonc: 'jsonc',
  jsx: 'jsx',
  kt: 'kotlin',
  kts: 'kotlin',
  lua: 'lua',
  md: 'markdown',
  markdown: 'markdown',
  php: 'php',
  py: 'python',
  rb: 'ruby',
  rs: 'rust',
  scss: 'scss',
  sh: 'shellscript',
  bash: 'shellscript',
  zsh: 'shellscript',
  sql: 'sql',
  swift: 'swift',
  tf: 'terraform',
  toml: 'toml',
  tsx: 'tsx',
  ts: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  xml: 'xml',
  svg: 'xml',
  plist: 'xml',
  yml: 'yaml',
  yaml: 'yaml',
};

const BY_NAME: Record<string, Language> = {
  Dockerfile: 'docker',
  Makefile: 'make',
  '.zshrc': 'shellscript',
  '.bashrc': 'shellscript',
  '.zprofile': 'shellscript',
  '.profile': 'shellscript',
  '.env': 'dotenv',
};

export function languageOf(path: string): Language | null {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const byName = BY_NAME[name];
  if (byName) return byName;
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return null;
  return BY_EXTENSION[name.slice(dot + 1).toLowerCase()] ?? null;
}

const THEME = createCssVariablesTheme({ name: PACKAGE_NAME, variablePrefix: '--shiki-' });

let highlighter: Promise<HighlighterCore> | null = null;
const loaded = new Map<Language, Promise<void>>();

function load(language: Language): Promise<HighlighterCore> {
  highlighter ??= createHighlighterCore({
    themes: [THEME],
    langs: [],
    engine: createJavaScriptRegexEngine(),
  });
  return highlighter.then(async (core) => {
    let grammar = loaded.get(language);
    if (!grammar) {
      grammar = GRAMMARS[language]().then((module) => core.loadLanguage(module.default));
      loaded.set(language, grammar);
    }
    await grammar;
    return core;
  });
}

/**
 * The text's lines as coloured tokens, or null when the file's language is unknown or the text
 * is too big to colour quickly.
 */
export async function highlight(text: string, path: string): Promise<Token[][] | null> {
  const language = languageOf(path);
  if (language === null || text.length > MAX_CHARS) return null;
  if (text.split('\n', MAX_LINES + 1).length > MAX_LINES) return null;
  const core = await load(language);
  const lines = core.codeToTokensBase(text, { lang: language, theme: THEME.name ?? PACKAGE_NAME });
  return lines.map((line) =>
    line.map((token) => ({
      text: token.content,
      ...(token.color !== undefined && { color: token.color }),
      ...((token.fontStyle ?? 0) & 1 ? { italic: true } : {}),
      ...((token.fontStyle ?? 0) & 2 ? { bold: true } : {}),
    })),
  );
}
