# SuperNotas

Bloc de notas para Windows 10 inspirado en el Bloc de notas de Windows 11: pestañas dentro de una sola ventana, sesión persistente sin diálogos al cerrar, atajos estándar, edición de texto plano y vista previa de Markdown.

El plan completo y las siete fases de desarrollo están en [`PLAN.md`](./PLAN.md).

## Estado actual

**Fase 5 — Vista previa Markdown e impresión completa.**

Los archivos `.md`, `.markdown` y `.mkd` muestran una vista previa de solo lectura junto al editor, activable con el botón de la barra de menús o `Ctrl+Shift+V`; en el resto de extensiones queda deshabilitada con explicación y se habilita al momento al guardar como Markdown. El panel derecho tiene divisor arrastrable o controlable por teclado entre el 25 % y el 75 % (50 % por defecto), actualización en vivo con retardo de 160 ms, scroll independiente, estado abierto/cerrado por pestaña en la sesión y ancho persistente en Ajustes. Renderiza tablas, tareas de solo lectura, tachado, citas, autollenlaces, enlaces y código resaltado con `markdown-it`, `highlight.js` y DOMPurify; el HTML crudo está deshabilitado, las imágenes remotas se bloquean con un marcador y los enlaces externos solo se abren mediante el plugin `opener` si son `http`, `https` o `mailto`, sin navegar la ventana. Las imágenes locales relativas se cargan con validación de ruta, tipo, firma y límite de 10 MB en Rust, con caché en memoria y marcador si faltan. Con la vista previa abierta, Archivo ofrece «Imprimir vista previa» reutilizando el contenedor de impresión HTML.

Siguen pendientes las **tres comprobaciones interactivas** heredadas de la Fase 0 (redimensionado con ratón, arrastrar y soltar físico desde el Explorador y diálogo de impresión del sistema), aceptadas para quedar documentadas mientras la sesión de Windows estuvo bloqueada, más el arrastre con ratón físico de pestañas y del divisor de la vista previa para la QA final. La Fase 6 completará el resto de Ajustes (restablecer), el diálogo Acerca de y la distribución NSIS/portable. El detalle de cada fase está en [`docs/phase-0-verification.md`](./docs/phase-0-verification.md), [`docs/phase-1-verification.md`](./docs/phase-1-verification.md), [`docs/phase-2-verification.md`](./docs/phase-2-verification.md), [`docs/phase-3-verification.md`](./docs/phase-3-verification.md), [`docs/phase-4-verification.md`](./docs/phase-4-verification.md) y [`docs/phase-5-verification.md`](./docs/phase-5-verification.md).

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
    src/                  Backend Rust (archivos y códecs, imágenes locales, sesión y ajustes, instancia única, impresión)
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
- [`docs/phase-5-verification.md`](./docs/phase-5-verification.md): vista previa Markdown, imágenes locales, seguridad de renderizado, ancho persistente e impresión de la Fase 5.
