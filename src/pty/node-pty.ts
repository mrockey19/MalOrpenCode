import { spawn } from 'node-pty';
import type { SpawnPty } from './terminals';

/** Starts a shell on a real pseudo-terminal. */
export const spawnNodePty: SpawnPty = (shell, args, options) =>
  spawn(shell, args, { ...options, encoding: 'utf8' });
