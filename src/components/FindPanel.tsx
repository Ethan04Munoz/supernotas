import type { KeyboardEvent, RefObject } from 'react';
import { ChevronDownIcon, ChevronUpIcon, CloseIcon } from './icons';

export type FindPanelMode = 'find' | 'replace';

export interface FindPanelProps {
  mode: FindPanelMode;
  query: string;
  replacement: string;
  caseSensitive: boolean;
  wholeWord: boolean;
  wrap: boolean;
  count: number;
  activeIndex: number;
  message: string | null;
  inputRef: RefObject<HTMLInputElement | null>;
  onQueryChange: (value: string) => void;
  onReplacementChange: (value: string) => void;
  onCaseSensitiveChange: (value: boolean) => void;
  onWholeWordChange: (value: boolean) => void;
  onWrapChange: (value: boolean) => void;
  onFindNext: () => void;
  onFindPrevious: () => void;
  onReplace: () => void;
  onReplaceAll: () => void;
  onClose: () => void;
}

function countLabel(
  query: string,
  count: number,
  activeIndex: number,
  message: string | null,
): string {
  if (message) return message;
  if (query.length === 0) return '';
  if (count === 0) return 'Sin resultados';
  return `${activeIndex + 1} de ${count}`;
}

export function FindPanel({
  mode,
  query,
  replacement,
  caseSensitive,
  wholeWord,
  wrap,
  count,
  activeIndex,
  message,
  inputRef,
  onQueryChange,
  onReplacementChange,
  onCaseSensitiveChange,
  onWholeWordChange,
  onWrapChange,
  onFindNext,
  onFindPrevious,
  onReplace,
  onReplaceAll,
  onClose,
}: FindPanelProps) {
  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      if (event.shiftKey) onFindPrevious();
      else onFindNext();
    }
  };

  const handleReplaceKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      onReplace();
    }
  };

  return (
    <div aria-label="Buscar y reemplazar" className="find-panel" role="search">
      <div className="find-row">
        <input
          aria-label="Buscar"
          autoComplete="off"
          className="find-input"
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={handleSearchKeyDown}
          placeholder="Buscar"
          ref={inputRef}
          spellCheck={false}
          type="text"
          value={query}
        />
        <span aria-live="polite" className="find-count" data-testid="search-count">
          {countLabel(query, count, activeIndex, message)}
        </span>
        <button
          aria-label="Buscar anterior"
          className="find-icon-button"
          onClick={onFindPrevious}
          title="Buscar anterior (Shift+F3)"
          type="button"
        >
          <ChevronUpIcon size={14} />
        </button>
        <button
          aria-label="Buscar siguiente"
          className="find-icon-button"
          onClick={onFindNext}
          title="Buscar siguiente (F3)"
          type="button"
        >
          <ChevronDownIcon size={14} />
        </button>
        <button
          aria-label="Cerrar búsqueda"
          className="find-icon-button"
          onClick={onClose}
          title="Cerrar (Esc)"
          type="button"
        >
          <CloseIcon size={12} />
        </button>
      </div>

      {mode === 'replace' ? (
        <div className="find-row">
          <input
            aria-label="Reemplazar con"
            autoComplete="off"
            className="find-input"
            onChange={(event) => onReplacementChange(event.target.value)}
            onKeyDown={handleReplaceKeyDown}
            placeholder="Reemplazar con"
            spellCheck={false}
            type="text"
            value={replacement}
          />
          <button className="find-text-button" onClick={onReplace} type="button">
            Reemplazar
          </button>
          <button className="find-text-button" onClick={onReplaceAll} type="button">
            Reemplazar todo
          </button>
        </div>
      ) : null}

      <div className="find-options">
        <label className="find-option">
          <input
            checked={caseSensitive}
            onChange={(event) => onCaseSensitiveChange(event.target.checked)}
            type="checkbox"
          />
          Mayúsculas y minúsculas
        </label>
        <label className="find-option">
          <input
            checked={wholeWord}
            onChange={(event) => onWholeWordChange(event.target.checked)}
            type="checkbox"
          />
          Palabra completa
        </label>
        <label className="find-option">
          <input
            checked={wrap}
            onChange={(event) => onWrapChange(event.target.checked)}
            type="checkbox"
          />
          Envolver
        </label>
      </div>
    </div>
  );
}
