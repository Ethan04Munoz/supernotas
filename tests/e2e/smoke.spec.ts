import { expect, test } from '@playwright/test';

test('renders the phase 0 validation shell in browser mode', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Fase 0 · Base de SuperNotas' })).toBeVisible();
  await expect(page.getByTestId('runtime-chip')).toContainText('Modo navegador (sin Tauri)');
  await expect(page.getByTestId('open-dialog-button')).toBeDisabled();
  await expect(page.getByTestId('save-dialog-button')).toBeDisabled();
  await expect(page.getByTestId('print-button')).toBeDisabled();
  await expect(page.getByTestId('drop-zone')).toBeVisible();
  await expect(page.locator('.resize-handle')).toHaveCount(8);

  await page.getByRole('button', { name: 'Oscuro' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.getByRole('button', { name: 'Claro' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});
