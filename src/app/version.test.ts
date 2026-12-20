import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { APP_NAME, APP_VERSION } from './version';

const root = process.cwd();

describe('release metadata', () => {
  it('keeps the app version aligned across the frontend, Tauri and Cargo metadata', () => {
    const packageJson = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
    const packageLock = JSON.parse(readFileSync(resolve(root, 'package-lock.json'), 'utf8'));
    const tauriConfig = JSON.parse(
      readFileSync(resolve(root, 'src-tauri/tauri.conf.json'), 'utf8'),
    );
    const cargoToml = readFileSync(resolve(root, 'src-tauri/Cargo.toml'), 'utf8');
    const cargoLock = readFileSync(resolve(root, 'src-tauri/Cargo.lock'), 'utf8');

    expect(APP_NAME).toBe('SuperNotas');
    expect(APP_VERSION).toBe('1.0.0');
    expect(packageJson.version).toBe(APP_VERSION);
    expect(packageLock.version).toBe(APP_VERSION);
    expect(packageLock.packages[''].version).toBe(APP_VERSION);
    expect(tauriConfig.version).toBe(APP_VERSION);
    expect(cargoToml).toMatch(new RegExp(`^version = "${APP_VERSION}"$`, 'm'));
    expect(cargoLock).toMatch(new RegExp(`name = "supernotas"\\nversion = "${APP_VERSION}"`));
  });

  it('configures the per-user NSIS installer, Spanish UI and embedded WebView2 bootstrapper', () => {
    const tauriConfig = JSON.parse(
      readFileSync(resolve(root, 'src-tauri/tauri.conf.json'), 'utf8'),
    );
    expect(tauriConfig.bundle.targets).toEqual(['nsis']);
    expect(tauriConfig.bundle.windows.webviewInstallMode).toEqual({
      type: 'embedBootstrapper',
      silent: true,
    });
    expect(tauriConfig.bundle.windows.nsis.installMode).toBe('currentUser');
    expect(tauriConfig.bundle.windows.nsis.languages).toEqual(['Spanish']);
    expect(tauriConfig.bundle.fileAssociations).toBeUndefined();

    const templatePath = resolve(root, 'src-tauri', tauriConfig.bundle.windows.nsis.template);
    const hooksPath = resolve(root, 'src-tauri', tauriConfig.bundle.windows.nsis.installerHooks);
    expect(existsSync(templatePath)).toBe(true);
    expect(existsSync(hooksPath)).toBe(true);

    const template = readFileSync(templatePath, 'utf8');
    expect(template).toContain('Page custom AssociateTxtPage AssociateTxtPageLeave');
    expect(template).toContain('/ASSOC');

    const hooks = readFileSync(hooksPath, 'utf8');
    expect(hooks).toContain('Asociar SuperNotas con archivos .txt');
    expect(hooks).toContain('OpenWithProgids');
    expect(hooks).toContain('RegisteredApplications');
    expect(hooks).toContain('NSIS_HOOK_POSTINSTALL');
    expect(hooks).toContain('NSIS_HOOK_POSTUNINSTALL');
  });

  it('ships custom application icons and favicon assets', () => {
    for (const icon of [
      'src-tauri/icons/icon.svg',
      'src-tauri/icons/icon.ico',
      'src-tauri/icons/icon.icns',
      'src-tauri/icons/icon.png',
      'src-tauri/icons/32x32.png',
      'src-tauri/icons/128x128.png',
      'src-tauri/icons/128x128@2x.png',
      'public/favicon.svg',
    ]) {
      expect(existsSync(resolve(root, icon))).toBe(true);
    }
    const sourceIcon = readFileSync(resolve(root, 'src-tauri/icons/icon.svg'), 'utf8');
    expect(sourceIcon).toContain('<linearGradient');
    expect(sourceIcon).toContain('<svg');
  });
});
