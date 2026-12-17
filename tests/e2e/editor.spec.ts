import { expect, test, type Page } from '@playwright/test';

function editor(page: Page) {
  return page.getByRole('textbox', { name: 'Editor de texto' });
}

function activeTab(page: Page) {
  return page.getByRole('tab', { selected: true });
}

function tab(page: Page, title: string) {
  return page.getByRole('tab', { name: title, exact: true });
}

function tabItem(page: Page, title: string) {
  return page.locator('.tab-item').filter({ has: tab(page, title) });
}

async function docLines(page: Page): Promise<string[]> {
  return page.locator('.cm-content .cm-line').allTextContents();
}

async function docText(page: Page): Promise<string> {
  return (await docLines(page)).join('\n');
}

async function clickMenuItem(
  page: Page,
  menu: string,
  item: string,
  role: 'menuitem' | 'menuitemradio' = 'menuitem',
): Promise<void> {
  await page.getByRole('menuitem', { name: menu, exact: true }).click();
  await page.getByRole(role, { name: item, exact: true }).click();
  await expect(page.getByRole('menu')).toHaveCount(0);
}

type ClipboardWindow = Window & { __clipboardStore: { value: string } };

async function installClipboardMock(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const store = { value: '' };
    (window as unknown as ClipboardWindow).__clipboardStore = store;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          store.value = text;
        },
        readText: async () => store.value,
      },
    });
  });
}

async function clipboardValue(page: Page): Promise<string> {
  return page.evaluate(() => (window as unknown as ClipboardWindow).__clipboardStore.value);
}

async function setClipboardValue(page: Page, value: string): Promise<void> {
  await page.evaluate((next) => {
    (window as unknown as ClipboardWindow).__clipboardStore.value = next;
  }, value);
}

test('types, updates the dirty marker and status bar, and closes without auto-features', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/');
  await editor(page).click();
  await page.keyboard.type('uno');
  await page.keyboard.press('Enter');
  await page.keyboard.type('dos');

  expect(await docLines(page)).toEqual(['uno', 'dos']);
  await expect(page.getByTestId('status-position')).toHaveText('Ln 2, Col 4');
  await expect(page.getByTestId('status-characters')).toHaveText('7 caracteres');
  await expect(tabItem(page, 'Sin título').getByTestId('tab-dirty-dot')).toBeVisible();

  await page.keyboard.press('Control+z');
  await expect(page.getByTestId('status-characters')).not.toHaveText('7 caracteres');

  // Tab inserts a literal tab; Enter adds no auto-indent; brackets do not auto-close.
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Tab');
  await page.keyboard.type('a');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.type('b');
  await page.keyboard.press('Enter');
  await page.keyboard.type('(c');
  expect(await docLines(page)).toEqual(['\ta', '\tb', '(c']);
  expect(await docText(page)).not.toContain('()');

  // Shift-Tab is swallowed and does not change formatting.
  const beforeShiftTab = await docText(page);
  await page.keyboard.press('Shift+Tab');
  expect(await docText(page)).toBe(beforeShiftTab);

  expect(errors).toEqual([]);
});

test('preserves document, cursor, undo history and dirty state per tab', async ({ page }) => {
  await page.goto('/');
  await editor(page).click();
  await page.keyboard.type('hola mundo');
  for (let index = 0; index < 6; index += 1) await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('status-position')).toHaveText('Ln 1, Col 5');

  await page.keyboard.press('Control+n');
  await expect(activeTab(page)).toHaveText('Sin título 2');
  expect(await docText(page)).toBe('');
  await expect(page.getByTestId('status-position')).toHaveText('Ln 1, Col 1');
  await expect(tabItem(page, 'Sin título 2').getByTestId('tab-dirty-dot')).toHaveCount(0);

  await page.keyboard.type('segunda');
  expect(await docText(page)).toBe('segunda');

  await page.keyboard.press('Control+1');
  await expect(activeTab(page)).toHaveText('Sin título');
  expect(await docText(page)).toBe('hola mundo');
  await expect(page.getByTestId('status-position')).toHaveText('Ln 1, Col 5');

  await page.keyboard.type('!');
  expect(await docText(page)).toBe('hola! mundo');

  await page.keyboard.press('Control+z');
  expect(await docText(page)).toBe('hola mundo');

  await page.keyboard.press('Control+y');
  expect(await docText(page)).toBe('hola! mundo');

  await page.keyboard.press('Control+2');
  await expect(activeTab(page)).toHaveText('Sin título 2');
  expect(await docText(page)).toBe('segunda');
  await expect(page.getByTestId('tab-dirty-dot')).toHaveCount(2);

  await page.keyboard.press('Control+a');
  await page.keyboard.press('Backspace');
  expect(await docText(page)).toBe('');
  await expect(page.getByTestId('tab-dirty-dot')).toHaveCount(1);
});

