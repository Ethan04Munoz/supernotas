import { expect, test, type Page } from '@playwright/test';

function activeTab(page: Page) {
  return page.getByRole('tab', { selected: true });
}

/** Tab titles are prefixes of each other, so every lookup must be exact. */
function tab(page: Page, title: string) {
  return page.getByRole('tab', { name: title, exact: true });
}

function closeTabButton(page: Page, title: string) {
  return page.getByRole('button', { name: `Cerrar ${title}`, exact: true });
}

async function createTabsWithShortcut(page: Page, count: number) {
  for (let index = 0; index < count; index += 1) {
    await page.keyboard.press('Control+n');
  }
}

test('renders the Windows 11 style shell with tabs, menus, editor and status bar', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/');

  await expect(page).toHaveTitle('SuperNotas');
  await expect(tab(page, 'Sin título')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: 'Sin título', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Editor de texto' })).toBeVisible();
  await expect(page.getByTestId('status-position')).toHaveText('Ln 1, Col 1');
  await expect(page.getByTestId('status-characters')).toHaveText('0 caracteres');
  await expect(page.getByTestId('status-zoom')).toHaveText('100 %');
  await expect(page.getByText('UTF-8', { exact: true })).toBeVisible();
  await expect(page.getByText('CRLF', { exact: true })).toBeVisible();

  await expect(page.getByRole('menubar', { name: 'Menú principal' })).toBeVisible();
  for (const label of ['Archivo', 'Editar', 'Ver']) {
    await expect(page.getByRole('menuitem', { name: label, exact: true })).toBeVisible();
  }
  await expect(page.getByRole('button', { name: 'Ajustes', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nueva pestaña', exact: true })).toBeVisible();
  for (const label of ['Minimizar', 'Maximizar', 'Cerrar']) {
    await expect(page.getByRole('button', { name: label, exact: true })).toBeVisible();
  }
  await expect(page.locator('.resize-handle')).toHaveCount(8);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  expect(errors).toEqual([]);
});

test('creates, cycles and closes tabs with buttons and shortcuts', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('button', { name: 'Nueva pestaña' }).click();
  await expect(page.getByRole('tab')).toHaveCount(2);
  await expect(activeTab(page)).toHaveText('Sin título 2');

  await page.keyboard.press('Control+n');
  await page.keyboard.press('Control+t');
  await expect(page.getByRole('tab')).toHaveCount(4);
  await expect(activeTab(page)).toHaveText('Sin título 4');
  await expect(page.getByRole('tabpanel', { name: 'Sin título 4', exact: true })).toBeVisible();

  await page.keyboard.press('Control+Shift+Tab');
  await expect(activeTab(page)).toHaveText('Sin título 3');

  await page.keyboard.press('Control+Tab');
  await expect(activeTab(page)).toHaveText('Sin título 4');

  await page.keyboard.press('Control+PageUp');
  await expect(activeTab(page)).toHaveText('Sin título 3');

  await page.keyboard.press('Control+PageDown');
  await expect(activeTab(page)).toHaveText('Sin título 4');

  await page.keyboard.press('Control+1');
  await expect(activeTab(page)).toHaveText('Sin título');

  await page.keyboard.press('Control+9');
  await expect(activeTab(page)).toHaveText('Sin título 4');

  await page.keyboard.press('Control+w');
  await expect(page.getByRole('tab')).toHaveCount(3);
  await expect(activeTab(page)).toHaveText('Sin título 3');

  // Keyboard navigation inside the tab list moves focus and selection together.
  await tab(page, 'Sin título').click();
  await expect(activeTab(page)).toHaveText('Sin título');
  await page.keyboard.press('ArrowRight');
  await expect(activeTab(page)).toHaveText('Sin título 2');
  await expect(tab(page, 'Sin título 2')).toBeFocused();
  await page.keyboard.press('End');
  await expect(activeTab(page)).toHaveText('Sin título 3');
  await expect(tab(page, 'Sin título 3')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(activeTab(page)).toHaveText('Sin título');
  await expect(tab(page, 'Sin título')).toBeFocused();
});

test('replaces the last closed tab, supports middle click and active-tab focus', async ({
  page,
}) => {
  await page.goto('/');

  await closeTabButton(page, 'Sin título').click();
  await expect(page.getByRole('tab')).toHaveCount(1);
  await expect(activeTab(page)).toHaveText('Sin título 2');
  await expect(tab(page, 'Sin título 2')).toBeFocused();

  await page.getByRole('button', { name: 'Nueva pestaña', exact: true }).click();
  await page.getByRole('button', { name: 'Nueva pestaña', exact: true }).click();
  await expect(page.getByRole('tab')).toHaveCount(3);
  await expect(activeTab(page)).toHaveText('Sin título 4');

  await tab(page, 'Sin título 3').click({ button: 'middle' });
  await expect(page.getByRole('tab')).toHaveCount(2);
  await expect(activeTab(page)).toHaveText('Sin título 4');

  await closeTabButton(page, 'Sin título 2').click();
  await expect(page.getByRole('tab')).toHaveCount(1);
  await expect(activeTab(page)).toHaveText('Sin título 4');
  await expect(tab(page, 'Sin título 4')).toBeFocused();
});

test('scrolls overflowing tabs horizontally and keeps the active tab visible', async ({ page }) => {
  await page.goto('/');
  await createTabsWithShortcut(page, 9);

  await expect(page.getByRole('tab')).toHaveCount(10);
  await expect(activeTab(page)).toHaveText('Sin título 10');

  const scroller = page.getByTestId('tab-scroll');
  const metrics = await scroller.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollLeft: element.scrollLeft,
    scrollWidth: element.scrollWidth,
  }));

  expect(metrics.scrollWidth).toBeGreaterThan(metrics.clientWidth);
  expect(metrics.scrollLeft).toBeGreaterThan(0);

  const activeBox = await activeTab(page).boundingBox();
  const scrollerBox = await scroller.boundingBox();
  expect(activeBox).not.toBeNull();
  expect(scrollerBox).not.toBeNull();
  if (activeBox && scrollerBox) {
    expect(activeBox.x).toBeGreaterThanOrEqual(scrollerBox.x - 1);
    expect(activeBox.x + activeBox.width).toBeLessThanOrEqual(
      scrollerBox.x + scrollerBox.width + 1,
    );
  }

  await page.keyboard.press('Control+1');
  await expect(activeTab(page)).toHaveText('Sin título');
  await expect
    .poll(async () => scroller.evaluate((element) => element.scrollLeft))
    .toBeLessThan(metrics.scrollLeft);
});

