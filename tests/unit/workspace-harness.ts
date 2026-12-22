import { join } from 'node:path';
import { tempDir } from '../../scripts/temp-run';
import { ScriptedEngine } from '../../src/engine/claude/scripted/scripted-engine';
import { Store } from '../../src/engine/store/store';
import { Workspace, type WorkspaceOptions } from '../../src/engine/workspace/workspace';
import { memorySettings } from '../../src/engine/workspace/settings-file';
import { catalogFrom } from '../../src/engine/claude/sdk-events';
import type { AuthStatus, Engine } from '../../src/engine/claude/engine';
import type { Settings } from '../../src/shared/settings';
import type { EngineMessage, SessionView } from '../../src/shared/ports/protocol';
import type { TranscriptEvent } from '../../src/shared/transcript';
import { recordedCatalog, scenarios } from '../fixtures/scenarios';

/** A workspace on the scripted engine, with a store of its own and a window listening. */
export function setup(
  dirs = { store: tmp(), claude: tmp() },
  auth?: AuthStatus,
  wrap: (engine: Engine) => Engine = (e) => e,
  options: WorkspaceOptions = {},
) {
  const engine = wrap(
    new ScriptedEngine({
      scenarios: Object.values(scenarios),
      storeDir: dirs.claude,
      ...(auth && { auth }),
      catalog: catalogFrom(recordedCatalog.models, recordedCatalog.commands),
    }),
  );
  const workspace = new Workspace(engine, Store.open(join(dirs.store, 'openlort.db')), {
    settings: settingsWith(),
    ...options,
  });
  const client = new Client();
  workspace.connect((message) => client.receive(message));
  return { workspace, client, dirs, engine };
}

/** Settings of someone who has let him in: the first screen's warning is accepted. */
export function settingsWith(changes: Partial<Settings> = {}) {
  return memorySettings({ warningAccepted: true, ...changes });
}

export function tmp() {
  return tempDir('ws');
}

/** Every read of an engine, passed straight through, for wrappers that change only `open`. */
export function reads(engine: Engine): Omit<Engine, 'open'> {
  return {
    listSessions: (dir) => engine.listSessions(dir),
    transcript: (sid, dir) => engine.transcript(sid, dir),
    fork: (sid, dir, turn) => engine.fork(sid, dir, turn),
    catalog: (dir) => engine.catalog(dir),
    authStatus: () => engine.authStatus(),
  };
}

/** Stands in for the renderer: keeps what the engine has told it. */
export class Client {
  messages: EngineMessage[] = [];
  views = new Map<string, SessionView>();
  private waiters: (() => void)[] = [];

  receive(message: EngineMessage) {
    this.messages.push(message);
    if (message.type === 'snapshot') for (const v of message.views) this.views.set(v.sessionId, v);
    if (message.type === 'session-view') this.views.set(message.view.sessionId, message.view);
    if (message.type === 'session-events') {
      const view = this.views.get(message.sessionId);
      if (view) view.events.push(...message.events);
    }
    if (message.type === 'session-queue') {
      const view = this.views.get(message.sessionId);
      if (view) {
        Object.assign(view, {
          queued: message.queued,
          working: message.working,
          onHisOwn: message.onHisOwn,
          workingSince: message.workingSince,
          waitingForSlot: message.waitingForSlot,
        });
      }
    }
    for (const w of this.waiters.splice(0)) w();
  }

  latest<T extends EngineMessage['type']>(type: T) {
    return this.messages.findLast((m): m is Extract<EngineMessage, { type: T }> => m.type === type);
  }

  events(sessionId: string): TranscriptEvent[] {
    return this.views.get(sessionId)?.events ?? [];
  }

  async until(predicate: () => boolean, what: string) {
    const deadline = Date.now() + 5_000;
    while (!predicate()) {
      if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}`);
      await new Promise<void>((resolve) => {
        this.waiters.push(resolve);
        setTimeout(resolve, 50);
      });
    }
  }
}

export async function runTurn(workspace: Workspace, client: Client, id: string, text: string) {
  const before = finishedTurns(client.events(id));
  await workspace.handle({ type: 'send', sessionId: id, text });
  await client.until(() => finishedTurns(client.events(id)) > before, `the turn "${text}"`);
}

export const finishedTurns = (events: TranscriptEvent[]) =>
  events.filter((e) => e.kind === 'turn-finished').length;
