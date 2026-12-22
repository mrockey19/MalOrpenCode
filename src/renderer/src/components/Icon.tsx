const WINDOW =
  'M3.8 2.8H12.2a2 2 0 0 1 2 2V11.2a2 2 0 0 1-2 2H3.8a2 2 0 0 1-2-2V4.8a2 2 0 0 1 2-2Z';

/** The app's small line icons, drawn on a 16 px grid in the text's colour. */
const PATHS = {
  plus: ['M8 3.2V12.8M3.2 8H12.8'],
  check: ['M3 8.6 6.6 12 13 4.6'],
  'left-panel': [WINDOW, 'M6 2.8V13.2'],
  'right-panel': [WINDOW, 'M10 2.8V13.2'],
  settings: [
    'M8 5.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4Z',
    'M8 1.8V3.6M8 12.4V14.2M1.8 8H3.6M12.4 8H14.2M3.6 3.6 4.9 4.9M11.1 11.1 12.4 12.4M12.4 3.6 11.1 4.9M4.9 11.1 3.6 12.4',
  ],
  changes: ['M8 3V9M5 6H11M5 12.5H11'],
  files: ['M2 4.2Q2 3 3.2 3H6L7.6 4.8H12.8Q14 4.8 14 6V11.8Q14 13 12.8 13H3.2Q2 13 2 11.8Z'],
  terminal: ['M3 4.5 6.5 8 3 11.5M8 12H13'],
  browser: [
    'M3.6 5H12.4a1.6 1.6 0 0 1 1.6 1.6V11.8a1.6 1.6 0 0 1-1.6 1.6H3.6a1.6 1.6 0 0 1-1.6-1.6V6.6A1.6 1.6 0 0 1 3.6 5Z',
    'M5.4 2 8 5 10.6 2',
  ],
};
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name].map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  );
}
