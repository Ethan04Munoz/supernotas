import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PreviewDivider } from './PreviewDivider';

function setup(width = 0.5, workspaceWidth = 1000) {
  const onChange = vi.fn();
  const { container } = render(
    <div className="workspace-with-preview">
      <PreviewDivider onChange={onChange} width={width} />
    </div>,
  );
  const workspace = container.firstElementChild as HTMLElement;
  workspace.getBoundingClientRect = () =>
    ({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: workspaceWidth,
      bottom: 800,
      width: workspaceWidth,
      height: 800,
      toJSON: () => ({}),
    }) as DOMRect;
  const divider = screen.getByRole('separator', { name: 'Redimensionar vista previa' });
  return { divider, onChange, workspace };
}

function pointerEvent(type: string, init: { clientX?: number; button?: number } = {}): MouseEvent {
  return new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: init.button ?? 0,
    clientX: init.clientX ?? 0,
  });
}

describe('PreviewDivider', () => {
  afterEach(() => {
    cleanup();
  });

  it('exposes slider semantics and changes width with the keyboard', () => {
    const { divider, onChange } = setup(0.5);
    expect(divider).toHaveAttribute('aria-valuemin', '25');
    expect(divider).toHaveAttribute('aria-valuemax', '75');
    expect(divider).toHaveAttribute('aria-valuenow', '50');
    expect(divider).toHaveAttribute('aria-orientation', 'vertical');

    fireEvent.keyDown(divider, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith(0.55);
    fireEvent.keyDown(divider, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith(0.45);
    fireEvent.keyDown(divider, { key: 'ArrowUp' });
    expect(onChange).toHaveBeenLastCalledWith(0.55);
    fireEvent.keyDown(divider, { key: 'ArrowDown' });
    expect(onChange).toHaveBeenLastCalledWith(0.45);
    fireEvent.keyDown(divider, { key: 'Home' });
    expect(onChange).toHaveBeenLastCalledWith(0.25);
    fireEvent.keyDown(divider, { key: 'End' });
    expect(onChange).toHaveBeenLastCalledWith(0.75);
    fireEvent.keyDown(divider, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledTimes(6);
  });

  it('clamps keyboard changes to the 25-75 percent range', () => {
    const low = setup(0.25);
    fireEvent.keyDown(low.divider, { key: 'ArrowLeft' });
    expect(low.onChange).toHaveBeenLastCalledWith(0.25);
    low.onChange.mockClear();
    fireEvent.keyDown(low.divider, { key: 'ArrowRight' });
    expect(low.onChange).toHaveBeenLastCalledWith(0.3);

    cleanup();
    const high = setup(0.75);
    fireEvent.keyDown(high.divider, { key: 'ArrowRight' });
    expect(high.onChange).toHaveBeenLastCalledWith(0.75);
    high.onChange.mockClear();
    fireEvent.keyDown(high.divider, { key: 'ArrowLeft' });
    expect(high.onChange).toHaveBeenLastCalledWith(0.7);
  });

  it('drags with pointer events and clamps the resulting width', () => {
    const { divider, onChange } = setup(0.5);
    expect(fireEvent(divider, pointerEvent('pointerdown', { clientX: 500, button: 0 }))).toBe(
      false,
    );
    expect(document.body.classList.contains('preview-resizing')).toBe(true);

    fireEvent(window, pointerEvent('pointermove', { clientX: 450 }));
    expect(onChange).toHaveBeenLastCalledWith(0.55);

    fireEvent(window, pointerEvent('pointermove', { clientX: 100 }));
    expect(onChange).toHaveBeenLastCalledWith(0.75);

    fireEvent(window, pointerEvent('pointermove', { clientX: 900 }));
    expect(onChange).toHaveBeenLastCalledWith(0.25);

    fireEvent(window, pointerEvent('pointerup', { clientX: 900 }));
    expect(document.body.classList.contains('preview-resizing')).toBe(false);
    onChange.mockClear();
    fireEvent(window, pointerEvent('pointermove', { clientX: 450 }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('ignores non-primary pointer buttons', () => {
    const { divider, onChange } = setup(0.5);
    fireEvent(divider, pointerEvent('pointerdown', { clientX: 500, button: 2 }));
    expect(document.body.classList.contains('preview-resizing')).toBe(false);
    fireEvent(window, pointerEvent('pointermove', { clientX: 450 }));
    expect(onChange).not.toHaveBeenCalled();
  });
});
