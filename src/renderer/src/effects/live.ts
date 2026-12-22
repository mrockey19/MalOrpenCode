import { create } from 'zustand';
import type { TranscriptEvent } from '../../../shared/transcript';
import { usePranks } from '../pranks/bartender';
import { currentHold, pranksAllowed } from '../pranks/world';
import { useApp } from '../state';
import { soundFor, spills } from './effects';
import { playSound } from './sounds';

/**
 * The effects of what happens live, as it happens: a pour's animation, a spill, a sound, and the
 * Lört Face when a tool fails. A transcript read back later shows none of them again.
 */

export interface Spill {
  id: string;
  /** Where it landed on the sidebar, as fractions of its width and height. */
  x: number;
  y: number;
  size: number;
  rotation: number;
}

interface EffectsState {
  /** Bar events that arrived live, whose pour animates once. */
  fresh: ReadonlySet<string>;
  spills: Spill[];
  face: { id: number; text: string } | null;
  wipe: (id: string) => void;
}

export const useEffects = create<EffectsState>()((set) => ({
  fresh: new Set(),
  spills: [],
  face: null,
  wipe: (id) => set((state) => ({ spills: state.spills.filter((s) => s.id !== id) })),
}));

const SPILL_MS = 10 * 60_000;
const MAX_SPILLS = 6;
const FACE_MS = 4_000;
const FACE_GAP_MS = 20_000;
let lastFace = 0;
let faces = 0;

/** Events that just came in for a session. */
export function liveEvents(sessionId: string, events: TranscriptEvent[]): void {
  const app = useApp.getState();
  const session = app.sessions.find((s) => s.id === sessionId);
  const nuisance = pranksAllowed(session?.projectId, sessionId);
  for (const event of events) {
    if (event.kind === 'permission-request' || event.kind === 'question-request') {
      // A card needs the user: whatever the Bartender has up goes away (a gag's click with it).
      usePranks.setState({ popup: null, toasts: [] });
      useEffects.setState({ face: null });
    }
    if (event.kind === 'bar') {
      useEffects.setState((state) => ({ fresh: new Set(state.fresh).add(event.id) }));
      const sound = soundFor(event);
      if (sound !== null && app.settings.sounds) playSound(sound);
      if (nuisance && spills(event, Math.random())) spill(event.id);
    }
    if (
      event.kind === 'tool-result' &&
      event.isError &&
      nuisance &&
      app.selectedSessionId === sessionId
    ) {
      lortFace(toolName(app.views[sessionId]?.events ?? [], event.toolUseId));
    }
  }
}

function spill(id: string): void {
  const next: Spill = {
    id,
    x: 0.08 + Math.random() * 0.6,
    y: 0.2 + Math.random() * 0.6,
    size: 60 + Math.random() * 50,
    rotation: Math.random() * 360,
  };
  useEffects.setState((state) => ({ spills: [...state.spills.slice(1 - MAX_SPILLS), next] }));
  setTimeout(() => useEffects.getState().wipe(id), SPILL_MS);
}

function lortFace(tool: string): void {
  const now = Date.now();
  if (now - lastFace < FACE_GAP_MS || currentHold(now) !== null) return;
  lastFace = now;
  const id = ++faces;
  useEffects.setState({ face: { id, text: `${tool} failed. Malört face.` } });
  setTimeout(() => {
    if (useEffects.getState().face?.id === id) useEffects.setState({ face: null });
  }, FACE_MS);
}

function toolName(events: TranscriptEvent[], toolUseId: string): string {
  const call = events.findLast(
    (e): e is Extract<TranscriptEvent, { kind: 'tool-call' }> =>
      e.kind === 'tool-call' && e.toolUseId === toolUseId,
  );
  const name = call?.name ?? 'That';
  return name.startsWith('mcp__') ? (name.split('__').at(-1) ?? name) : name;
}