test('finds matches with options, counter, F3 navigation and Escape', async ({ page }) => {
  await page.goto('/');
  await editor(page).click();
  await page.keyboard.type('Uno dos uno');
  await page.keyboard.press('Enter');
  await page.keyboard.type('algo uno mas');
  await page.keyboard.press('Enter');
  await page.keyboard.type('unos');

  await page.keyboard.press('Control+f');
  const panel = page.getByRole('search', { name: 'Buscar y reemplazar' });
  const searchInput = panel.getByRole('textbox', { name: 'Buscar' });
  await expect(panel).toBeVisible();
  await expect(searchInput).toBeFocused();
  await page.keyboard.type('uno');

  await expect(page.getByTestId('search-count')).toHaveText('1 de 4');
  await expect(page.getByTestId('status-position')).toHaveText('Ln 1, Col 4');
  await expect(page.getByTestId('status-characters')).toHaveText('3 caracteres seleccionados');
  await expect(page.locator('.cm-search-match, .cm-search-match-active')).toHaveCount(4);

  await page.keyboard.press('F3');
  await expect(page.getByTestId('search-count')).toHaveText('2 de 4');
  await expect(page.getByTestId('status-position')).toHaveText('Ln 1, Col 12');

  await page.keyboard.press('F3');
  await expect(page.getByTestId('search-count')).toHaveText('3 de 4');
  await expect(page.getByTestId('status-position')).toHaveText('Ln 2, Col 9');

  await page.keyboard.press('F3');
  await expect(page.getByTestId('search-count')).toHaveText('4 de 4');
  await expect(page.getByTestId('status-position')).toHaveText('Ln 3, Col 4');

  await page.keyboard.press('F3');
  await expect(page.getByTestId('search-count')).toHaveText('1 de 4');
  await expect(page.getByTestId('status-position')).toHaveText('Ln 1, Col 4');

  await page.keyboard.press('Shift+F3');
  await expect(page.getByTestId('search-count')).toHaveText('4 de 4');
  await expect(page.getByTestId('status-position')).toHaveText('Ln 3, Col 4');

  await panel.getByRole('checkbox', { name: 'Mayúsculas y minúsculas' }).check();
  await expect(page.getByTestId('search-count')).toHaveText('3 de 3');
  await expect(page.getByTestId('status-position')).toHaveText('Ln 3, Col 4');

  await panel.getByRole('checkbox', { name: 'Palabra completa' }).check();
  await expect(page.getByTestId('search-count')).toHaveText('1 de 2');
  await expect(page.getByTestId('status-position')).toHaveText('Ln 1, Col 12');

  await panel.getByRole('checkbox', { name: 'Envolver' }).uncheck();
  await expect(page.getByTestId('search-count')).toHaveText('1 de 2');
  await expect(page.getByTestId('status-position')).toHaveText('Ln 1, Col 12');

  await page.keyboard.press('F3');
  await expect(page.getByTestId('search-count')).toHaveText('2 de 2');
  await expect(page.getByTestId('status-position')).toHaveText('Ln 2, Col 9');

  await page.keyboard.press('F3');
  await expect(page.getByTestId('search-count')).toHaveText('Fin del documento');
  await expect(page.getByTestId('status-position')).toHaveText('Ln 2, Col 9');

  await page.keyboard.press('Shift+F3');
  await expect(page.getByTestId('search-count')).toHaveText('1 de 2');
  await expect(page.getByTestId('status-position')).toHaveText('Ln 1, Col 12');

  await page.keyboard.press('Shift+F3');
  await expect(page.getByTestId('search-count')).toHaveText('Inicio del documento');

  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(editor(page)).toBeFocused();
  await expect(page.locator('.cm-search-match, .cm-search-match-active')).toHaveCount(0);
});

