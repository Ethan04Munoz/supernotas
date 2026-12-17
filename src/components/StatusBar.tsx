import type { EditorStatus } from '../editor/status';

interface StatusBarProps {
  status: EditorStatus;
  zoom: number;
  encoding: string;
  lineEnding: string;
}

export function StatusBar({ status, zoom, encoding, lineEnding }: StatusBarProps) {
  const selectionLabel =
    status.selectionLength > 0
      ? `${status.selectionLength} caracteres seleccionados`
      : `${status.totalLength} caracteres`;

  return (
    <footer aria-label="Barra de estado" className="statusbar">
      <span className="statusbar-item" data-testid="status-position">
        Ln {status.line}, Col {status.column}
      </span>
      <span className="statusbar-item" data-testid="status-characters">
        {selectionLabel}
      </span>
      <span className="statusbar-spacer" />
      <span className="statusbar-item" data-testid="status-zoom">
        {zoom} %
      </span>
      <span className="statusbar-item" title="Codificación (configurable en la Fase 3)">
        {encoding}
      </span>
      <span className="statusbar-item" title="Fin de línea (configurable en la Fase 3)">
        {lineEnding}
      </span>
    </footer>
  );
}
