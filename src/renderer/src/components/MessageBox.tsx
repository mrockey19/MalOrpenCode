import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';
import { completeTrigger, findTrigger, type Trigger } from '../conversation/triggers';
import { sendToEngine } from '../engine-link';
import { isField } from '../fields';
import { modalOpen } from '../floating/top-layer';
import { currentPlatform, sendsMessage } from '../keymap';
import { useApp } from '../state';
import { fuzzyFilter } from '../workspace/fuzzy';
import { MAX_IMAGES, MAX_PROMPT_LENGTH } from '../../../shared/ports/protocol';
import {
  IMAGE_MEDIA_TYPES,
  type ImageAttachment,
  type ImageMediaType,
} from '../../../shared/transcript';
import type { CommandOption } from '../../../shared/workspace';
import app from './app.module.css';
import { Floating } from './Floating';
import styles from './conversation.module.css';
import ui from './workspace.module.css';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MEDIA_TYPES = new Set<string>(IMAGE_MEDIA_TYPES);
export const MESSAGE_BOX_ID = 'composer-input';

const intoView = (option: HTMLElement | null) => option?.scrollIntoView({ block: 'nearest' });

/**
 * The box a message to Claude is written in, and its Send button. Enter sends and Shift+Enter
 * breaks the line; @ offers the project's files, / at the start offers Claude Code's commands and
 * skills, and images can be pasted or dropped in. What is written is its owner's to keep.
 */
