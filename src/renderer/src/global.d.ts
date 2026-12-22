interface Window {
  /** What the preload script exposes to the page. */
  malorpencode: {
    pickFolder(): Promise<string | null>;
    /** Asks where to save an export and writes it there; null when the user cancels. */
    saveFile(request: {
      suggestedName: string;
      content: string;
      format: 'markdown' | 'html';
    }): Promise<string | null>;
    notify(note: { title: string; body: string; sessionId: string }): void;
    onNotificationClick(listener: (sessionId: string) => void): void;
  };
}
