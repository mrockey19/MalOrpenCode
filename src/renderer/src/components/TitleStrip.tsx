import { comboLabel, currentPlatform, keymapFor } from '../keymap';
import { panelOpen, sessionOnScreen, useApp, type PanelSide } from '../state';
import { togglePanel } from '../workspace/actions';
import { Lights } from './Decor';
import { Icon } from './Icon';
import styles from './strip.module.css';

/**
 * The strip across the top of the window: what it is dragged by, beside the Mac's own three
 * buttons, with a button at each end that folds the panel under it, where there are panels.
 */
export function TitleStrip({ folds = true }: { folds?: boolean }) {
  const hasSession = useApp((s) => sessionOnScreen(s) !== undefined);
  return (
    <div className={styles.strip} data-testid="title-strip" data-platform={currentPlatform()}>
      {folds && <FoldButton side="left" />}
      <Lights />
      {folds && <FoldButton side="right" disabled={!hasSession} />}
    </div>
  );
}

function FoldButton({ side, disabled = false }: { side: PanelSide; disabled?: boolean }) {
  const open = useApp((s) => panelOpen(s, side)) && !disabled;
  const overrides = useApp((s) => s.settings.keymap);
  const label = `${open ? 'Hide' : 'Show'} the ${side} panel`;
  const combo = comboLabel(keymapFor(overrides)[`${side}-panel`], currentPlatform());
  return (
    <button
      type="button"
      className={styles.fold}
      aria-label={label}
      data-tip={`${label} (${combo})`}
      disabled={disabled}
      onClick={() => togglePanel(side)}
    >
      <Icon name={`${side}-panel`} />
    </button>
  );
}
