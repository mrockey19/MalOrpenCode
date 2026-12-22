import { describe, expect, it } from 'vitest';
import { outsideArchive } from '../../src/engine/claude/claude-binary';
import { sessionOptions, catalogProbeOptions } from '../../src/engine/claude/session-options';

const PACKED =
  '/Applications/MalOrpenCode.app/Contents/Resources/app.asar/node_modules/@anthropic-ai/claude-agent-sdk-darwin-arm64/claude';

describe('the Claude Code binary a session runs', () => {
  it("comes from beside the packaged app's archive, where files that run as programs are kept", () => {
    expect(outsideArchive(PACKED)).toBe(
      '/Applications/MalOrpenCode.app/Contents/Resources/app.asar.unpacked/node_modules/@anthropic-ai/claude-agent-sdk-darwin-arm64/claude',
    );
  });

  it('is left where it is outside a packaged app', () => {
    const dev = '/Users/someone/MalOrpenCode/node_modules/.pnpm/x/node_modules/claude';
    expect(outsideArchive(dev)).toBe(dev);
  });

  it('is named to Claude Code in every session and in the catalog probe', () => {
    const context = {
      env: { PATH: '/usr/bin' },
      canUseTool: () => Promise.resolve(null),
      claudePath: '/somewhere/claude',
    };
    const spec = {
      sessionId: '1b4e28ba-2fa1-11d2-883f-0016d3cca427',
      cwd: '/tmp/bar',
      resume: false,
      permissionMode: 'default' as const,
    };
    expect(sessionOptions(spec, context).pathToClaudeCodeExecutable).toBe('/somewhere/claude');
    expect(catalogProbeOptions('/tmp/bar', context).pathToClaudeCodeExecutable).toBe(
      '/somewhere/claude',
    );
  });
});
