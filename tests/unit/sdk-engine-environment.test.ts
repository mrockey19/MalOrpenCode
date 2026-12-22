import { describe, expect, it } from 'vitest';
import { SdkEngine } from '../../src/engine/claude/sdk-engine';

describe('the real engine', () => {
  it('runs Claude Code without any CLAUDE* or ANTHROPIC* variable from the process that started it', async () => {
    const engine = await SdkEngine.create({
      hostEnv: {
        ...process.env,
        CLAUDE_CODE_ENTRYPOINT: 'claude-desktop',
        CLAUDE_CODE_HOST_SESSION_ID: 'another-session',
        ANTHROPIC_API_KEY: 'sk-host',
      },
    });
    const leaked = Object.keys(engine.environment).filter((k) => /^(CLAUDE|ANTHROPIC)/.test(k));
    expect(leaked).toEqual([]);
    expect(engine.environment.HOME).toBe(process.env.HOME);
  });
});
