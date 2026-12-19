import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { clampPreviewWidth, PREVIEW_WIDTH_MAX, PREVIEW_WIDTH_MIN } from '../session/types';

interface PreviewDividerProps {
  width: number;
  onChange: (width: number) => void;
}

const KEYBOARD_STEP = 0.05;

export function PreviewDivider({ width, onChange }: PreviewDividerProps) {
  const dividerRef = useRef<HTMLDivElement>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
      document.body.classList.remove('preview-resizing');
    };
  }, []);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const workspace = dividerRef.current?.parentElement;
    if (!workspace) return;
    const rect = workspace.getBoundingClientRect();
    if (rect.width <= 0) return;

    event.preventDefault();
    const startX = event.clientX;
    const startWidth = width;
    setDragging(true);
    document.body.classList.add('preview-resizing');

    const handlePointerMove = (moveEvent: PointerEvent) => {
      moveEvent.preventDefault();
      const delta = startX - moveEvent.clientX;
      onChange(clampPreviewWidth(startWidth + delta / rect.width));
    };
    const finish = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      cleanupRef.current = null;
      setDragging(false);
      document.body.classList.remove('preview-resizing');
    };

    cleanupRef.current?.();
    cleanupRef.current = finish;
    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      next = width - KEYBOARD_STEP;
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      next = width + KEYBOARD_STEP;
    } else if (event.key === 'Home') {
      next = PREVIEW_WIDTH_MIN;
    } else if (event.key === 'End') {
      next = PREVIEW_WIDTH_MAX;
    }
    if (next === null) return;
    event.preventDefault();
    onChange(clampPreviewWidth(next));
  };

  return (
    <div
      aria-label="Redimensionar vista previa"
      aria-orientation="vertical"
      aria-valuemax={Math.round(PREVIEW_WIDTH_MAX * 100)}
      aria-valuemin={Math.round(PREVIEW_WIDTH_MIN * 100)}
      aria-valuenow={Math.round(width * 100)}
      className={`preview-resizer${dragging ? ' preview-resizer-dragging' : ''}`}
      onKeyDown={handleKeyDown}
      onPointerDown={handlePointerDown}
      ref={dividerRef}
      role="separator"
      tabIndex={0}
      title="Arrastra para cambiar el ancho de la vista previa"
    />
  );
}
