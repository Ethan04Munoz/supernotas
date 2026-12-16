import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from './App';

describe('App in browser fallback mode', () => {
  it('renders the phase 0 validation shell with native actions disabled', async () => {
    render(<App />);

    expect(
      screen.getByRole('heading', { name: 'Fase 0 · Base de SuperNotas' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('runtime-chip')).toHaveTextContent('Modo navegador (sin Tauri)');
    expect(screen.getByTestId('open-dialog-button')).toBeDisabled();
    expect(screen.getByTestId('save-dialog-button')).toBeDisabled();
    expect(screen.getByTestId('print-button')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Minimizar' })).toBeDisabled();
    expect(screen.getByTestId('drop-zone')).toHaveTextContent('Arrastra archivos aquí');

    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('light');
    });
  });

  it('switches between light and dark themes', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Oscuro' }));

    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('dark');
    });
    expect(screen.getByRole('button', { name: 'Oscuro' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Claro' }));

    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('light');
    });
  });
});
