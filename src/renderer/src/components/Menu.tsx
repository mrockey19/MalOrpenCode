import { useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { gagged } from '../pranks/bartender';
import { Floating, focusables } from './Floating';
import ui from './workspace.module.css';

export interface MenuItem {
  label: string;
  onSelect: () => void;
  disabled?: boolean;
  /** A gag target: now and then the Bartender asks "are you sure?" before it goes ahead. */
  gag?: boolean;
  tip?: string;
  /** One of several to choose from: whether it is the one chosen. */
  checked?: boolean;
}

/** A line that names the items under it. */
export interface MenuHeading {
  heading: string;
}

/** A button that opens a short list of actions, worked by mouse or with the arrow keys. */
export function Menu({
  label,
  items,
  className,
  buttonClassName = ui.menuButton,
  children = '⋯',
  button: ownButton,
  align = 'end',
  disabled = false,
  onOpen,
}: {
  label: string;
  items: (MenuItem | MenuHeading)[];
  className?: string | undefined;
  buttonClassName?: string | undefined;
  /** What the button shows. */
  children?: ReactNode;
  /** The button, for a card that one of the items opens beside it. */
  button?: RefObject<HTMLButtonElement | null>;
  /** Which edge of the button the list lines up with. */
  align?: 'start' | 'end';
  disabled?: boolean;
  onOpen?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const madeButton = useRef<HTMLButtonElement>(null);
  const button = ownButton ?? madeButton;
  const close = () => setOpen(false);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Tab') {
      event.preventDefault();
      close();
      return;
    }
    const choices = focusables(event.currentTarget);
    const at = choices.indexOf(document.activeElement as HTMLElement);
    const to = {
      ArrowDown: at + 1,
      ArrowUp: at < 0 ? choices.length - 1 : at - 1 + choices.length,
      Home: 0,
      End: choices.length - 1,
    }[event.key];
    if (to === undefined || choices.length === 0) return;
    event.preventDefault();
    choices[to % choices.length]?.focus();
  };

  return (
    <div className={`${ui.menuRoot} ${className ?? ''}`}>
      <button
        ref={button}
        type="button"
        className={buttonClassName}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => {
          if (!open) onOpen?.();
          setOpen(!open);
        }}
      >
        {children}
      </button>
      {open && (
        <Floating
          opener={button}
          onClose={close}
          role="menu"
          label={label}
          align={align}
          className={ui.menu}
          takesFocus
        >
          <div className={ui.menuItems} role="presentation" onKeyDown={onKeyDown}>
            {items.map((item, i) =>
              'heading' in item ? (
                <div key={i} className={ui.menuHeading} role="presentation">
                  {item.heading}
                </div>
              ) : (
                <button
                  key={i}
                  type="button"
                  role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
                  aria-checked={item.checked}
                  className={ui.menuItem}
                  disabled={item.disabled}
                  data-tip={item.tip}
                  data-prank={item.gag === true ? 'gag' : undefined}
                  onClick={() => {
                    close();
                    if (item.gag === true) gagged(item.onSelect);
                    else item.onSelect();
                  }}
                >
                  {item.label}
                </button>
              ),
            )}
          </div>
        </Floating>
      )}
    </div>
  );
}