test('replaces one match and replaces all matches in a single undo step', async ({ page }) => {
  await page.goto('/');
  await editor(page).click();
  await page.keyboard.type('uno uno uno');

  await page.keyboard.press('Control+h');
  const panel = page.getByRole('search', { name: 'Buscar y reemplazar' });
  await expect(panel.getByRole('textbox', { name: 'Buscar' })).toBeFocused();
  await page.keyboard.type('uno');

  const replacement = panel.getByRole('textbox', { name: 'Reemplazar con' });
  await replacement.click();
  await page.keyboard.type('X');
  await expect(page.getByTestId('search-count')).toHaveText('1 de 3');

  await panel.getByRole('button', { name: 'Reemplazar', exact: true }).click();
  expect(await docText(page)).toBe('X uno uno');
  await expect(page.getByTestId('search-count')).toHaveText('1 de 2');

  await panel.getByRole('button', { name: 'Reemplazar todo', exact: true }).click();
  expect(await docText(page)).toBe('X X X');
  await expect(page.getByTestId('search-count')).toHaveText('2 reemplazos');
  await expect(page.locator('.cm-search-match, .cm-search-match-active')).toHaveCount(0);

  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(editor(page)).toBeFocused();

  await page.keyboard.press('Control+z');
  expect(await docText(page)).toBe('X uno uno');

  await page.keyboard.press('Control+z');
  expect(await docText(page)).toBe('uno uno uno');
});

