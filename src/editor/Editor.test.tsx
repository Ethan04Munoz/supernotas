import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';

const originalClipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

function mockClipboard(initial = '') {
  let value = initial;
  const writeText = vi.fn(async (text: string) => {
    value = text;
  });
  const readText = vi.fn(async () => value);

  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { readText, writeText },
  });

  return {
    readText,
    writeText,
    getValue: () => value,
    setValue: (next: string) => {
      value = next;
    },
  };
}

function getEditor(): HTMLElement {
  return screen.getByRole('textbox', { name: 'Editor de texto' });
}

function getDocLines(): string[] {
  return Array.from(getEditor().querySelectorAll('.cm-line')).map((line) => line.textContent ?? '');
}

function getDocText(): string {
  return getDocLines().join('\n');
}

function getActiveTab(): HTMLElement {
  const active = screen
    .getAllByRole('tab')
    .find((tab) => tab.getAttribute('aria-selected') === 'true');
  if (!active) throw new Error('No hay una pestaña activa');
  return active.closest('.tab-item') as HTMLElement;
}

async function toggleViewOption(
  user: ReturnType<typeof userEvent.setup>,
  label: string,
): Promise<void> {
  await user.click(screen.getByRole('menuitem', { name: 'Ver' }));
  const item = screen.getByRole('menuitemradio', { name: label });
  await user.click(item);
  expect(screen.queryByRole('menu')).not.toBeInTheDocument();
}

afterEach(() => {
  if (originalClipboardDescriptor) {
    Object.defineProperty(navigator, 'clipboard', originalClipboardDescriptor);
  } else {
    delete (navigator as unknown as { clipboard?: Clipboard }).clipboard;
  }
});

