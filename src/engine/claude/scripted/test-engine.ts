import { recordedCatalog, scenarios } from '../../../../tests/fixtures/scenarios';
import { catalogFrom } from '../sdk-events';
import { ScriptedEngine } from './scripted-engine';
import type { BrowserLink } from '../../mcp/browser-tools';
import type { AuthStatus } from '../engine';

/** The engine test builds run instead of Claude Code, configured from the environment. */
export function createScriptedEngine(storeDir: string, browser: BrowserLink): ScriptedEngine {
  return new ScriptedEngine({
    browser,
    scenarios: Object.values(scenarios),
    storeDir,
    stepDelayMs: Number(process.env.MALORPENCODE_SCRIPTED_DELAY_MS ?? 20),
    auth: signInFrom(process.env),
    catalog: catalogFrom(recordedCatalog.models, recordedCatalog.commands),
  });
}

/** How Claude Code says it is signed in: on the Max plan, unless the environment says otherwise. */
function signInFrom(env: Record<string, string | undefined>): AuthStatus {
  if (env.MALORPENCODE_SCRIPTED_SIGN_IN_ERROR !== undefined)
    return { loggedIn: false, error: env.MALORPENCODE_SCRIPTED_SIGN_IN_ERROR };
  if (env.MALORPENCODE_SCRIPTED_SIGNED_OUT === '1') return { loggedIn: false };
  return { loggedIn: true, authMethod: 'claude.ai', subscriptionType: 'max' };
}
