import { memo, useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown, { type Options } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { BarState } from '../../../shared/bar';
import { rehypeSlur } from '../effects/rehype-slur';

interface MarkdownProps {
  text: string;
  slur?: { state: BarState; seed: number };
}

/** How often a reply that is still coming in is drawn again. */
const REDRAW_MS = 80;

/**
 * A reply, drawn a few times a second while it comes in: reading the whole of it as Markdown for
 * every few letters costs more memory than everything else in the window.
 */
export function Reply({ text, streaming, ...props }: MarkdownProps & { streaming: boolean }) {
  const [drawn, setDrawn] = useState(text);
  const latest = useRef(text);
  useEffect(() => {
    latest.current = text;
  }, [text]);
  useEffect(() => {
    if (!streaming) return;
    const timer = setInterval(() => setDrawn(latest.current), REDRAW_MS);
    return () => clearInterval(timer);
  }, [streaming]);
  return <Markdown text={streaming ? drawn : text} {...props} />;
}

/**
 * Claude's text as Markdown, read again only when it changes. Raw HTML and images are dropped,
 * and links don't navigate. With `slur`, his words show slurred for how drunk he was; the real
 * words stay underneath.
 */
const Markdown = memo(function Markdown({ text, slur }: MarkdownProps) {
  const rehypePlugins = useMemo(
    () => (slur === undefined ? [] : [[rehypeSlur, slur]]) as NonNullable<Options['rehypePlugins']>,
    [slur],
  );
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={rehypePlugins}
      skipHtml
      disallowedElements={['img']}
      unwrapDisallowed
      components={{
        a: ({ href, children }) => (
          <a href={href} data-tip={href} onClick={(e) => e.preventDefault()}>
            {children}
          </a>
        ),
      }}
    >
      {text}
    </ReactMarkdown>
  );
}, sameMarkdown);

function sameMarkdown(a: MarkdownProps, b: MarkdownProps): boolean {
  return a.text === b.text && a.slur?.state === b.slur?.state && a.slur?.seed === b.slur?.seed;
}
