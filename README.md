# SuperNotas

Bloc de notas para Windows 10 inspirado en el Bloc de notas de Windows 11: pestañas dentro de una sola ventana, sesión persistente sin diálogos al cerrar, atajos estándar, edición de texto plano y vista previa de Markdown.

El plan completo y las siete fases de desarrollo están en [`PLAN.md`](./PLAN.md).

## Estado actual

**Fase 1 — Shell visual, pestañas y menús.**

La ventana ya integra la barra de título con pestañas, los menús Archivo, Editar y Ver, el modal de Ajustes con tema claro, oscuro o del sistema, el catálogo central de comandos y atajos y el estado de pestañas con sus pruebas. El panel central muestra todavía un marcador hasta que llegue el editor en la Fase 2.

Siguen pendientes las **tres comprobaciones interactivas** heredadas de la Fase 0 (redimensionado con ratón, arrastrar y soltar real desde el Explorador y diálogo de impresión), aceptadas para quedar documentadas mientras la sesión de Windows estuvo bloqueada. El detalle de cada fase está en [`docs/phase-0-verification.md`](./docs/phase-0-verification.md) y [`docs/phase-1-verification.md`](./docs/phase-1-verification.md).

## Tecnologías

- **Tauri 2** con backend en Rust.
- **React 19 + TypeScript 6 + Vite 8** para la interfaz.
- **Vitest + Testing Library** para pruebas unitarias y de componentes.
- **Playwright** para pruebas de interfaz en navegador.
- **ESLint 10 + Prettier 3**, `rustfmt` y `clippy`.

## Requisitos en Windows 10

- Windows 10 22H2 x64.
- Node.js 24 y npm 11.
- Rust estable con toolchain `x86_64-pc-windows-msvc` y los componentes `rustfmt` y `clippy`:

  ```powershell
  winget install Rustlang.Rustup
  rustup default stable-msvc
  rustup component add rustfmt clippy
  ```

- Visual Studio Build Tools con la carga de trabajo de C++ (en este equipo ya está instalado).
- WebView2 Runtime (incluido con Microsoft Edge en Windows 10 actualizado).

Después de instalar Rust, abre una terminal nueva para que `cargo` esté disponible en `PATH`.

## Puesta en marcha

```powershell
npm install
npm run tauri dev
```

La primera compilación de Rust tarda varios minutos; las siguientes son incrementales.

## Scripts

| Script                 | Qué hace                                                                |
| ---------------------- | ----------------------------------------------------------------------- |
| `npm run dev`          | Solo frontend con Vite en `http://localhost:1420`                       |
| `npm run build`        | Comprueba tipos y genera el frontend en `dist/`                         |
| `npm run tauri dev`    | Ejecuta la aplicación de escritorio en desarrollo                       |
| `npm run tauri build`  | Compila la aplicación y sus instaladores                                |
| `npm run typecheck`    | `tsc --noEmit`                                                          |
| `npm run lint`         | ESLint con cero avisos permitidos                                       |
| `npm run format`       | Formatea con Prettier                                                   |
| `npm run format:check` | Comprueba el formato sin modificar archivos                             |
| `npm test`             | Pruebas unitarias y de componentes con Vitest                           |
| `npm run test:e2e`     | Compila y ejecuta Playwright contra la vista previa de Vite usando Edge |
| `npm run test:rust`    | `cargo test` del backend                                                |
| `npm run check:rust`   | `cargo fmt --check`, `clippy -D warnings` y `cargo test`                |
| `npm run check`        | TypeScript, ESLint, Prettier, Vitest y todas las comprobaciones de Rust |

`npm run check` y los scripts de Rust necesitan `cargo` en el `PATH` de la terminal.

## Estructura

```text
supernotas/
  src/                    Frontend React
    app/                  Catálogo de comandos, definición de menús y atajos
    components/           Barra de título, pestañas, menús, diálogos e iconos
    hooks/                Tema resuelto, estado de ventana y atajos de la app
    lib/                  Puente con APIs de Tauri y utilidades
    state/                Estado de pestañas
    styles/               Tokens visuales y estilos globales
  tests/
    unit/                 Pruebas unitarias del frontend
    e2e/                  Pruebas Playwright
    setup.ts              Configuración de Vitest y Testing Library
  src-tauri/              Aplicación Tauri
    src/                  Backend Rust (comandos, instancia única, impresión)
    capabilities/         Permisos de ventana y plugins
    icons/                Iconos de la aplicación
    tauri.conf.json       Configuración de ventana, CSP y empaquetado
  docs/                   Decisiones y verificaciones técnicas
  PLAN.md                 Plan del proyecto y fases
```

## Documentación

- [`PLAN.md`](./PLAN.md): alcance, arquitectura, comportamiento y fases.
- [`docs/phase-0-verification.md`](./docs/phase-0-verification.md): entorno, resultados de los spikes y decisiones tomadas.
- [`docs/phase-1-verification.md`](./docs/phase-1-verification.md): shell, pestañas, menús, atajos y comprobaciones de la Fase 1.
