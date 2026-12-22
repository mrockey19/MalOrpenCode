/** True in builds made with `electron-vite build --mode test`; compiled out of release builds. */
declare const __TEST_BUILD__: boolean;

/** This build's version, and that of the Claude Code it comes with. */
declare const __VERSIONS__: { app: string; claudeCode: string };

/** A text file bundled as a string (Vite's `?raw` import). */
declare module '*?raw' {
  const text: string;
  export default text;
}
