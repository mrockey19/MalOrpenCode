// Draws the app icon for packaging: `electron scripts/make-icon.mjs <icon.svg> <icon.png>`.
// Chromium renders the brand SVG onto a 1,024 px canvas with the artwork at 824 px in the middle:
// the size macOS draws its own app icons at, which leaves room for the shadow the system adds.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { app, BrowserWindow } from 'electron';

const CANVAS = 1024;
const ARTWORK = 824;

const [svgArg, outArg] = process.argv.slice(2);
if (!svgArg || !outArg) {
  console.error('usage: electron scripts/make-icon.mjs <icon.svg> <icon.png>');
  process.exit(2);
}
const svgPath = resolve(svgArg);
const outPath = resolve(outArg);

const margin = (CANVAS - ARTWORK) / 2;
const page = `<!doctype html>
<html><head><meta charset="utf-8"><style>
html, body { margin: 0; width: ${CANVAS}px; height: ${CANVAS}px; overflow: hidden; background: transparent; }
svg { position: absolute; left: ${margin}px; top: ${margin}px; width: ${ARTWORK}px; height: ${ARTWORK}px; }
</style></head><body>${readFileSync(svgPath, 'utf8')}</body></html>`;

async function draw() {
  const win = new BrowserWindow({
    width: CANVAS,
    height: CANVAS,
    useContentSize: true,
    show: false,
    frame: false,
    transparent: true,
    webPreferences: { offscreen: true },
  });
  await win.loadURL(`data:text/html;base64,${Buffer.from(page).toString('base64')}`);
  let image = await win.webContents.capturePage();
  const { width, height } = image.getSize();
  if (width !== CANVAS || height !== CANVAS)
    image = image.resize({ width: CANVAS, height: CANVAS, quality: 'best' });
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, image.toPNG());
  win.destroy();
}

app.dock?.hide();
app
  .whenReady()
  .then(draw)
  .then(
    () => app.exit(0),
    (error) => {
      console.error(error);
      app.exit(1);
    },
  );
