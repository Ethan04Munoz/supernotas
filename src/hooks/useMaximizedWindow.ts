import { useEffect, useState } from 'react';
import { isTauriRuntime, isWindowMaximized, onWindowResized, type Unlisten } from '../lib/platform';

export function useMaximizedWindow(): boolean {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (!isTauriRuntime()) return;

    let disposed = false;
    let unlisten: Unlisten | undefined;

    const sync = async () => {
      try {
        const value = await isWindowMaximized();
        if (!disposed) setMaximized(value);
      } catch {
        // The window can briefly reject calls while closing; keep the last known state.
      }
    };

    void sync();
    void onWindowResized(() => {
      void sync();
    })
      .then((stopListening) => {
        if (disposed) stopListening();
        else unlisten = stopListening;
      })
      .catch(() => undefined);

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  return maximized;
}
