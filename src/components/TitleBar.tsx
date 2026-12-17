import type { Tab } from '../state/tabs';
import { SuperNotasIcon } from './icons';
import { TabStrip } from './TabStrip';
import { WindowControls } from './WindowControls';

interface TitleBarProps {
  tabs: Tab[];
  activeTabId: string;
  maximized: boolean;
  onActivateTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onNewTab: () => void;
  onMoveTab: (tabId: string, insertionIndex: number) => void;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onCloseWindow: () => void;
}

export function TitleBar({
  tabs,
  activeTabId,
  maximized,
  onActivateTab,
  onCloseTab,
  onNewTab,
  onMoveTab,
  onMinimize,
  onToggleMaximize,
  onCloseWindow,
}: TitleBarProps) {
  return (
    <header className="titlebar">
      <div className="titlebar-brand" data-tauri-drag-region title="SuperNotas">
        <SuperNotasIcon size={20} />
      </div>

      <TabStrip
        activeTabId={activeTabId}
        onActivateTab={onActivateTab}
        onCloseTab={onCloseTab}
        onMoveTab={onMoveTab}
        onNewTab={onNewTab}
        tabs={tabs}
      />

      <WindowControls
        maximized={maximized}
        onCloseWindow={onCloseWindow}
        onMinimize={onMinimize}
        onToggleMaximize={onToggleMaximize}
      />
    </header>
  );
}
