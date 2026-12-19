# SuperNotas

Bloc de notas para Windows 10 inspirado en el Bloc de notas de Windows 11: pestañas dentro de una sola ventana, sesión persistente sin diálogos al cerrar, atajos estándar, edición de texto plano y vista previa de Markdown.

El plan completo y las siete fases de desarrollo están en [`PLAN.md`](./PLAN.md).

## Estado actual

**Fase 4 — Sesión, cierre y recuperación.**

Cerrar la ventana con X o Alt+F4 ya no pregunta ni pierde nada: SuperNotas guarda la sesión y los borradores por pestaña en `%LOCALAPPDATA%\com.supernotas.notepad\` (escritura atómica, copia de respaldo y versión de esquema) y, al volver a abrir, restaura pestañas, orden, pestaña activa, texto, cursor, selección, scroll, zoom y estado de modificación. Las pestañas modificadas se pueden cerrar con Guardar / No guardar / Cancelar; cerrar la última cierra la ventana y una sesión sin pestañas vuelve a abrir una pestaña en blanco. También detecta archivos modificados fuera o desaparecidos, ofrece Sobrescribir / Guardar como… / Cancelar al guardar conflictos, reabre hasta 10 pestañas cerradas con `Ctrl+Shift+T` desde disco, permite elegir entre continuar la sesión o iniciar en blanco en Ajustes y recuerda tamaño, posición y estado maximizado de la ventana. La interfaz de Ajustes se completará y la vista previa de Markdown llegará en las fases siguientes.

Siguen pendientes las **tres comprobaciones interactivas** heredadas de la Fase 0 (redimensionado con ratón, arrastrar y soltar físico desde el Explorador y diálogo de impresión del sistema), aceptadas para quedar documentadas mientras la sesión de Windows estuvo bloqueada, más el arrastre de pestañas con ratón físico para la QA final. El detalle de cada fase está en [`docs/phase-0-verification.md`](./docs/phase-0-verification.md), [`docs/phase-1-verification.md`](./docs/phase-1-verification.md), [`docs/phase-2-verification.md`](./docs/phase-2-verification.md), [`docs/phase-3-verification.md`](./docs/phase-3-verification.md) y [`docs/phase-4-verification.md`](./docs/phase-4-verification.md).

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
    components/           Barra de título, pestañas, menús, diálogos, búsqueda e iconos
    editor/               CodeMirror 6, búsqueda/reemplazo, portapapeles y estado del editor
    files/                Codificaciones, rutas, recientes y errores de archivo
    hooks/                Tema resuelto, estado de ventana y atajos de la app
    lib/                  Puente con APIs de Tauri y utilidades
    session/              Tipos de sesión y ajustes, instantáneas y restauración
    state/                Estado de pestañas
    styles/               Tokens visuales y estilos globales
  tests/
    unit/                 Pruebas unitarias del frontend
    e2e/                  Pruebas Playwright
    setup.ts              Configuración de Vitest y Testing Library
  src-tauri/              Aplicación Tauri
    src/                  Backend Rust (archivos y códecs, sesión y ajustes, instancia única, impresión)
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
- [`docs/phase-2-verification.md`](./docs/phase-2-verification.md): editor, búsqueda y reemplazo, portapapeles, ajustes y comprobaciones de la Fase 2.
- [`docs/phase-3-verification.md`](./docs/phase-3-verification.md): archivos, codificaciones, recientes, arrastrar y soltar, impresión y comprobaciones de la Fase 3.
- [`docs/phase-4-verification.md`](./docs/phase-4-verification.md): sesión, borradores, cierre y recuperación, conflictos y comprobaciones de la Fase 4.
