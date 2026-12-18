import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { EditorStatus } from '../editor/status';
import {
  ENCODING_LABELS,
  LINE_ENDING_LABELS,
  LINE_ENDINGS,
  TEXT_ENCODINGS,
  type LineEnding,
  type TextEncoding,
} from '../files/encodings';
import { CheckIcon } from './icons';

interface StatusBarProps {
  status: EditorStatus;
  zoom: number;
  encoding: TextEncoding;
  lineEnding: LineEnding;
  onEncodingChange: (encoding: TextEncoding) => void;
  onLineEndingChange: (lineEnding: LineEnding) => void;
}

interface StatusOption<T extends string> {
  value: T;
  label: string;
  title?: string;
}

const ENCODING_OPTIONS: ReadonlyArray<StatusOption<TextEncoding>> = TEXT_ENCODINGS.map(
  (encoding) => ({
    value: encoding,
    label: ENCODING_LABELS[encoding],
    title: encoding === 'windows-1252' ? 'ANSI (Windows-1252)' : ENCODING_LABELS[encoding],
  }),
);

const LINE_ENDING_OPTIONS: ReadonlyArray<StatusOption<LineEnding>> = LINE_ENDINGS.map(
  (lineEnding) => ({
    value: lineEnding,
    label: LINE_ENDING_LABELS[lineEnding],
    title:
      lineEnding === 'crlf'
        ? 'Windows (CRLF)'
        : lineEnding === 'lf'
          ? 'Unix (LF)'
          : 'Mac clásico (CR)',
  }),
);

interface StatusMenuProps<T extends string> {
  label: string;
  value: T;
  options: ReadonlyArray<StatusOption<T>>;
  testId: string;
  onChange: (value: T) => void;
}

function StatusMenu<T extends string>({
  label,
  value,
  options,
  testId,
  onChange,
}: StatusMenuProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef(new Map<string, HTMLButtonElement>());
  const selected = options.find((option) => option.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;

    itemRefs.current.get(selected.value)?.focus();

    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleEscape, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleEscape, true);
    };
  }, [open, selected.value]);

  const handleButtonKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
    }
  };

  const handleMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Tab') {
      setOpen(false);
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;

    event.preventDefault();
    const items = options
      .map((option) => itemRefs.current.get(option.value))
      .filter((item): item is HTMLButtonElement => Boolean(item));
    if (items.length === 0) return;

    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
    let nextIndex = 0;
    if (event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % items.length;
    else if (event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + items.length) % items.length;
    else if (event.key === 'End') nextIndex = items.length - 1;
    items[nextIndex].focus();
  };

  const choose = (next: T) => {
    setOpen(false);
    buttonRef.current?.focus();
    if (next !== value) onChange(next);
  };

  return (
    <div className="statusbar-menu" ref={rootRef}>
      <button
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={label}
        className="statusbar-item statusbar-button"
        data-testid={testId}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={handleButtonKeyDown}
        ref={buttonRef}
        title={label}
        type="button"
      >
        {selected.label}
      </button>

      {open ? (
        <div
          aria-label={label}
          className="statusbar-popup"
          onKeyDown={handleMenuKeyDown}
          role="menu"
        >
          {options.map((option) => {
            const checked = option.value === value;
            return (
              <button
                aria-checked={checked}
                className="statusbar-option"
                key={option.value}
                onClick={() => choose(option.value)}
                ref={(element) => {
                  if (element) itemRefs.current.set(option.value, element);
                  else itemRefs.current.delete(option.value);
                }}
                role="menuitemradio"
                tabIndex={-1}
                title={option.title}
                type="button"
              >
                <span aria-hidden="true" className="statusbar-option-mark">
                  {checked ? <CheckIcon size={13} /> : null}
                </span>
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export function StatusBar({
  status,
  zoom,
  encoding,
  lineEnding,
  onEncodingChange,
  onLineEndingChange,
}: StatusBarProps) {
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
      <StatusMenu
        label="Codificación"
        onChange={onEncodingChange}
        options={ENCODING_OPTIONS}
        testId="status-encoding"
        value={encoding}
      />
      <StatusMenu
        label="Fin de línea"
        onChange={onLineEndingChange}
        options={LINE_ENDING_OPTIONS}
        testId="status-line-ending"
        value={lineEnding}
      />
    </footer>
  );
}
