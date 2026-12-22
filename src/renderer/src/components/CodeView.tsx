import { useEffect, useMemo, useState } from 'react';
import { highlight, type Token } from '../panes/highlight';
import styles from './panes.module.css';

/** A read-only file, with line numbers, coloured by its language once the grammar has loaded. */
export function CodeView({ text, path }: { text: string; path: string }) {
  const lines = useMemo(() => text.replace(/\n$/, '').split('\n'), [text]);
  const tokens = useColours(lines, path, colourLines);
  return (
    <div className={styles.codeView} data-testid="code-view" role="group" aria-label={path}>
      <pre className={styles.gutter} aria-hidden="true">
        {lines.map((_, i) => i + 1).join('\n')}
      </pre>
      <pre className={styles.codeText}>
        {tokens === null
          ? lines.join('\n')
          : lines.map((line, i) => (
              <span key={i}>
                <Tokens text={line} tokens={tokens[i]} />
                {i < lines.length - 1 ? '\n' : ''}
              </span>
            ))}
      </pre>
    </div>
  );
}

/**
 * Colours worked out for `source`, kept with the source they belong to: while the colours of
 * new text are being worked out, the old ones are never drawn over it.
 */
export function useColours<S, T>(
  source: S,
  path: string,
  colour: (source: S, path: string) => Promise<T>,
): T | null {
  const [done, setDone] = useState<{ source: S; path: string; colours: T } | null>(null);
  useEffect(() => {
    let current = true;
    void colour(source, path).then((colours) => {
      if (current) setDone({ source, path, colours });
    });
    return () => {
      current = false;
    };
  }, [source, path, colour]);
  return done !== null && done.source === source && done.path === path ? done.colours : null;
}

function colourLines(lines: string[], path: string): Promise<Token[][] | null> {
  return highlight(lines.join('\n'), path);
}

/** A line's coloured tokens, or its plain text while there are none. */
export function Tokens({ text, tokens }: { text: string; tokens: Token[] | undefined }) {
  if (tokens === undefined) return <>{text}</>;
  return (
    <>
      {tokens.map((token, i) => (
        <span
          key={i}
          style={{
            color: token.color,
            fontStyle: token.italic ? 'italic' : undefined,
            fontWeight: token.bold ? 700 : undefined,
          }}
        >
          {token.text}
        </span>
      ))}
    </>
  );
}
