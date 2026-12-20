# SuperNotas

Bloc de notas para Windows 10 inspirado en el Bloc de notas de Windows 11: pestañas dentro de una sola ventana, sesión persistente sin diálogos al cerrar, atajos estándar, edición de texto plano y vista previa de Markdown.

El plan completo y las siete fases de desarrollo están en [`PLAN.md`](./PLAN.md).

## Estado actual

**Versión 1.0.0 — Fase 6 completada: acabados, QA y distribución.**

SuperNotas es un bloc de notas completo para Windows 10: pestañas con sesión persistente, cierre sin diálogos, archivos UTF-8/UTF-16/ANSI con CRLF/LF/CR, búsqueda y reemplazo, vista previa Markdown lado a lado con imágenes locales e impresión renderizada, Ajustes completos con restablecimiento, integración opcional con `.txt` en «Abrir con» y Aplicaciones predeterminadas, diálogo Acerca de e instalador NSIS por usuario con ejecutable portable. La guía de uso está en [`docs/user-guide.md`](./docs/user-guide.md).

El instalador `SuperNotas_1.0.0_x64-setup.exe` instala por usuario en `%LOCALAPPDATA%\SuperNotas` sin permisos de administrador e incluye el arranque de WebView2. Durante la instalación ofrece la casilla **Asociar SuperNotas con archivos .txt**: sin marcarla solo se añade a «Abrir con»; al marcarla se registra la asociación sin eliminar ni modificar el Bloc de notas clásico. El ejecutable portable `SuperNotas_1.0.0_portable.exe` funciona sin instalación y guarda los datos en `%LOCALAPPDATA%\com.supernotas.notepad\`.

Siguen pendientes las **tres comprobaciones interactivas** heredadas de la Fase 0 (redimensionado con ratón, arrastrar y soltar físico desde el Explorador y diálogo de impresión del sistema), aceptadas para quedar documentadas mientras la sesión de Windows estuvo bloqueada, más el arrastre con ratón físico de pestañas y del divisor de la vista previa para la QA final. El detalle de cada fase está en [`docs/phase-0-verification.md`](./docs/phase-0-verification.md), [`docs/phase-1-verification.md`](./docs/phase-1-verification.md), [`docs/phase-2-verification.md`](./docs/phase-2-verification.md), [`docs/phase-3-verification.md`](./docs/phase-3-verification.md), [`docs/phase-4-verification.md`](./docs/phase-4-verification.md), [`docs/phase-5-verification.md`](./docs/phase-5-verification.md) y [`docs/phase-6-verification.md`](./docs/phase-6-verification.md).

## Tecnologías

- **Tauri 2** con backend en Rust.
- **React 19 + TypeScript 6 + Vite 8** para la interfaz.
- **markdown-it**, **highlight.js**, **DOMPurify** y el plugin **opener** de Tauri para la vista previa Markdown segura.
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

## Distribución

```powershell
npm run release
```

El comando ejecuta la puerta de salida completa (`npm run check`, `npm run test:e2e`, `npm run tauri build`), compila el backend con remapeo de las rutas del equipo de compilación para que los binarios no incrusten datos del entorno de desarrollo, genera el ejecutable `src-tauri/target/release/supernotas.exe` y el instalador NSIS por usuario `src-tauri/target/release/bundle/nsis/SuperNotas_1.0.0_x64-setup.exe`, y los copia a `artifacts/` (ignorada por git); el ejecutable de `target/release` se copia como `SuperNotas_1.0.0_portable.exe` y funciona sin instalación. La entrega termina con `npm run audit:artifacts`, que falla si los binarios contienen rutas del equipo, el nombre de la cuenta o sourcemaps.

- **Instalador:** por usuario, en español, con arranque de WebView2 incluido y casilla opcional de asociación `.txt`. Registra la aplicación en «Abrir con» y en Aplicaciones predeterminadas sin tocar el Bloc de notas clásico.
- **Portable:** un único `.exe`; requiere WebView2 Runtime en el equipo y usa los mismos datos locales en `%LOCALAPPDATA%\com.supernotas.notepad\`.
- **Desinstalación:** elimina el programa, accesos directos y registros de integración; restaura la clase `.txt` anterior si seguía apuntando a SuperNotas y permite eliminar los datos de la aplicación.

## Scripts

| Script                    | Qué hace                                                                |
| ------------------------- | ----------------------------------------------------------------------- |
| `npm run dev`             | Solo frontend con Vite en `http://localhost:1420`                       |
| `npm run build`           | Comprueba tipos y genera el frontend en `dist/`                         |
| `npm run tauri dev`       | Ejecuta la aplicación de escritorio en desarrollo                       |
| `npm run tauri build`     | Compila la aplicación y sus instaladores                                |
| `npm run release`         | Puerta de salida completa, empaquetado y auditoría de privacidad        |
| `npm run audit:artifacts` | Escanea los binarios generados en busca de rutas o datos del equipo     |
| `npm run typecheck`       | `tsc --noEmit`                                                          |
| `npm run lint`            | ESLint con cero avisos permitidos                                       |
| `npm run format`          | Formatea con Prettier                                                   |
| `npm run format:check`    | Comprueba el formato sin modificar archivos                             |
| `npm test`                | Pruebas unitarias y de componentes con Vitest                           |
| `npm run test:e2e`        | Compila y ejecuta Playwright contra la vista previa de Vite usando Edge |
| `npm run test:rust`       | `cargo test` del backend                                                |
| `npm run check:rust`      | `cargo fmt --check`, `clippy -D warnings` y `cargo test`                |
| `npm run check`           | TypeScript, ESLint, Prettier, Vitest y todas las comprobaciones de Rust |