export function MessageBox({
  className = styles.composerWrap,
  text,
  images,
  onText,
  onImages,
  onSend,
  projectId,
  commands,
  closed = false,
  locked = false,
  sendLabel = 'Send',
  textClassName,
  above,
  beside,
  below,
}: {
  className?: string | undefined;
  text: string;
  images: ImageAttachment[];
  onText: (text: string) => void;
  /** Changes the images there are by then: reading one from a file takes a moment. */
  onImages: (change: (images: ImageAttachment[]) => ImageAttachment[]) => void;
  /** Takes the message, trimmed; emptying the box is its owner's too. */
  onSend: (text: string) => void;
  /** The project whose files @ offers, if there is one. */
  projectId: string | null;
  /** What / offers. */
  commands: CommandOption[];
  /** Whether nothing can be sent now; the draft waits. */
  closed?: boolean;
  /** While what was sent waits for its answer: nothing here can be changed or sent. */
  locked?: boolean;
  sendLabel?: string;
  textClassName?: string | undefined;
  /** What stands over the box, between the text and Send, and under the box. */
  above?: ReactNode;
  beside?: ReactNode;
  below?: ReactNode;
}) {
  const files = useApp((s) => (projectId === null ? undefined : s.projectFiles[projectId]));
  const keymapOverrides = useApp((s) => s.settings.keymap);
  const showNotice = useApp((s) => s.showBoxNotice);
  const cursorWanted = useApp((s) => s.cursorWanted);
  const wantCursor = useApp((s) => s.wantCursor);
  const box = useRef<HTMLTextAreaElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [trigger, setTrigger] = useState<Trigger | null>(null);
  const dismissed = useRef<Trigger | null>(null);
  const [highlight, setHighlight] = useState(0);
  const shut = closed || locked;
  const empty = text.trim().length === 0 && images.length === 0;

  useEffect(() => {
    if (cursorWanted === false) return;
    const taken = modalOpen() || (cursorWanted === 'if-free' && isField(document.activeElement));
    if (!taken) box.current?.focus();
    wantCursor(false);
  }, [cursorWanted, wantCursor]);

  const options = useMemo(() => {
    if (trigger === null) return [];
    if (trigger.kind === 'mention') {
      return fuzzyFilter(files ?? [], trigger.query, (f) => f, 8).map((f) => ({
        value: f,
        label: f,
        detail: '',
      }));
    }
    return fuzzyFilter(commands, trigger.query, (c) => c.name, 8).map((c) => ({
      value: c.name,
      label: `/${c.name}`,
      detail: c.description,
    }));
  }, [trigger, files, commands]);

  const mentioning = trigger?.kind === 'mention';
  useEffect(() => {
    if (mentioning && projectId !== null) sendToEngine({ type: 'list-files', projectId });
  }, [mentioning, projectId]);

  const readTrigger = (written: string, caret: number) => {
    const next = findTrigger(written, caret);
    // A list the user closed stays closed until what it was for changes.
    const last = dismissed.current;
    if (last !== null && next?.start === last.start && next.query === last.query) return;
    dismissed.current = null;
    setTrigger(next);
    if (next?.query !== trigger?.query || next?.kind !== trigger?.kind) setHighlight(0);
  };

  const pick = (value: string) => {
    if (trigger === null) return;
    const done = completeTrigger(text, trigger, value);
    // The text goes in now, so the caret is in place before the next key.
    flushSync(() => {
      onText(done.text);
      setTrigger(null);
    });
    box.current?.setSelectionRange(done.caret, done.caret);
  };

  const send = () => {
    const message = text.trim();
    if (empty || shut) return;
    if (message.length > MAX_PROMPT_LENGTH) {
      showNotice(
        `That message is ${message.length.toLocaleString()} characters; the most one can hold is ${MAX_PROMPT_LENGTH.toLocaleString()}. It is still in the box.`,
      );
      return;
    }
    // Messages handed back come with all their images, however many that makes.
    if (images.length > MAX_IMAGES) {
      showNotice(
        `That message has ${String(images.length)} images; the most one can hold is ${String(MAX_IMAGES)}. It is still in the box.`,
      );
      return;
    }
    onSend(message);
    setTrigger(null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // These keys belong to the input method while it is putting a word together.
    if (event.nativeEvent.isComposing) return;
    if (trigger !== null && options.length > 0) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        setHighlight((h) => (h + step + options.length) % options.length);
        return;
      }
      const plain = !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey;
      if (plain && (event.key === 'Enter' || event.key === 'Tab')) {
        event.preventDefault();
        const option = options[highlight];
        if (option) pick(option.value);
        return;
      }
    }
    if (sendsMessage(event, keymapOverrides, currentPlatform())) {
      event.preventDefault();
      // A key held past a picked suggestion, or past the message it sent, sends nothing more.
      if (!event.repeat) send();
    }
  };

  const addFiles = async (list: File[]) => {
    if (locked) return;
    const added: ImageAttachment[] = [];
    for (const file of list) {
      if (!MEDIA_TYPES.has(file.type) || file.size > MAX_IMAGE_BYTES) {
        showNotice('Images must be PNG, JPEG, GIF or WebP, up to 5 MB each.');
        continue;
      }
      added.push({ mediaType: file.type as ImageMediaType, data: await base64Of(file) });
    }
    onImages((current) => {
      // What is there stays, even if more was handed back than one message can hold.
      const room = Math.max(0, MAX_IMAGES - current.length);
      if (added.length > room) showNotice(`At most ${String(MAX_IMAGES)} images per message.`);
      return [...current, ...added.slice(0, room)];
    });
  };

  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = [...event.clipboardData.items]
      .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter((file): file is File => file !== null);
    if (pasted.length === 0) return;
    event.preventDefault();
    void addFiles(pasted);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    const dropped = [...event.dataTransfer.files].filter((f) => f.type.startsWith('image/'));
    if (dropped.length === 0) return;
    event.preventDefault();
    void addFiles(dropped);
  };

  return (
    <div
      className={className}
      onDragOver={(e) => {
        if ([...e.dataTransfer.types].includes('Files')) e.preventDefault();
      }}
      onDrop={onDrop}
    >
      {above}
      <div ref={wrap} className={styles.composer}>
        {trigger !== null && options.length > 0 && (
          <Floating
            opener={wrap}
            onClose={() => {
              dismissed.current = trigger;
              setTrigger(null);
            }}
            role="listbox"
            label={trigger.kind === 'mention' ? 'Files' : 'Commands'}
            side="above"
            matchWidth
          >
            {options.map((option, i) => (
              <div
                key={option.value}
                ref={i === highlight ? intoView : undefined}
                role="option"
                aria-selected={i === highlight}
                className={`${ui.suggestion} ${i === highlight ? ui.suggestionActive : ''}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(option.value);
                }}
              >
                <span className={ui.suggestionLabel}>{option.label}</span>
                {option.detail && <span className={ui.suggestionDetail}>{option.detail}</span>}
              </div>
            ))}
          </Floating>
        )}
        <div className={ui.composerInput}>
          {images.length > 0 && (
            <div className={ui.thumbs} aria-label="Images to send">
              {images.map((image, i) => (
                <span key={i} className={ui.thumbWrap}>
                  <img
                    className={ui.thumb}
                    alt={`Image ${String(i + 1)} to send`}
                    src={`data:${image.mediaType};base64,${image.data}`}
                  />
                  <button
                    type="button"
                    className={ui.thumbRemove}
                    aria-label={`Remove image ${String(i + 1)}`}
                    disabled={locked}
                    onClick={() => onImages((current) => current.filter((_, j) => j !== i))}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
          <textarea
            ref={box}
            id={MESSAGE_BOX_ID}
            aria-label="Message"
            className={textClassName}
            placeholder="Tell Claude what to do…"
            value={text}
            readOnly={locked}
            onChange={(e) => {
              onText(e.target.value);
              readTrigger(e.target.value, e.target.selectionStart);
            }}
            onSelect={(e) => readTrigger(e.currentTarget.value, e.currentTarget.selectionStart)}
            onBlur={() => setTrigger(null)}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
          />
        </div>
        {beside}
        <button
          type="button"
          className={`${app.button} ${app.primary}`}
          disabled={shut || empty}
          onClick={send}
        >
          {sendLabel}
        </button>
      </div>
      {below}
    </div>
  );
}

function base64Of(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      resolve(url.slice(url.indexOf(',') + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error('Could not read the image'));
    reader.readAsDataURL(file);
  });
}
