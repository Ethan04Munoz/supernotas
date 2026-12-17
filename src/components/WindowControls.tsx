import { CloseIcon, MaximizeIcon, MinimizeIcon, RestoreIcon } from './icons';

interface WindowControlsProps {
  maximized: boolean;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onCloseWindow: () => void;
}

export function WindowControls({
  maximized,
  onMinimize,
  onToggleMaximize,
  onCloseWindow,
}: WindowControlsProps) {
  const maximizeLabel = maximized ? 'Restaurar' : 'Maximizar';

  return (
    <div className="window-controls">
      <button
        aria-label="Minimizar"
        className="caption-button"
        onClick={onMinimize}
        title="Minimizar"
        type="button"
      >
        <MinimizeIcon />
      </button>
      <button
        aria-label={maximizeLabel}
        className="caption-button"
        onClick={onToggleMaximize}
        title={maximizeLabel}
        type="button"
      >
        {maximized ? <RestoreIcon /> : <MaximizeIcon />}
      </button>
      <button
        aria-label="Cerrar"
        className="caption-button caption-close"
        onClick={onCloseWindow}
        title="Cerrar"
        type="button"
      >
        <CloseIcon />
      </button>
    </div>
  );
}