test('toggles word wrap, line numbers and the status bar from the View menu', async ({ page }) => {
  await page.goto('/');
  const content = editor(page);
  const cmEditor = page.locator('.cm-editor');

  await expect(content).toHaveClass(/cm-lineWrapping/);
  await expect(page.locator('.cm-lineNumbers')).toHaveCount(0);
  await expect(page.getByTestId('status-position')).toBeVisible();

  await clickMenuItem(page, 'Ver', 'Ajuste de línea', 'menuitemradio');
  await expect(content).not.toHaveClass(/cm-lineWrapping/);

  await clickMenuItem(page, 'Ver', 'Números de línea', 'menuitemradio');
  await expect(page.locator('.cm-lineNumbers')).toBeVisible();

  await clickMenuItem(page, 'Ver', 'Barra de estado', 'menuitemradio');
  await expect(page.getByTestId('status-position')).toHaveCount(0);

  await clickMenuItem(page, 'Ver', 'Barra de estado', 'menuitemradio');
  await expect(page.getByTestId('status-position')).toBeVisible();

  await page.getByRole('menuitem', { name: 'Ver', exact: true }).click();
  await expect(page.getByRole('menuitemradio', { name: 'Números de línea' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(page.getByRole('menuitemradio', { name: 'Ajuste de línea' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  await page.keyboard.press('Escape');

  await clickMenuItem(page, 'Ver', 'Ajuste de línea', 'menuitemradio');
  await expect(content).toHaveClass(/cm-lineWrapping/);
  await expect(cmEditor).toBeVisible();
});

test('zooms each tab independently with shortcuts and status bar feedback', async ({ page }) => {
  await page.goto('/');
  const cmEditor = page.locator('.cm-editor');

  await page.keyboard.press('Control+=');
  await expect(page.getByTestId('status-zoom')).toHaveText('110 %');
  await page.keyboard.press('Control+=');
  await expect(page.getByTestId('status-zoom')).toHaveText('120 %');
  await page.keyboard.press('Control+-');
  await expect(page.getByTestId('status-zoom')).toHaveText('110 %');
  await page.keyboard.press('Control+0');
  await expect(page.getByTestId('status-zoom')).toHaveText('100 %');

  await page.keyboard.press('Control+=');
  await expect(page.getByTestId('status-zoom')).toHaveText('110 %');

  await page.keyboard.press('Control+n');
  await expect(page.getByTestId('status-zoom')).toHaveText('100 %');
  await page.keyboard.press('Control+=');
  await page.keyboard.press('Control+=');
  await expect(page.getByTestId('status-zoom')).toHaveText('120 %');

  await page.keyboard.press('Control+1');
  await expect(page.getByTestId('status-zoom')).toHaveText('110 %');
  await expect(cmEditor).toHaveCSS('font-size', '15.4px');

  await page.keyboard.press('Control+2');
  await expect(page.getByTestId('status-zoom')).toHaveText('120 %');
  await expect(cmEditor).toHaveCSS('font-size', '16.8px');

  await clickMenuItem(page, 'Ver', 'Restablecer zoom');
  await expect(page.getByTestId('status-zoom')).toHaveText('100 %');
});

test('applies font family and size from Settings and clamps the size', async ({ page }) => {
  await page.goto('/');
  const cmEditor = page.locator('.cm-editor');
  await expect(cmEditor).toHaveCSS('font-family', 'Consolas');
  await expect(cmEditor).toHaveCSS('font-size', '14px');

  const settingsButton = page.getByRole('button', { name: 'Ajustes', exact: true });
  await settingsButton.click();
  const dialog = page.getByRole('dialog', { name: 'Ajustes' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Cerrar ajustes' })).toBeFocused();

  const fontSelect = dialog.getByRole('combobox', { name: 'Fuente' });
  await expect(fontSelect).toHaveValue('Consolas');
  await expect(fontSelect.getByRole('option', { name: 'Cascadia Mono' })).toHaveCount(1);
  await fontSelect.selectOption('Courier New');
  expect(await cmEditor.evaluate((element) => getComputedStyle(element).fontFamily)).toContain(
    'Courier New',
  );

  const sizeInput = dialog.getByRole('spinbutton', { name: 'Tamaño' });
  await expect(sizeInput).toHaveValue('14');
  await sizeInput.fill('20');
  await expect(sizeInput).toHaveValue('20');
  await expect(cmEditor).toHaveCSS('font-size', '20px');

  await sizeInput.fill('99');
  await expect(sizeInput).toHaveValue('48');
  await expect(cmEditor).toHaveCSS('font-size', '48px');

  await sizeInput.fill('1');
  await expect(sizeInput).toHaveValue('8');
  await expect(cmEditor).toHaveCSS('font-size', '8px');

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(settingsButton).toBeFocused();
});

test('copies, cuts and pastes from the editor context menu and shows disabled states', async ({
  page,
}) => {
  await installClipboardMock(page);
  await page.goto('/');
  await editor(page).click();
  await page.keyboard.type('hola mundo');
  await page.keyboard.press('Control+a');
  await expect(page.getByTestId('status-characters')).toHaveText('10 caracteres seleccionados');

  await editor(page).dispatchEvent('contextmenu', { clientX: 160, clientY: 180 });
  const menu = page.getByRole('menu', { name: 'Menú contextual del editor' });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: /^Deshacer/ })).toBeFocused();
  await expect(menu.getByRole('menuitem', { name: /^Copiar/ })).toBeEnabled();
  await expect(menu.getByRole('menuitem', { name: /^Cortar/ })).toBeEnabled();

  await menu.getByRole('menuitem', { name: /^Copiar/ }).click();
  await expect.poll(() => clipboardValue(page)).toBe('hola mundo');
  await expect(menu).toHaveCount(0);
  await expect(editor(page)).toBeFocused();

  await editor(page).dispatchEvent('contextmenu', { clientX: 160, clientY: 180 });
  await page
    .getByRole('menu', { name: 'Menú contextual del editor' })
    .getByRole('menuitem', { name: /^Cortar/ })
    .click();
  await expect.poll(() => docText(page)).toBe('');

  await editor(page).dispatchEvent('contextmenu', { clientX: 160, clientY: 180 });
  const pasteMenu = page.getByRole('menu', { name: 'Menú contextual del editor' });
  await expect(pasteMenu.getByRole('menuitem', { name: /^Copiar/ })).toBeDisabled();
  await expect(pasteMenu.getByRole('menuitem', { name: /^Cortar/ })).toBeDisabled();
  await pasteMenu.getByRole('menuitem', { name: /^Pegar/ }).click();
  await expect.poll(() => docText(page)).toBe('hola mundo');

  // Keyboard navigation and Escape inside the context menu.
  await editor(page).dispatchEvent('contextmenu', { clientX: 160, clientY: 180 });
  const keyboardMenu = page.getByRole('menu', { name: 'Menú contextual del editor' });
  await page.keyboard.press('ArrowDown');
  await expect(keyboardMenu.getByRole('menuitem', { name: /^Rehacer/ })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(keyboardMenu).toHaveCount(0);
  await expect(editor(page)).toBeFocused();
});

test('supports editing shortcuts with the custom clipboard path', async ({ page }) => {
  await installClipboardMock(page);
  await page.goto('/');
  await editor(page).click();
  await page.keyboard.type('hola mundo');

  await page.keyboard.press('Control+a');
  await expect(page.getByTestId('status-characters')).toHaveText('10 caracteres seleccionados');
  await page.keyboard.press('Control+c');
  await expect.poll(() => clipboardValue(page)).toBe('hola mundo');

  await page.keyboard.press('Delete');
  expect(await docText(page)).toBe('');
  await expect(page.getByTestId('status-characters')).toHaveText('0 caracteres');

  await page.keyboard.press('Control+v');
  await expect.poll(() => docText(page)).toBe('hola mundo');

  await page.keyboard.press('Control+a');
  await page.keyboard.press('Control+x');
  await expect.poll(() => docText(page)).toBe('');
  await expect.poll(() => clipboardValue(page)).toBe('hola mundo');

  await page.keyboard.press('Control+v');
  await expect.poll(() => docText(page)).toBe('hola mundo');

  await page.keyboard.press('Control+z');
  await expect.poll(() => docText(page)).toBe('');
  await page.keyboard.press('Control+y');
  await expect.poll(() => docText(page)).toBe('hola mundo');

  await page.keyboard.press('Control+z');
  await expect.poll(() => docText(page)).toBe('');
  await page.keyboard.press('Control+Shift+z');
  await expect.poll(() => docText(page)).toBe('hola mundo');

  // Selection and status bar remain coherent after keyboard navigation.
  await page.keyboard.press('Control+Home');
  await expect(page.getByTestId('status-position')).toHaveText('Ln 1, Col 1');
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  await expect(page.getByTestId('status-characters')).toHaveText('4 caracteres seleccionados');
  await expect(page.getByTestId('status-position')).toHaveText('Ln 1, Col 5');

  await setClipboardValue(page, 'nuevo');
  await page.keyboard.type('x');
  expect(await docText(page)).toBe('x mundo');
  await page.keyboard.press('Control+v');
  await expect.poll(() => docText(page)).toBe('xnuevo mundo');
});

test('stays responsive with a 5 MB document', async ({ page }) => {
  test.setTimeout(120_000);
  await installClipboardMock(page);
  await page.goto('/');

  const lineCount = 52_429;
  const length = lineCount * 100;
  await page.evaluate((count) => {
    (window as unknown as ClipboardWindow).__clipboardStore.value = ('a'.repeat(99) + '\n').repeat(
      count,
    );
  }, lineCount);

  await editor(page).click();
  const pasteStart = Date.now();
  await page.keyboard.press('Control+v');
  await expect(page.getByTestId('status-characters')).toHaveText(`${length} caracteres`, {
    timeout: 30_000,
  });
  const pasteMs = Date.now() - pasteStart;
  expect(pasteMs).toBeLessThan(10_000);

  // Jumping to the start and typing must stay fluid.
  const navigateStart = Date.now();
  await page.keyboard.press('Control+Home');
  await expect(page.getByTestId('status-position')).toHaveText('Ln 1, Col 1', {
    timeout: 15_000,
  });
  expect(Date.now() - navigateStart).toBeLessThan(5_000);

  const typeStart = Date.now();
  await page.keyboard.type('X');
  await expect(page.getByTestId('status-characters')).toHaveText(`${length + 1} caracteres`, {
    timeout: 15_000,
  });
  expect(Date.now() - typeStart).toBeLessThan(5_000);
  await expect(page.getByTestId('status-position')).toHaveText('Ln 1, Col 2');
  expect((await docText(page)).startsWith('X' + 'a'.repeat(99))).toBe(true);

  await page.keyboard.press('Control+End');
  await expect(page.getByTestId('status-position')).toHaveText(`Ln ${lineCount + 1}, Col 1`, {
    timeout: 15_000,
  });
});