test('reorders tabs with a pointer drag', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nueva pestaña', exact: true }).click();
  await page.getByRole('button', { name: 'Nueva pestaña', exact: true }).click();
  await expect(page.getByRole('tab')).toHaveCount(3);

  const firstBox = await tab(page, 'Sin título').boundingBox();
  const thirdBox = await tab(page, 'Sin título 3').boundingBox();
  expect(firstBox).not.toBeNull();
  expect(thirdBox).not.toBeNull();

  if (firstBox && thirdBox) {
    const startX = firstBox.x + firstBox.width / 2;
    const endX = thirdBox.x + thirdBox.width - 8;
    const dragY = firstBox.y + firstBox.height / 2;

    await page.mouse.move(startX, dragY);
    await page.mouse.down();
    await page.mouse.move(endX, dragY, { steps: 12 });
    await page.mouse.up();
  }

  await expect(page.getByRole('tab')).toHaveText(['Sin título 2', 'Sin título 3', 'Sin título']);
  await expect(activeTab(page)).toHaveText('Sin título');
});

test('navigates menus with the keyboard and mouse', async ({ page }) => {
  await page.goto('/');

  const archivo = page.getByRole('menuitem', { name: 'Archivo' });
  await archivo.focus();
  await page.keyboard.press('ArrowDown');

  await expect(page.getByRole('menu', { name: 'Archivo' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Nueva pestaña' })).toBeFocused();
  await expect(page.getByRole('menuitem', { name: 'Abrir…' })).toBeEnabled();
  await expect(page.getByRole('menuitem', { name: 'Guardar', exact: true })).toBeEnabled();
  await expect(page.getByRole('menuitem', { name: 'Imprimir…' })).toBeEnabled();
  await expect(page.getByRole('menuitem', { name: 'Salir' })).toBeEnabled();

  await page.keyboard.press('End');
  await expect(page.getByRole('menuitem', { name: 'Salir' })).toBeFocused();

  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Nueva pestaña' })).toBeFocused();

  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('menu', { name: 'Editar' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Deshacer' })).toBeFocused();

  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('menu', { name: 'Ver' })).toBeVisible();
  await expect(page.getByRole('menuitemradio', { name: 'Tema del sistema' })).toBeFocused();

  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitemradio', { name: 'Tema oscuro' })).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('menu')).toHaveCount(0);

  const ver = page.getByRole('menuitem', { name: 'Ver' });
  await expect(ver).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitemradio', { name: 'Tema oscuro' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(page.getByRole('menuitemradio', { name: 'Ajuste de línea' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(ver).toBeFocused();

  await archivo.click();
  await page.getByRole('menuitem', { name: 'Nueva pestaña' }).click();
  await expect(page.getByRole('tab')).toHaveCount(2);
  await expect(activeTab(page)).toHaveText('Sin título 2');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(archivo).toBeFocused();

  await archivo.click();
  await expect(page.getByRole('menu', { name: 'Archivo' })).toBeVisible();
  await tab(page, 'Sin título').click();
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(activeTab(page)).toHaveText('Sin título');
});

test('captures file shortcuts, opens find and reports desktop-only commands in a toast', async ({
  page,
}) => {
  await page.goto('/');

  await page.evaluate(() => {
    window.addEventListener(
      'keydown',
      (event) => {
        document.documentElement.dataset.lastKey = event.key;
        document.documentElement.dataset.lastKeyPrevented = String(event.defaultPrevented);
      },
      true,
    );
  });

  await page.keyboard.press('Control+s');
  await expect(page.locator('html')).toHaveAttribute('data-last-key', 's');
  await expect(page.locator('html')).toHaveAttribute('data-last-key-prevented', 'true');
  await expect(page.getByRole('status')).toHaveText(
    'Esta función solo está disponible dentro de la aplicación de escritorio.',
  );

  await page.keyboard.press('Control+f');
  await expect(page.locator('html')).toHaveAttribute('data-last-key-prevented', 'true');
  const search = page.getByRole('search', { name: 'Buscar y reemplazar' });
  await expect(search).toBeVisible();
  await expect(search.getByRole('textbox', { name: 'Buscar' })).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(search).toHaveCount(0);
  await page.getByRole('status').waitFor({ state: 'detached', timeout: 5000 });

  // Editor-scoped shortcuts are not captured by the application shell.
  await page.keyboard.press('Control+z');
  await expect(page.locator('html')).toHaveAttribute('data-last-key', 'z');
  await expect(page.locator('html')).toHaveAttribute('data-last-key-prevented', 'false');
  await expect(page.getByRole('status')).toHaveCount(0);
});

test('opens Settings, switches themes and follows the system preference', async ({ page }) => {
  await page.goto('/');
  await page.emulateMedia({ colorScheme: 'light' });

  const settingsButton = page.getByRole('button', { name: 'Ajustes' });
  await settingsButton.click();

  const dialog = page.getByRole('dialog', { name: 'Ajustes' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Cerrar ajustes' })).toBeFocused();

  await dialog.getByRole('radio', { name: 'Oscuro' }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await dialog.getByRole('radio', { name: 'Claro' }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await dialog.getByRole('radio', { name: 'Sistema' }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(settingsButton).toBeFocused();

  await page.keyboard.press('Control+,');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Cerrar ajustes' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(settingsButton).toBeFocused();
});
