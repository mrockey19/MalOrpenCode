import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { connectBrowser } from './browser/browser-link';
import { connectEngine } from './engine-link';
import { setNotifier, useApp } from './state';
import { connectTerminals } from './terminal/terminals';
import { watchTyping } from './pranks/world';
import '@fontsource/rye/latin-400.css';
import '@fontsource/oswald/latin-600.css';
import '@fontsource/oswald/latin-700.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/courier-prime/latin-400.css';
import './theme/tokens.css';

connectEngine(
  (message) => useApp.getState().apply(message),
  (waiting) => useApp.getState().connectedToEngine(waiting),
);
connectTerminals();
watchTyping();
connectBrowser();
setNotifier({
  notify: (note) => window.malorpencode.notify(note),
  focused: () => document.hasFocus(),
});
window.malorpencode.onNotificationClick((sessionId) => useApp.getState().selectSession(sessionId));

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
