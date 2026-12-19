import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { Tab } from '../state/tabs';
import { TabStrip } from './TabStrip';

function makeTab(id: string, title: string, dirty = false, path: string | null = null): Tab {
  return {
    id,
    title,
    dirty,
    path,
    encoding: 'utf-8',
    lineEnding: 'crlf',
    savedEncoding: 'utf-8',
    savedLineEnding: 'crlf',
    contentDirty: false,
    documentText: '',
    loadRevision: 0,
    baselineText: null,
    savedFingerprint: null,
    conflict: false,
    fileMissing: false,
    cursor: { anchor: 0, head: 0 },
    scroll: { top: 0, left: 0 },
    previewOpen: false,
  };
}

const BASE_TABS: Tab[] = [
  makeTab('tab-1', 'Sin título'),
  makeTab('tab-2', 'Sin título 2'),
  makeTab('tab-3', 'Sin título 3'),
];

function fireAuxClick(element: Element, button: number) {
  fireEvent(element, new MouseEvent('auxclick', { bubbles: true, cancelable: true, button }));
}

function renderStrip(overrides: Partial<ComponentProps<typeof TabStrip>> = {}) {
  const props: ComponentProps<typeof TabStrip> = {
    tabs: BASE_TABS,
    activeTabId: 'tab-1',
    onActivateTab: vi.fn(),
    onCloseTab: vi.fn(),
    onNewTab: vi.fn(),
    onMoveTab: vi.fn(),
    ...overrides,
  };

  render(<TabStrip {...props} />);
  return props;
}

describe('TabStrip', () => {
  it('exposes tab semantics and shows the modified indicator', () => {
    const tabs: Tab[] = [
      makeTab('tab-1', 'Sin título'),
      makeTab('tab-2', 'Notas.md', true, 'C:\\notas\\Notas.md'),
    ];
    renderStrip({ tabs, activeTabId: 'tab-1' });

    const firstTab = screen.getByRole('tab', { name: 'Sin título' });
    const secondTab = screen.getByRole('tab', { name: 'Notas.md' });

    expect(firstTab).toHaveAttribute('aria-selected', 'true');
    expect(firstTab).toHaveAttribute('aria-controls', 'editor-panel');
    expect(firstTab).toHaveAttribute('tabindex', '0');
    expect(secondTab).toHaveAttribute('aria-selected', 'false');
    expect(secondTab).not.toHaveAttribute('aria-controls');
    expect(secondTab).toHaveAttribute('tabindex', '-1');

    expect(screen.getByRole('button', { name: 'Cerrar Sin título' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Cerrar Notas.md (cambios sin guardar)' }),
    ).toBeInTheDocument();
    expect(screen.getAllByTestId('tab-dirty-dot')).toHaveLength(1);
    expect(
      secondTab.closest('.tab-item')?.querySelector('[data-testid="tab-dirty-dot"]'),
    ).not.toBeNull();
  });

  it('activates, closes and creates tabs with mouse and middle click', async () => {
    const user = userEvent.setup();
    const props = renderStrip();

    await user.click(screen.getByRole('tab', { name: 'Sin título 2' }));
    expect(props.onActivateTab).toHaveBeenCalledWith('tab-2');

    await user.click(screen.getByRole('button', { name: 'Cerrar Sin título' }));
    expect(props.onCloseTab).toHaveBeenLastCalledWith('tab-1');

    const thirdTabItem = screen
      .getByRole('tab', { name: 'Sin título 3' })
      .closest('.tab-item') as HTMLElement;
    fireAuxClick(thirdTabItem, 1);
    expect(props.onCloseTab).toHaveBeenLastCalledWith('tab-3');

    fireAuxClick(thirdTabItem, 2);
    expect(props.onCloseTab).toHaveBeenCalledTimes(2);

    await user.click(screen.getByRole('button', { name: 'Nueva pestaña' }));
    expect(props.onNewTab).toHaveBeenCalledTimes(1);
  });

  it('moves focus and activates tabs with arrow, Home and End keys', async () => {
    const user = userEvent.setup();
    const props = renderStrip();

    const firstTab = screen.getByRole('tab', { name: 'Sin título' });
    const secondTab = screen.getByRole('tab', { name: 'Sin título 2' });
    const thirdTab = screen.getByRole('tab', { name: 'Sin título 3' });

    firstTab.focus();
    await user.keyboard('{ArrowRight}');
    expect(props.onActivateTab).toHaveBeenLastCalledWith('tab-2');
    expect(secondTab).toHaveFocus();

    await user.keyboard('{End}');
    expect(props.onActivateTab).toHaveBeenLastCalledWith('tab-3');
    expect(thirdTab).toHaveFocus();

    await user.keyboard('{Home}');
    expect(props.onActivateTab).toHaveBeenLastCalledWith('tab-1');
    expect(firstTab).toHaveFocus();

    await user.keyboard('{ArrowLeft}');
    expect(props.onActivateTab).toHaveBeenLastCalledWith('tab-3');
    expect(thirdTab).toHaveFocus();
  });

  it('reorders tabs after a horizontal pointer drag past the threshold', () => {
    const props = renderStrip();
    const tabButtons = screen.getAllByRole('tab');
    const tabItems = tabButtons.map((tab) => tab.closest('.tab-item') as HTMLElement);

    tabItems.forEach((item, index) => {
      vi.spyOn(item, 'getBoundingClientRect').mockReturnValue({
        x: index * 177,
        y: 0,
        left: index * 177,
        top: 0,
        right: index * 177 + 176,
        bottom: 34,
        width: 176,
        height: 34,
        toJSON: () => ({}),
      });
    });

    const firstTab = tabButtons[0];

    // A tiny movement stays a click and must not reorder.
    fireEvent.pointerDown(firstTab, { button: 0, pointerId: 12, clientX: 20 });
    fireEvent.pointerMove(window, { pointerId: 12, clientX: 23 });
    fireEvent.pointerUp(window, { pointerId: 12, clientX: 23 });
    expect(props.onMoveTab).not.toHaveBeenCalled();

    // Dragging past the last tab's midpoint requests the end slot.
    fireEvent.pointerDown(firstTab, { button: 0, pointerId: 11, clientX: 20 });
    fireEvent.pointerMove(window, { pointerId: 11, clientX: 500 });
    expect(props.onMoveTab).not.toHaveBeenCalled();
    fireEvent.pointerUp(window, { pointerId: 11, clientX: 500 });
    expect(props.onMoveTab).toHaveBeenCalledWith('tab-1', 3);
  });
});
