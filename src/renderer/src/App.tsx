import { useEffect } from 'react';
import { Conversation } from './components/Conversation';
import { FirstScreen } from './components/FirstScreen';
import { Tooltips } from './components/Floating';
import { MainPage } from './components/MainPage';
import { Notice } from './components/Notice';
import { Palette } from './components/Palette';
import { ProjectDialog } from './components/ProjectDialog';
import { LortFace } from './effects/Spills';
import { PrankLayer } from './pranks/PrankLayer';
import { RewindDialog } from './components/RewindDialog';
import { SettingsPage } from './components/SettingsPage';
import { SidePanes } from './components/SidePanes';
import { Sidebar } from './components/Sidebar';
import { SignInCard } from './components/SignInCard';
import { TitleStrip } from './components/TitleStrip';
import { modalOpen } from './floating/top-layer';
import { currentPlatform, keymapFor, matchesCombo } from './keymap';
import { panelOpen, sessionOnScreen, useApp } from './state';
import { retheme } from './terminal/terminals';
import { searchSessions, togglePanel } from './workspace/actions';
import styles from './components/app.module.css';
import panes from './components/panes.module.css';
import { APP_NAME } from '../../shared/brand';

export function App() {
  const lettingIn = useApp((s) => s.ready && !s.settings.warningAccepted);
  const theme = useApp((s) => s.settings.theme);
  const tagline = useApp((s) => s.copy.tagline);

  useEffect(() => {
    document.title = tagline === '' ? APP_NAME : `${APP_NAME} — ${tagline}`;
  }, [tagline]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    retheme();
  }, [theme]);

  return lettingIn ? <FirstScreen /> : <Bar />;
}

/** The app itself: the panels, what is open between them, and its shortcuts. */
function Bar() {
  const selected = useApp(sessionOnScreen);
  const main = useApp((s) => s.main);
  const signedOut = useApp((s) => s.signIn.state === 'signed-out');
  const paletteOpen = useApp((s) => s.paletteOpen);
  const leftOpen = useApp((s) => panelOpen(s, 'left'));
  const rightOpen = useApp((s) => panelOpen(s, 'right'));
  const keymapOverrides = useApp((s) => s.settings.keymap);
  const ready = useApp((s) => s.ready);

  useEffect(() => {
    const keymap = keymapFor(keymapOverrides);
    const platform = currentPlatform();
    // None of them acts behind a dialog that waits for an answer; the palette can close itself.
    const onKey = (event: KeyboardEvent) => {
      const state = useApp.getState();
      if (matchesCombo(event, keymap.palette, platform)) {
        event.preventDefault();
        if (state.paletteOpen || !modalOpen()) state.setPaletteOpen(!state.paletteOpen);
      } else if (matchesCombo(event, keymap.settings, platform)) {
        event.preventDefault();
        if (!modalOpen()) state.showMain('settings');
      } else if (matchesCombo(event, keymap['search-sessions'], platform)) {
        event.preventDefault();
        if (!modalOpen()) searchSessions();
      } else if (matchesCombo(event, keymap['new-session'], platform)) {
        event.preventDefault();
        if (event.repeat || modalOpen()) return;
        state.openMainPage();
      } else if (matchesCombo(event, keymap['left-panel'], platform)) {
        event.preventDefault();
        if (!event.repeat) togglePanel('left');
      } else if (matchesCombo(event, keymap['right-panel'], platform)) {
        event.preventDefault();
        if (!event.repeat) togglePanel('right');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [keymapOverrides]);

  return (
    <div className={styles.shell} data-ready={ready} data-left={leftOpen ? 'open' : 'folded'}>
      <TitleStrip />
      <Notice className={styles.notice} />
      <Sidebar />
      <main>
        {signedOut ? (
          <SignInCard />
        ) : main === 'settings' ? (
          <SettingsPage />
        ) : selected ? (
          <div className={panes.session}>
            <Conversation key={selected.id} session={selected} />
            {rightOpen && <SidePanes session={selected} />}
          </div>
        ) : (
          <MainPage />
        )}
      </main>
      {paletteOpen && <Palette />}
      <LortFace />
      <PrankLayer />
      <Tooltips />
      <RewindDialog />
      <ProjectDialog />
    </div>
  );
}
