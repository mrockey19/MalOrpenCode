import lortFace from '../../../../assets/brand/face.svg';
import { panelOpen, useApp } from '../state';
import { useEffects } from './live';
import fx from './effects.module.css';

/** Malört spilled on the sidebar after a shot. A click wipes one. */
export function Spills() {
  const spills = useEffects((s) => s.spills);
  const wipe = useEffects((s) => s.wipe);
  if (spills.length === 0) return null;
  return (
    <div className={fx.spills}>
      {spills.map((spill) => (
        <button
          key={spill.id}
          type="button"
          className={fx.spill}
          data-testid="spill"
          aria-label="Wipe up the spill"
          style={{
            left: `${String(spill.x * 100)}%`,
            top: `${String(spill.y * 100)}%`,
            width: `${String(spill.size)}px`,
            height: `${String(spill.size * 0.8)}px`,
            transform: `rotate(${String(spill.rotation)}deg)`,
          }}
          onClick={() => wipe(spill.id)}
        />
      ))}
    </div>
  );
}

/** The Lört Face in the corner of the left panel, when a tool failed. It folds away with it. */
export function LortFace() {
  const face = useEffects((s) => s.face);
  const leftOpen = useApp((s) => panelOpen(s, 'left'));
  if (face === null || !leftOpen) return null;
  return (
    <div className={fx.face} role="status" data-testid="lort-face">
      <img src={lortFace} alt="" width={32} height={32} />
      {face.text}
    </div>
  );
}
