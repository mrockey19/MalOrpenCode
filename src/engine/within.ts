import { existsSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

/**
 * Whether a path is a folder or inside it, however either is spelled: by name, with links
 * followed and case dropped, and by what is on disk, since one folder can have two paths (the Mac
 * shows its data volume under /System/Volumes/Data as well).
 */
export function isWithin(path: string, folder: string): boolean {
  const name = realPath(resolve(folder));
  const place = placeOnDisk(name);
  for (let at = realPath(resolve(path)); ; at = dirname(at)) {
    if (at.toLowerCase() === name.toLowerCase() || placeOnDisk(at) === place) return true;
    if (dirname(at) === at) return false;
  }
}

/** The nearest file or folder that exists, by its device and number, and the names after it. */
function placeOnDisk(path: string): string {
  if (!existsSync(path)) {
    return `${placeOnDisk(dirname(path))}/${basename(path).toLowerCase()}`;
  }
  const { dev, ino } = statSync(path, { bigint: true });
  return `${String(dev)}:${String(ino)}`;
}

/** The real path of a file or folder that may not exist yet. */
export function realPath(path: string): string {
  if (existsSync(path)) return realpathSync(path);
  const parent = dirname(path);
  return parent === path ? path : join(realPath(parent), basename(path));
}
