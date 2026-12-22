import type { Draft, QueuedMessage, RendererCommand } from '../../../shared/ports/protocol';

/**
 * A session's first message, from the main page where it is written to the moment Claude Code has
 * it. Until then this window is the only place it is kept, so whatever ends its way there puts it
 * back in a message box, once, and never sends it again by itself.
 */

/** What is written on the main page. Nothing is made for it until it is sent. */
export interface PageDraft extends Draft {
  /** The project it is for, or null for none. */
  projectId: string | null;
}

export const BLANK_PAGE: PageDraft = { text: '', images: [], projectId: null };

/** The page's message on its way: the engine's answer carries its request id. */
export type StartRequest = Omit<Extract<RendererCommand, { type: 'start-session' }>, 'type'> &
  PageDraft;

export function hasMessage({ text, images }: Draft): boolean {
  return text.trim().length > 0 || images.length > 0;
}

/** The page once its message has gone: blank, but for an image still being read as it went. */
export function pageAfter(sent: StartRequest, page: PageDraft): PageDraft {
  const images = page.images.filter((image) => !sent.images.includes(image));
  return images.length === 0 ? BLANK_PAGE : { ...page, text: '', images };
}

/**
 * What a session whose engine is gone gives back to the user: the messages that waited in its
 * queue, after its first one if Claude Code never showed it has that.
 */
export function givenBack(
  first: QueuedMessage | undefined,
  queued: readonly QueuedMessage[],
): QueuedMessage[] {
  return first === undefined || queued.some(({ id }) => id === first.id)
    ? [...queued]
    : [first, ...queued];
}
