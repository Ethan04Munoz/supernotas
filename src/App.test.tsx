import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import App from './App';

function pressShortcut(init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    ...init,
  });

  act(() => {
    window.dispatchEvent(event);
  });

  return event;
}

function fireAuxClick(element: Element, button: number) {
  fireEvent(element, new MouseEvent('auxclick', { bubbles: true, cancelable: true, button }));
}

function getActiveTab(): HTMLElement {
  const active = screen
    .getAllByRole('tab')
    .find((tab) => tab.getAttribute('aria-selected') === 'true');

  if (!active) throw new Error('No hay una pestaña activa');
  return active;
}

function installMatchMedia(initialDark: boolean) {
  let dark = initialDark;
  const listeners = new Set<(event: MediaQueryListEvent) => void>();

  const mediaQueryList = {
    get matches() {
      return dark;
    },
    media: '(prefers-color-scheme: dark)',
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
      if (typeof listener === 'function') {
        listeners.add(listener as (event: MediaQueryListEvent) => void);
      }
    },
    removeEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
      if (typeof listener === 'function') {
        listeners.delete(listener as (event: MediaQueryListEvent) => void);
      }
    },
    dispatchEvent: () => true,
  } as unknown as MediaQueryList;

  vi.spyOn(window, 'matchMedia').mockReturnValue(mediaQueryList);

  return {
    setDark(next: boolean) {
      dark = next;
      const event = { matches: next, media: mediaQueryList.media } as MediaQueryListEvent;
      for (const listener of [...listeners]) {
        listener(event);
      }
    },
  };
}

