import { expect, test, type Page } from '@playwright/test';

async function unnamedControls(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const selector = [
      'button',
      'input',
      'select',
      'textarea',
      'a[href]',
      '[role="separator"]',
      '[role="tab"]',
      '[role="menuitem"]',
      '[role="textbox"]',
      '[role="checkbox"]',
      '[role="radio"]',
      '[role="slider"]',
    ].join(',');
    const elements = Array.from(document.querySelectorAll<HTMLElement>(selector));
    return elements
      .filter((element) => {
        const style = getComputedStyle(element);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        if (element.getAttribute('aria-hidden') === 'true') return false;
        if (element.getAttribute('aria-label')?.trim()) return false;
        const labelledBy = element.getAttribute('aria-labelledby');
        if (labelledBy) {
          const label = document.getElementById(labelledBy);
          if (label?.textContent?.trim()) return false;
        }
        if (element.id) {
          const label = document.querySelector(`label[for="${CSS.escape(element.id)}"]`);
          if (label?.textContent?.trim()) return false;
        }
        if (element.closest('label')?.textContent?.trim()) return false;
        if (element.textContent?.trim()) return false;
        return true;
      })
      .map((element) => element.outerHTML.replace(/\s+/g, ' ').slice(0, 140));
  });
}

test('provides accessible names for controls across the shell, Settings and About dialogs', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('textbox', { name: 'Editor de texto' })).toBeVisible();
  expect(await unnamedControls(page)).toEqual([]);

  const settingsButton = page.getByRole('button', { name: 'Ajustes', exact: true });
  await settingsButton.focus();
  await page.keyboard.press('Enter');
  const settings = page.getByRole('dialog', { name: 'Ajustes' });
  await expect(settings).toBeVisible();
  await expect(settings.getByRole('button', { name: 'Cerrar ajustes' })).toBeFocused();
  expect(await unnamedControls(page)).toEqual([]);

  await page.keyboard.press('Escape');
  await expect(settings).toHaveCount(0);
  await expect(settingsButton).toBeFocused();

  await page.getByRole('menuitem', { name: 'Archivo' }).click();
  await page
    .getByRole('menu', { name: 'Archivo' })
    .getByRole('menuitem', { name: 'Acerca de SuperNotas' })
    .click();
  const about = page.getByRole('dialog', { name: 'Acerca de SuperNotas' });
  await expect(about).toBeVisible();
  await expect(about.getByRole('button', { name: 'Cerrar Acerca de' })).toBeFocused();
  expect(await unnamedControls(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(about).toHaveCount(0);
});
