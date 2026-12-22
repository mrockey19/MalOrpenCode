import { useEffect, useEffectEvent, useRef, type ReactNode, type RefObject } from 'react';
import app from './app.module.css';
import { MESSAGE_BOX_ID } from './MessageBox';
import ui from './workspace.module.css';

/**
 * A modal dialog: Escape or a click outside cancels. Focus starts on the first control, and goes
 * back to where it was when the dialog closes, or to the message box if that is gone.
 */
export function Dialog({
  label,
  onCancel,
  leadsOn,
  children,
}: {
  label: string;
  onCancel: () => void;
  /** Set when closing leads on to something that takes the focus once it is there. */
  leadsOn?: RefObject<boolean>;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const cancel = useEffectEvent(onCancel);
  // Once, on opening: what changes in the dialog later must not move the focus.
  useEffect(() => {
    const from = document.activeElement;
    const focusable = box.current?.querySelector<HTMLElement>('input, button:not([disabled])');
    focusable?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        cancel();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      if (leadsOn?.current === true) return;
      // What closed it may have moved the focus somewhere of its own by now.
      for (const back of [from, document.getElementById(MESSAGE_BOX_ID)]) {
        if (document.activeElement !== document.body) return;
        if (back instanceof HTMLElement) back.focus({ preventScroll: true });
      }
    };
  }, [leadsOn]);
  return (
    <div
      className={ui.overlay}
      onMouseDown={(e) => {
        if (e.target !== e.currentTarget) return;
        // Or the press itself would take the focus away again, once closing has given it back.
        e.preventDefault();
        onCancel();
      }}
    >
      <div ref={box} className={ui.dialog} role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </div>
  );
}

/** A plain confirm: says what will happen, with the action's own name on its button. */
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  danger = false,
  flavor = null,
  onConfirm,
  onCancel,
}: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  /** The Bartender's line above the buttons; the buttons keep their plain names. */
  flavor?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog label={title} onCancel={onCancel}>
      <h2 className={ui.dialogTitle}>{title}</h2>
      <div className={ui.dialogBody}>{children}</div>
      {flavor !== null && (
        <p className={ui.flavor} data-testid="flavor">
          {flavor}
        </p>
      )}
      <div className={ui.dialogActions}>
        <button type="button" className={app.button} onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className={`${app.button} ${danger ? app.danger : app.primary}`}
          onClick={onConfirm}
        >
          {confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}
