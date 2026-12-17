import type { MouseEvent as ReactMouseEvent } from 'react';
import { startWindowResize, type ResizeDirection } from '../lib/platform';

const HANDLES = [
  { direction: 'North', className: 'resize-n' },
  { direction: 'South', className: 'resize-s' },
  { direction: 'West', className: 'resize-w' },
  { direction: 'East', className: 'resize-e' },
  { direction: 'NorthWest', className: 'resize-nw' },
  { direction: 'NorthEast', className: 'resize-ne' },
  { direction: 'SouthWest', className: 'resize-sw' },
  { direction: 'SouthEast', className: 'resize-se' },
] as const satisfies ReadonlyArray<{ direction: ResizeDirection; className: string }>;

export function ResizeHandles() {
  const handleMouseDown = (event: ReactMouseEvent<HTMLDivElement>, direction: ResizeDirection) => {
    if (event.button !== 0) return;
    event.preventDefault();
    void startWindowResize(direction).catch(() => undefined);
  };

  return (
    <>
      {HANDLES.map((handle) => (
        <div
          aria-hidden="true"
          className={`resize-handle ${handle.className}`}
          key={handle.direction}
          onMouseDown={(event) => handleMouseDown(event, handle.direction)}
        />
      ))}
    </>
  );
}