describe('App shell', () => {
  it('renders the shell with title bar, menus, tabs, editor and status bar', async () => {
    render(<App />);

    const initialTab = screen.getByRole('tab', { name: 'Sin título' });
    expect(initialTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByRole('tab')).toHaveLength(1);
    expect(screen.getByRole('tabpanel', { name: 'Sin título' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Editor de texto' })).toBeInTheDocument();
    expect(screen.getByTestId('status-position')).toHaveTextContent('Ln 1, Col 1');
    expect(screen.getByTestId('status-characters')).toHaveTextContent('0 caracteres');
    expect(screen.getByTestId('status-zoom')).toHaveTextContent('100 %');
    expect(screen.getByText('UTF-8')).toBeInTheDocument();
    expect(screen.getByText('CRLF')).toBeInTheDocument();

    const menubar = screen.getByRole('menubar', { name: 'Menú principal' });
    expect(menubar).toBeInTheDocument();
    for (const name of ['Archivo', 'Editar', 'Ver']) {
      expect(screen.getByRole('menuitem', { name })).toBeInTheDocument();
    }

    expect(screen.getByRole('button', { name: 'Ajustes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nueva pestaña' })).toBeInTheDocument();
    for (const name of ['Minimizar', 'Maximizar', 'Cerrar']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    expect(document.querySelectorAll('.resize-handle')).toHaveLength(8);

    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('light');
    });
  });

  it('creates, cycles and closes tabs through buttons and app shortcuts', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Nueva pestaña' }));
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(getActiveTab()).toHaveTextContent('Sin título 2');

    const newTabEvent = pressShortcut({ key: 'n', ctrlKey: true });
    expect(newTabEvent.defaultPrevented).toBe(true);
    pressShortcut({ key: 't', ctrlKey: true });

    expect(screen.getAllByRole('tab')).toHaveLength(4);
    expect(getActiveTab()).toHaveTextContent('Sin título 4');
    expect(screen.getByRole('tabpanel', { name: 'Sin título 4' })).toBeInTheDocument();

    pressShortcut({ key: 'Tab', ctrlKey: true, shiftKey: true });
    expect(getActiveTab()).toHaveTextContent('Sin título 3');

    pressShortcut({ key: 'Tab', ctrlKey: true });
    expect(getActiveTab()).toHaveTextContent('Sin título 4');

    pressShortcut({ key: 'PageUp', ctrlKey: true });
    expect(getActiveTab()).toHaveTextContent('Sin título 3');

    pressShortcut({ key: 'PageDown', ctrlKey: true });
    expect(getActiveTab()).toHaveTextContent('Sin título 4');

    pressShortcut({ key: '1', ctrlKey: true });
    expect(getActiveTab()).toHaveTextContent(/^Sin título$/);

    pressShortcut({ key: '9', ctrlKey: true });
    expect(getActiveTab()).toHaveTextContent('Sin título 4');

    const closeEvent = pressShortcut({ key: 'w', ctrlKey: true });
    expect(closeEvent.defaultPrevented).toBe(true);
    expect(screen.getAllByRole('tab')).toHaveLength(3);
    expect(getActiveTab()).toHaveTextContent('Sin título 3');
    expect(screen.getByRole('tabpanel', { name: 'Sin título 3' })).toBeInTheDocument();
  });

  it('closes tabs with the close button and middle click', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Nueva pestaña' }));
    await user.click(screen.getByRole('button', { name: 'Nueva pestaña' }));
    expect(screen.getAllByRole('tab')).toHaveLength(3);
    expect(getActiveTab()).toHaveTextContent('Sin título 3');

    const thirdTabItem = screen
      .getByRole('tab', { name: 'Sin título 3' })
      .closest('.tab-item') as HTMLElement;
    fireAuxClick(thirdTabItem, 1);

    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(getActiveTab()).toHaveTextContent('Sin título 2');

    await user.click(screen.getByRole('button', { name: 'Cerrar Sin título' }));
    expect(screen.getAllByRole('tab')).toHaveLength(1);
    expect(getActiveTab()).toHaveTextContent('Sin título 2');
  });

  it('opens File menu items, runs commands and closes on outside interaction', async () => {
    const user = userEvent.setup();
    render(<App />);

    const archivo = screen.getByRole('menuitem', { name: 'Archivo' });
    await user.click(archivo);

    expect(screen.getByRole('menu', { name: 'Archivo' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Nueva pestaña' })).toHaveFocus();
    expect(screen.getByRole('menuitem', { name: 'Nueva pestaña' })).toBeEnabled();
    expect(screen.getByRole('menuitem', { name: 'Abrir…' })).toBeEnabled();
    expect(screen.getByRole('menuitem', { name: 'Guardar' })).toBeEnabled();
    expect(screen.getByRole('menuitem', { name: 'Guardar como…' })).toBeEnabled();
    expect(screen.getByRole('menuitem', { name: 'Imprimir…' })).toBeEnabled();
    expect(screen.getByRole('menuitem', { name: 'Salir' })).toBeEnabled();

    await user.click(screen.getByRole('menuitem', { name: 'Nueva pestaña' }));
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(getActiveTab()).toHaveTextContent('Sin título 2');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(archivo).toHaveFocus();

    await user.click(archivo);
    expect(screen.getByRole('menu', { name: 'Archivo' })).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Sin título' }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(getActiveTab()).toHaveTextContent(/^Sin título$/);
  });

  it('navigates menus fully with the keyboard and switches themes from View', async () => {
    const user = userEvent.setup();
    render(<App />);

    const archivo = screen.getByRole('menuitem', { name: 'Archivo' });
    archivo.focus();
    await user.keyboard('{ArrowDown}');

    expect(screen.getByRole('menu', { name: 'Archivo' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Nueva pestaña' })).toHaveFocus();

    await user.keyboard('{End}');
    expect(screen.getByRole('menuitem', { name: 'Salir' })).toHaveFocus();

    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Nueva pestaña' })).toHaveFocus();

    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('menu', { name: 'Editar' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Deshacer' })).toHaveFocus();

    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('menu', { name: 'Ver' })).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: 'Tema del sistema' })).toHaveFocus();

    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(screen.getByRole('menuitemradio', { name: 'Tema oscuro' })).toHaveFocus();

    await user.keyboard('{Enter}');
    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('dark');
    });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    const ver = screen.getByRole('menuitem', { name: 'Ver' });
    expect(ver).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(screen.getByRole('menuitemradio', { name: 'Tema oscuro' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('menuitemradio', { name: 'Tema del sistema' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(screen.getByRole('menuitemradio', { name: 'Ajuste de línea' })).toHaveAttribute(
      'aria-checked',
      'true',
    );

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(ver).toHaveFocus();
  });

  it('opens Settings, traps focus, switches themes and restores focus on close', async () => {
    const user = userEvent.setup();
    render(<App />);

    const settingsButton = screen.getByRole('button', { name: 'Ajustes' });
    await user.click(settingsButton);

    const dialog = screen.getByRole('dialog', { name: 'Ajustes' });
    const closeIconButton = within(dialog).getByRole('button', { name: 'Cerrar ajustes' });
    expect(closeIconButton).toHaveFocus();

    await user.click(within(dialog).getByRole('radio', { name: 'Oscuro' }));
    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('dark');
    });
    expect(within(dialog).getByRole('radio', { name: 'Oscuro' })).toBeChecked();

    await user.click(within(dialog).getByRole('radio', { name: 'Claro' }));
    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('light');
    });

    // userEvent.tab() always runs its own focus move, so the trap handler is
    // exercised with a raw keydown like the browser does.
    const footerClose = within(dialog).getByRole('button', { name: 'Cerrar' });
    footerClose.focus();
    fireEvent.keyDown(footerClose, { key: 'Tab' });
    expect(closeIconButton).toHaveFocus();

    fireEvent.keyDown(closeIconButton, { key: 'Tab', shiftKey: true });
    expect(footerClose).toHaveFocus();

    const swallowed = pressShortcut({ key: 's', ctrlKey: true });
    expect(swallowed.defaultPrevented).toBe(true);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(settingsButton).toHaveFocus();

    const openShortcut = pressShortcut({ key: ',', ctrlKey: true });
    expect(openShortcut.defaultPrevented).toBe(true);

    const reopenedDialog = screen.getByRole('dialog', { name: 'Ajustes' });
    expect(within(reopenedDialog).getByRole('button', { name: 'Cerrar ajustes' })).toHaveFocus();
    await user.click(within(reopenedDialog).getByRole('button', { name: 'Cerrar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(settingsButton).toHaveFocus();
  });

  it('toggles editor options from Settings and asks before resetting them', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Ajustes' }));
    const dialog = screen.getByRole('dialog', { name: 'Ajustes' });

    const wordWrap = within(dialog).getByRole('checkbox', { name: 'Ajuste de línea' });
    const lineNumbers = within(dialog).getByRole('checkbox', { name: 'Números de línea' });
    const statusBar = within(dialog).getByRole('checkbox', { name: 'Barra de estado' });
    expect(wordWrap).toBeChecked();
    expect(lineNumbers).not.toBeChecked();
    expect(statusBar).toBeChecked();

    await user.click(wordWrap);
    await user.click(lineNumbers);
    expect(wordWrap).not.toBeChecked();
    expect(lineNumbers).toBeChecked();

    await user.click(statusBar);
    expect(screen.queryByTestId('status-position')).not.toBeInTheDocument();
    await user.click(statusBar);
    expect(screen.getByTestId('status-position')).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole('button', { name: 'Abrir aplicaciones predeterminadas' }),
    );
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Esta función solo está disponible dentro de la aplicación de escritorio.',
      ),
    );

    await user.click(within(dialog).getByRole('button', { name: 'Restablecer ajustes…' }));
    const confirm = screen.getByRole('dialog', { name: 'Restablecer ajustes' });
    expect(within(confirm).getByRole('button', { name: 'Cancelar' })).toHaveFocus();
    expect(within(confirm).getByRole('button', { name: 'Restablecer' })).toBeInTheDocument();

    await user.click(within(confirm).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog', { name: 'Restablecer ajustes' })).not.toBeInTheDocument();
    expect(within(dialog).getByRole('checkbox', { name: 'Ajuste de línea' })).not.toBeChecked();

    await user.click(within(dialog).getByRole('button', { name: 'Restablecer ajustes…' }));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Restablecer ajustes' })).getByRole('button', {
        name: 'Restablecer',
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Restablecer ajustes' })).not.toBeInTheDocument(),
    );
    expect(within(dialog).getByRole('checkbox', { name: 'Ajuste de línea' })).toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: 'Números de línea' })).not.toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: 'Barra de estado' })).toBeChecked();
    expect(screen.getByRole('status')).toHaveTextContent('Ajustes restablecidos.');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const ver = screen.getByRole('menuitem', { name: 'Ver' });
    await user.click(ver);
    expect(screen.getByRole('menuitemradio', { name: 'Ajuste de línea' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('menuitemradio', { name: 'Números de línea' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(screen.getByRole('menuitemradio', { name: 'Barra de estado' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('opens the About dialog, traps focus and restores focus on close', async () => {
    const user = userEvent.setup();
    render(<App />);

    const archivo = screen.getByRole('menuitem', { name: 'Archivo' });
    await user.click(archivo);
    await user.click(screen.getByRole('menuitem', { name: 'Acerca de SuperNotas' }));

    const dialog = screen.getByRole('dialog', { name: 'Acerca de SuperNotas' });
    expect(within(dialog).getByTestId('about-version')).toHaveTextContent('Versión 1.0.0');
    expect(within(dialog).getByText(/Privacidad/)).toBeInTheDocument();
    const closeIcon = within(dialog).getByRole('button', { name: 'Cerrar Acerca de' });
    const footerClose = within(dialog).getByRole('button', { name: 'Cerrar' });
    expect(closeIcon).toHaveFocus();

    footerClose.focus();
    fireEvent.keyDown(footerClose, { key: 'Tab' });
    expect(closeIcon).toHaveFocus();
    fireEvent.keyDown(closeIcon, { key: 'Tab', shiftKey: true });
    expect(footerClose).toHaveFocus();

    const swallowed = pressShortcut({ key: 's', ctrlKey: true });
    expect(swallowed.defaultPrevented).toBe(true);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(archivo).toHaveFocus();
  });

  it('captures file shortcuts, opens find and leaves editor shortcuts to CodeMirror', async () => {
    render(<App />);

    const openEvent = pressShortcut({ key: 'o', ctrlKey: true });
    expect(openEvent.defaultPrevented).toBe(true);

    const saveEvent = pressShortcut({ key: 's', ctrlKey: true });
    expect(saveEvent.defaultPrevented).toBe(true);

    const printEvent = pressShortcut({ key: 'p', ctrlKey: true });
    expect(printEvent.defaultPrevented).toBe(true);

    // Outside Tauri the native dialogs reject with a desktop-only notice.
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        'Esta función solo está disponible dentro de la aplicación de escritorio.',
      );
    });

    const findEvent = pressShortcut({ key: 'f', ctrlKey: true });
    expect(findEvent.defaultPrevented).toBe(true);
    expect(screen.getByRole('search', { name: 'Buscar y reemplazar' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Buscar' })).toHaveFocus();

    // Editor-scoped shortcuts are left for CodeMirror.
    const undoEvent = pressShortcut({ key: 'z', ctrlKey: true });
    expect(undoEvent.defaultPrevented).toBe(false);
  });

  it('dismisses desktop-only notices automatically', async () => {
    vi.useFakeTimers();
    try {
      render(<App />);

      await act(async () => {
        pressShortcut({ key: 'o', ctrlKey: true });
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(screen.getByRole('status')).toHaveTextContent(
        'Esta función solo está disponible dentro de la aplicación de escritorio.',
      );

      act(() => {
        vi.advanceTimersByTime(2600);
      });

      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('follows the system color scheme until a manual theme is selected', async () => {
    const media = installMatchMedia(true);
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('dark');
    });

    act(() => media.setDark(false));
    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('light');
    });

    await user.click(screen.getByRole('button', { name: 'Ajustes' }));
    await user.click(screen.getByRole('radio', { name: 'Claro' }));

    act(() => media.setDark(true));
    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('light');
    });

    await user.click(screen.getByRole('radio', { name: 'Sistema' }));
    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('dark');
    });
  });
});
