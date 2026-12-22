import { existsSync } from 'node:fs';
import { userInfo } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tempDir } from '../../scripts/temp-run';
import { buildEngineEnvironment } from '../../src/engine/claude/environment';

const shells = resolve(import.meta.dirname, '../fixtures/shells');

const hostEnv = {
  HOME: '/Users/someone',
  USER: 'someone',
  LOGNAME: 'someone',
  SHELL: `${shells}/login-shell.sh`,
  TMPDIR: '/tmp/someone/',
  LANG: 'en_US.UTF-8',
  PATH: '/host/only/bin',
  CLAUDE_CODE_HOST_SESSION_ID: 'host-session',
  CLAUDECODE: '1',
  ANTHROPIC_BASE_URL: 'https://example.invalid',
  SECRET_FROM_HOST: 'not for the engine',
};

describe('buildEngineEnvironment', () => {
  it("takes the login shell's environment, not the host process's", async () => {
    const { env } = await buildEngineEnvironment(hostEnv);
    expect(env.PATH).toBe('/profile/bin:/usr/bin:/bin');
    expect(env.EDITOR).toBe('vim');
    expect(env.HOME).toBe('/Users/someone');
    expect(env.TMPDIR).toBe('/tmp/someone/');
    expect(env.SECRET_FROM_HOST).toBeUndefined();
  });

  it('keeps values that span lines intact', async () => {
    const { env } = await buildEngineEnvironment(hostEnv);
    expect(env.MULTILINE).toBe('line one\nline two');
  });

  it('drops every CLAUDE* and ANTHROPIC* variable, from the host and from the profile', async () => {
    const { env } = await buildEngineEnvironment(hostEnv);
    const leaked = Object.keys(env).filter((k) => /^(CLAUDE|ANTHROPIC)/.test(k));
    expect(leaked).toEqual([]);
  });

  it('fills in who the user is when the launching environment leaves it out', async () => {
    const { USER: _user, LOGNAME: _logname, ...withoutIdentity } = hostEnv;
    const { env } = await buildEngineEnvironment(withoutIdentity);
    expect(env.USER).toBe(userInfo().username);
    expect(env.LOGNAME).toBe(userInfo().username);
  });

  it('falls back to a minimal environment with the usual tool folders when the shell fails', async () => {
    const result = await buildEngineEnvironment({ ...hostEnv, SHELL: `${shells}/broken-shell.sh` });
    expect(result.warning).toMatch(/login shell/i);
    expect(result.env.HOME).toBe('/Users/someone');
    expect(result.env.PATH?.split(':')).toEqual(
      expect.arrayContaining([
        '/Users/someone/.local/bin',
        '/opt/homebrew/bin',
        '/usr/bin',
        '/bin',
      ]),
    );
    expect(result.env.CLAUDE_CODE_HOST_SESSION_ID).toBeUndefined();
  });

  it('gives up on a shell that hangs', async () => {
    const started = Date.now();
    const result = await buildEngineEnvironment(
      { ...hostEnv, SHELL: `${shells}/hanging-shell.sh` },
      { timeoutMs: 500 },
    );
    expect(Date.now() - started).toBeLessThan(5_000);
    expect(result.warning).toMatch(/timed out/i);
    expect(result.env.PATH).toContain('/usr/bin');
  });

  it('lets what a shell it gives up on was running clean up after itself', async () => {
    const home = tempDir('shell');
    const lock = join(home, 'tool.lock');
    const result = await buildEngineEnvironment(
      { ...hostEnv, HOME: home, SHELL: `${shells}/locking-shell.sh` },
      { timeoutMs: 500 },
    );
    expect(result.warning).toMatch(/timed out/i);
    expect(existsSync(join(home, 'started'))).toBe(true);
    await expect.poll(() => existsSync(lock), { timeout: 5_000 }).toBe(false);
  });
});