`npm run check` y los scripts de Rust necesitan `cargo` en el `PATH` de la terminal.

## Estructura

```text
supernotas/
  src/                    Frontend React
    app/                  Catálogo de comandos, definición de menús y atajos
    components/           Barra de título, pestañas, menús, diálogos, búsqueda, vista previa e iconos
    editor/               CodeMirror 6, búsqueda/reemplazo, portapapeles y estado del editor
    files/                Codificaciones, rutas, recientes y errores de archivo
    hooks/                Tema resuelto, estado de ventana y atajos de la app
    lib/                  Puente con APIs de Tauri y utilidades
    markdown/             Extensiones, URLs permitidas y renderizado saneado de Markdown
    preview/              Caché en memoria de imágenes locales de la vista previa
    session/              Tipos de sesión y ajustes, instantáneas y restauración
    state/                Estado de pestañas
    styles/               Tokens visuales y estilos globales
  tests/
    unit/                 Pruebas unitarias del frontend
    e2e/                  Pruebas Playwright
    setup.ts              Configuración de Vitest y Testing Library
  src-tauri/              Aplicación Tauri
    src/                  Backend Rust (archivos y códecs, imágenes locales, sesión y ajustes, instancia única, impresión, integración con Windows)
    capabilities/         Permisos de ventana y plugins
    icons/                Iconos de la aplicación y fuente SVG
    nsis/                 Plantilla NSIS e hooks de integración opcional con .txt
    tauri.conf.json       Configuración de ventana, CSP, versión y empaquetado
  docs/                   Decisiones, guía de uso y verificaciones técnicas
  PLAN.md                 Plan del proyecto y fases
```

## Documentación

- [`PLAN.md`](./PLAN.md): alcance, arquitectura, comportamiento y fases.
- [`docs/user-guide.md`](./docs/user-guide.md): guía de uso, instalación, atajos, ajustes, privacidad y solución de problemas.
- [`docs/phase-0-verification.md`](./docs/phase-0-verification.md): entorno, resultados de los spikes y decisiones tomadas.
- [`docs/phase-1-verification.md`](./docs/phase-1-verification.md): shell, pestañas, menús, atajos y comprobaciones de la Fase 1.
- [`docs/phase-2-verification.md`](./docs/phase-2-verification.md): editor, búsqueda y reemplazo, portapapeles, ajustes y comprobaciones de la Fase 2.
- [`docs/phase-3-verification.md`](./docs/phase-3-verification.md): archivos, codificaciones, recientes, arrastrar y soltar, impresión y comprobaciones de la Fase 3.
- [`docs/phase-4-verification.md`](./docs/phase-4-verification.md): sesión, borradores, cierre y recuperación, conflictos y comprobaciones de la Fase 4.
- [`docs/phase-5-verification.md`](./docs/phase-5-verification.md): vista previa Markdown, imágenes locales, seguridad de renderizado, ancho persistente e impresión de la Fase 5.
- [`docs/phase-6-verification.md`](./docs/phase-6-verification.md): acabados, accesibilidad, icono, instalador NSIS, portable y verificación de la versión 1.0.0.
