import type { MenuItemConstructorOptions } from 'electron';

/**
 * The app's menu: Electron's own, which the Mac's editing and window shortcuts need, less its
 * Reload. The window keeps what isn't sent yet, the main page's message with it, and reloading
 * would lose that; only a window served by the dev server gets it.
 */
export function appMenu({ reload }: { reload: boolean }): MenuItemConstructorOptions[] {
  return [
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' } as const] : []),
    { role: 'fileMenu' },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        ...(reload ? ([{ role: 'reload' }, { role: 'forceReload' }] as const) : []),
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    { role: 'windowMenu' },
  ];
}