describe('Editor', () => {
  it('types with CodeMirror, marks the tab dirty and updates the status bar', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(getEditor());
    await user.keyboard('uno{Enter}dos');

    expect(getDocText()).toBe('uno\ndos');
    expect(screen.getByTestId('status-position')).toHaveTextContent('Ln 2, Col 4');
    expect(screen.getByTestId('status-characters')).toHaveTextContent('7 caracteres');
    expect(within(getActiveTab()).getByTestId('tab-dirty-dot')).toBeInTheDocument();

    await user.keyboard('{Control>}z{/Control}');
    await waitFor(() => {
      expect(getDocLines().join('\n')).not.toBe('uno\ndos');
    });
  });

  it('inserts literal tabs and plain newlines without auto-indent or auto-close', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(getEditor());
    await user.keyboard('{Tab}a{Enter}{Tab}b{Enter}(c');

    expect(getDocLines()).toEqual(['\ta', '\tb', '(c']);
    expect(getDocLines().join('\n')).not.toContain('()');
  });

  it('preserves document, cursor, undo history and dirty state per tab', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(getEditor());
    await user.keyboard('hola mundo');
    await user.keyboard('{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}');
    expect(screen.getByTestId('status-position')).toHaveTextContent('Ln 1, Col 5');

    await user.keyboard('{Control>}n{/Control}');
    expect(getActiveTab()).toHaveTextContent('Sin título 2');
    expect(getDocText()).toBe('');
    expect(screen.getByTestId('status-position')).toHaveTextContent('Ln 1, Col 1');
    expect(within(getActiveTab()).queryByTestId('tab-dirty-dot')).not.toBeInTheDocument();

    await user.keyboard('segunda');
    expect(getDocText()).toBe('segunda');

    await user.keyboard('{Control>}1{/Control}');
    expect(getActiveTab()).toHaveTextContent(/^Sin título$/);
    expect(getDocText()).toBe('hola mundo');
    expect(screen.getByTestId('status-position')).toHaveTextContent('Ln 1, Col 5');

    await user.keyboard('!');
    expect(getDocText()).toBe('hola! mundo');
    expect(getDocLines()[0]).toBe('hola! mundo');

    await user.keyboard('{Control>}z{/Control}');
    expect(getDocText()).toBe('hola mundo');

    await user.keyboard('{Control>}y{/Control}');
    expect(getDocText()).toBe('hola! mundo');

    await user.keyboard('{Control>}2{/Control}');
    expect(getActiveTab()).toHaveTextContent('Sin título 2');
    expect(getDocText()).toBe('segunda');
    expect(screen.getAllByTestId('tab-dirty-dot')).toHaveLength(2);

    // Typing the entire document back out and deleting it clears the dirty marker.
    await user.keyboard('{Control>}a{/Control}{Backspace}');
    expect(getDocText()).toBe('');
    expect(within(getActiveTab()).queryByTestId('tab-dirty-dot')).not.toBeInTheDocument();
  });

  it('finds, navigates with F3/Shift+F3, applies options and closes with Escape', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(getEditor());
    await user.keyboard('Uno dos uno{Enter}algo uno mas{Enter}unos');

    await user.keyboard('{Control>}f{/Control}');
    const panel = screen.getByRole('search', { name: 'Buscar y reemplazar' });
    const searchInput = within(panel).getByRole('textbox', { name: 'Buscar' });
    expect(searchInput).toHaveFocus();

    await user.keyboard('uno');
    expect(screen.getByTestId('search-count')).toHaveTextContent('1 de 4');
    expect(screen.getByTestId('status-position')).toHaveTextContent('Ln 1, Col 4');
    expect(screen.getByTestId('status-characters')).toHaveTextContent('3 caracteres seleccionados');
    expect(getEditor().querySelectorAll('.cm-search-match, .cm-search-match-active')).toHaveLength(
      4,
    );

    await user.keyboard('{F3}');
    expect(screen.getByTestId('search-count')).toHaveTextContent('2 de 4');
    expect(screen.getByTestId('status-position')).toHaveTextContent('Ln 1, Col 12');

    await user.keyboard('{F3}');
    expect(screen.getByTestId('search-count')).toHaveTextContent('3 de 4');
    expect(screen.getByTestId('status-position')).toHaveTextContent('Ln 2, Col 9');

    await user.keyboard('{F3}');
    expect(screen.getByTestId('search-count')).toHaveTextContent('4 de 4');
    expect(screen.getByTestId('status-position')).toHaveTextContent('Ln 3, Col 4');

    await user.keyboard('{F3}');
    expect(screen.getByTestId('search-count')).toHaveTextContent('1 de 4');
    expect(screen.getByTestId('status-position')).toHaveTextContent('Ln 1, Col 4');

    await user.keyboard('{Shift>}{F3}{/Shift}');
    expect(screen.getByTestId('search-count')).toHaveTextContent('4 de 4');
    expect(screen.getByTestId('status-position')).toHaveTextContent('Ln 3, Col 4');

    await user.click(within(panel).getByRole('checkbox', { name: 'Mayúsculas y minúsculas' }));
    expect(screen.getByTestId('search-count')).toHaveTextContent('3 de 3');
    expect(screen.getByTestId('status-position')).toHaveTextContent('Ln 3, Col 4');

    await user.click(within(panel).getByRole('checkbox', { name: 'Palabra completa' }));
    expect(screen.getByTestId('search-count')).toHaveTextContent('1 de 2');
    expect(screen.getByTestId('status-position')).toHaveTextContent('Ln 1, Col 12');

    await user.click(within(panel).getByRole('checkbox', { name: 'Envolver' }));
    await user.keyboard('{F3}');
    expect(screen.getByTestId('search-count')).toHaveTextContent('2 de 2');
    expect(screen.getByTestId('status-position')).toHaveTextContent('Ln 2, Col 9');

    await user.keyboard('{F3}');
    expect(screen.getByTestId('search-count')).toHaveTextContent('Fin del documento');
    expect(screen.getByTestId('status-position')).toHaveTextContent('Ln 2, Col 9');

    await user.keyboard('{Shift>}{F3}{/Shift}');
    expect(screen.getByTestId('search-count')).toHaveTextContent('1 de 2');
    expect(screen.getByTestId('status-position')).toHaveTextContent('Ln 1, Col 12');

    await user.keyboard('{Shift>}{F3}{/Shift}');
    expect(screen.getByTestId('search-count')).toHaveTextContent('Inicio del documento');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('search')).not.toBeInTheDocument();
    expect(getEditor()).toHaveFocus();
    expect(getEditor().querySelectorAll('.cm-search-match, .cm-search-match-active')).toHaveLength(
      0,
    );
  });

  it('replaces one match and replaces all matches in a single undo step', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(getEditor());
    await user.keyboard('uno uno uno');

    await user.keyboard('{Control>}h{/Control}');
    const panel = screen.getByRole('search', { name: 'Buscar y reemplazar' });
    const searchInput = within(panel).getByRole('textbox', { name: 'Buscar' });
    expect(searchInput).toHaveFocus();
    await user.keyboard('uno');

    const replacementInput = within(panel).getByRole('textbox', { name: 'Reemplazar con' });
    await user.click(replacementInput);
    await user.keyboard('X');
    expect(screen.getByTestId('search-count')).toHaveTextContent('1 de 3');

    await user.click(within(panel).getByRole('button', { name: 'Reemplazar' }));
    expect(getDocText()).toBe('X uno uno');
    expect(screen.getByTestId('search-count')).toHaveTextContent('1 de 2');

    await user.click(within(panel).getByRole('button', { name: 'Reemplazar todo' }));
    expect(getDocText()).toBe('X X X');
    expect(screen.getByTestId('search-count')).toHaveTextContent('2 reemplazos');
    expect(getEditor().querySelectorAll('.cm-search-match, .cm-search-match-active')).toHaveLength(
      0,
    );

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('search')).not.toBeInTheDocument();
    expect(getEditor()).toHaveFocus();

    await user.keyboard('{Control>}z{/Control}');
    expect(getDocText()).toBe('X uno uno');

    await user.keyboard('{Control>}z{/Control}');
    expect(getDocText()).toBe('uno uno uno');
  });

  it('toggles word wrap, line numbers and the status bar from the View menu', async () => {
    const user = userEvent.setup();
    render(<App />);

    const editor = getEditor();
    expect(editor.classList.contains('cm-lineWrapping')).toBe(true);
    expect(document.querySelector('.cm-lineNumbers')).not.toBeInTheDocument();
    expect(screen.getByTestId('status-position')).toBeInTheDocument();

    await toggleViewOption(user, 'Ajuste de línea');
    expect(editor.classList.contains('cm-lineWrapping')).toBe(false);

    await toggleViewOption(user, 'Números de línea');
    expect(document.querySelector('.cm-lineNumbers')).toBeInTheDocument();

    await toggleViewOption(user, 'Barra de estado');
    expect(screen.queryByTestId('status-position')).not.toBeInTheDocument();

    await toggleViewOption(user, 'Barra de estado');
    expect(screen.getByTestId('status-position')).toBeInTheDocument();

    await toggleViewOption(user, 'Ajuste de línea');
    expect(editor.classList.contains('cm-lineWrapping')).toBe(true);
  });

  it('zooms each tab independently with shortcuts and status bar feedback', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.keyboard('{Control>}={/Control}');
    expect(screen.getByTestId('status-zoom')).toHaveTextContent('110 %');

    await user.keyboard('{Control>}={/Control}');
    expect(screen.getByTestId('status-zoom')).toHaveTextContent('120 %');

    await user.keyboard('{Control>}-{/Control}');
    expect(screen.getByTestId('status-zoom')).toHaveTextContent('110 %');

    await user.keyboard('{Control>}0{/Control}');
    expect(screen.getByTestId('status-zoom')).toHaveTextContent('100 %');

    await user.keyboard('{Control>}={/Control}');
    expect(screen.getByTestId('status-zoom')).toHaveTextContent('110 %');

    await user.keyboard('{Control>}n{/Control}');
    expect(screen.getByTestId('status-zoom')).toHaveTextContent('100 %');
    await user.keyboard('{Control>}={/Control}');
    await user.keyboard('{Control>}={/Control}');
    expect(screen.getByTestId('status-zoom')).toHaveTextContent('120 %');

    await user.keyboard('{Control>}1{/Control}');
    expect(screen.getByTestId('status-zoom')).toHaveTextContent('110 %');
    expect(
      window.getComputedStyle(document.querySelector('.cm-editor') as HTMLElement).fontSize,
    ).toBe('15.4px');

    await user.keyboard('{Control>}2{/Control}');
    expect(screen.getByTestId('status-zoom')).toHaveTextContent('120 %');
  });

  it('applies font family and size from Settings and clamps the size', async () => {
    const user = userEvent.setup();
    render(<App />);

    const cmEditor = document.querySelector('.cm-editor') as HTMLElement;
    expect(window.getComputedStyle(cmEditor).fontFamily).toBe('Consolas');
    expect(window.getComputedStyle(cmEditor).fontSize).toBe('14px');

    await user.click(screen.getByRole('button', { name: 'Ajustes' }));
    const dialog = screen.getByRole('dialog', { name: 'Ajustes' });

    const fontSelect = within(dialog).getByRole('combobox', { name: 'Fuente' });
    expect(fontSelect).toHaveValue('Consolas');
    expect(within(fontSelect).getByRole('option', { name: 'Cascadia Mono' })).toBeInTheDocument();
    await user.selectOptions(fontSelect, 'Courier New');
    expect(window.getComputedStyle(cmEditor).fontFamily).toBe('"Courier New"');

    const sizeInput = within(dialog).getByRole('spinbutton', { name: 'Tamaño' });
    expect(sizeInput).toHaveValue(14);
    fireEvent.change(sizeInput, { target: { value: '20' } });
    expect(sizeInput).toHaveValue(20);
    expect(window.getComputedStyle(cmEditor).fontSize).toBe('20px');

    fireEvent.change(sizeInput, { target: { value: '99' } });
    expect(sizeInput).toHaveValue(48);
    expect(window.getComputedStyle(cmEditor).fontSize).toBe('48px');

    fireEvent.change(sizeInput, { target: { value: '1' } });
    expect(sizeInput).toHaveValue(8);
    expect(window.getComputedStyle(cmEditor).fontSize).toBe('8px');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('copies, cuts and pastes through the editor context menu and shortcuts', async () => {
    const user = userEvent.setup();
    const clipboard = mockClipboard();
    render(<App />);

    await user.click(getEditor());
    await user.keyboard('hola mundo');
    await user.keyboard('{Control>}a{/Control}');
    expect(screen.getByTestId('status-characters')).toHaveTextContent(
      '10 caracteres seleccionados',
    );

    fireEvent.contextMenu(getEditor(), { clientX: 120, clientY: 140 });
    const menu = screen.getByRole('menu', { name: 'Menú contextual del editor' });
    expect(within(menu).getByRole('menuitem', { name: /^Copiar/ })).toBeEnabled();
    expect(within(menu).getByRole('menuitem', { name: /^Cortar/ })).toBeEnabled();
    expect(within(menu).getByRole('menuitem', { name: /^Deshacer/ })).toHaveFocus();

    await user.click(within(menu).getByRole('menuitem', { name: /^Copiar/ }));
    await waitFor(() => {
      expect(clipboard.getValue()).toBe('hola mundo');
    });
    expect(
      screen.queryByRole('menu', { name: 'Menú contextual del editor' }),
    ).not.toBeInTheDocument();

    fireEvent.contextMenu(getEditor(), { clientX: 120, clientY: 140 });
    await user.click(
      within(screen.getByRole('menu', { name: 'Menú contextual del editor' })).getByRole(
        'menuitem',
        { name: /^Cortar/ },
      ),
    );
    await waitFor(() => {
      expect(getDocText()).toBe('');
    });

    fireEvent.contextMenu(getEditor(), { clientX: 120, clientY: 140 });
    const pasteMenu = screen.getByRole('menu', { name: 'Menú contextual del editor' });
    expect(within(pasteMenu).getByRole('menuitem', { name: /^Copiar/ })).toBeDisabled();
    expect(within(pasteMenu).getByRole('menuitem', { name: /^Cortar/ })).toBeDisabled();
    await user.click(within(pasteMenu).getByRole('menuitem', { name: /^Pegar/ }));
    await waitFor(() => {
      expect(getDocText()).toBe('hola mundo');
    });

    // Keyboard shortcuts use the same clipboard path.
    await user.keyboard('{Control>}a{/Control}');
    await user.keyboard('{Control>}c{/Control}');
    await waitFor(() => {
      expect(clipboard.writeText).toHaveBeenCalledWith('hola mundo');
    });

    clipboard.setValue('otro texto');
    await user.keyboard('{Delete}');
    expect(getDocText()).toBe('');
    await user.keyboard('{Control>}v{/Control}');
    await waitFor(() => {
      expect(getDocText()).toBe('otro texto');
    });

    // Escape closes the context menu and returns focus to the editor.
    fireEvent.contextMenu(getEditor(), { clientX: 120, clientY: 140 });
    const closableMenu = screen.getByRole('menu', { name: 'Menú contextual del editor' });
    await user.keyboard('{ArrowDown}');
    expect(within(closableMenu).getByRole('menuitem', { name: /^Rehacer/ })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(
      screen.queryByRole('menu', { name: 'Menú contextual del editor' }),
    ).not.toBeInTheDocument();
    expect(getEditor()).toHaveFocus();
  });

  it('runs editing commands from the Edit menu', async () => {
    const user = userEvent.setup();
    const clipboard = mockClipboard();
    render(<App />);

    async function editCommand(name: string): Promise<void> {
      await user.click(screen.getByRole('menuitem', { name: 'Editar' }));
      await user.click(screen.getByRole('menuitem', { name }));
    }

    await user.click(getEditor());
    await user.keyboard('abc');

    await editCommand('Deshacer');
    expect(getDocText()).toBe('');

    await editCommand('Rehacer');
    expect(getDocText()).toBe('abc');

    await editCommand('Seleccionar todo');
    expect(screen.getByTestId('status-characters')).toHaveTextContent('3 caracteres seleccionados');
    expect(getEditor()).toHaveFocus();

    await editCommand('Copiar');
    await waitFor(() => {
      expect(clipboard.getValue()).toBe('abc');
    });

    await editCommand('Cortar');
    await waitFor(() => {
      expect(getDocText()).toBe('');
    });

    clipboard.setValue('pegado');
    await editCommand('Pegar');
    await waitFor(() => {
      expect(getDocText()).toBe('pegado');
    });

    await editCommand('Buscar…');
    expect(screen.getByRole('search', { name: 'Buscar y reemplazar' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('search')).not.toBeInTheDocument();
  });
});
