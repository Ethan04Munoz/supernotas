# Fase 1 — Verificación del shell

Registro de lo construido y de las comprobaciones de la Fase 1 (shell visual, pestañas y menús). Se ejecutó en el equipo real con Windows 10 22H2 sin usar el ratón físico: toda la validación fue por código, con pruebas automáticas y con la ventana real de la aplicación controlada mediante WebView2 con depuración remota.

## Estado de la puerta de salida

La puerta de salida de la Fase 1 se cumple:

- Todas las interacciones de pestañas y ventana están implementadas y cubiertas por pruebas unitarias, de componente y Playwright; en la ventana real se comprobaron por código la creación, el cierre y la activación de pestañas, los menús, el modal de Ajustes y el cambio de tema.
- Los atajos de la carcasa se capturan en fase de captura sobre `window` y anulan la acción por defecto antes de que WebView2 pueda reaccionar, incluidos los atajos reservados para fases futuras.

Siguen pendientes las tres comprobaciones interactivas heredadas de la Fase 0 (redimensionar con ratón real, arrastrar un archivo desde el Explorador y el diálogo de impresión), aceptadas entonces mientras la sesión de Windows estuvo bloqueada. Se añade una cuarta para la QA final: arrastrar pestañas con el ratón físico.

## Qué incluye la fase

### Tokens y temas

- Tokens de color, tipografía, radios, sombras y alturas en `src/styles/global.css` para tema claro y oscuro (`:root` y `:root[data-theme='dark']`).
- Tema `system` (por defecto), `light` y `dark`; `useResolvedTheme` sigue `prefers-color-scheme` en vivo y deja de seguirlo al elegir un tema manual.
- El tema se aplica en `document.documentElement.dataset.theme`.

### Barra de título y pestañas

- `TitleBar` integra el icono de la app, la tira de pestañas y los controles nativos de ventana sobre una barra sin marco nativo.
- `TabStrip` incluye: pestañas «Sin título» / «Sin título N», pestaña activa con relieve, botón `+`, cierre con botón y con clic central, indicador de cambios sin guardar (punto que se convierte en aspa al pasar el cursor o al enfocar), arrastre con puntero para reordenar, desplazamiento horizontal con rueda y auto-scroll de la pestaña activa, y navegación por teclado con flechas, Inicio y Fin.
- `WindowControls` dibuja Minimizar, Maximizar/Restaurar y Cerrar; `useMaximizedWindow` sincroniza el estado maximizado con `onResized` e `isMaximized`.
- `ResizeHandles` mantiene las ocho zonas de redimensionado de la Fase 0.

### Menús, comandos y atajos

- `src/app/commands.ts`: catálogo central de comandos con etiqueta, ámbito (`app` o `editor`), atajos, fase en la que estarán disponibles y si son conmutables. Los comandos de fases futuras aparecen deshabilitados en los menús con la indicación «Disponible en la Fase N».
- `src/app/menus.ts`: definición declarativa de los menús Archivo, Editar y Ver.
- `src/app/shortcuts.ts`: análisis y formato de atajos, coincidencia exacta de modificadores y creación de vínculos solo para comandos de ámbito `app`.
- `MenuBar`: navegación completa con teclado (flechas, Inicio, Fin, Intro, Espacio, Escape, Tab) y con puntero (apertura, cambio entre menús al pasar por encima, cierre al hacer clic fuera); roles ARIA `menubar`, `menu`, `menuitem` y `menuitemradio`, con `aria-keyshortcuts`.
- `useAppShortcuts`: escucha en fase de captura, llama a `preventDefault()` y `stopPropagation()` siempre que reconoce un atajo (también con el modal abierto) y no actúa mientras se compone texto. Los atajos de ámbito `editor` se dejan para CodeMirror en la Fase 2.
- Los comandos aún no implementados responden con un aviso temporal (`Toast`) que indica la fase en la que llegarán.
- `Ctrl+Alt+...`, `Meta` y eventos en composición se ignoran.

### Ajustes

- `SettingsDialog` es un modal accesible (`role="dialog"`, `aria-modal`, título asociado) con foco inicial en el botón de cerrar, trampa de foco con Tab y Mayús+Tab, cierre con Escape, clic en el fondo o botón Cerrar, y restauración del foco al elemento que lo abrió.
- Incluye el selector segmentado de tema (Sistema, Claro, Oscuro), que se aplica al instante, y una nota sobre los ajustes que llegarán en fases posteriores.

### Estado de pestañas

- `src/state/tabs.ts`: reducer puro con las acciones `new-tab`, `close-tab`, `close-active-tab`, `activate-tab`, `next-tab`, `previous-tab`, `select-tab`, `select-last-tab`, `move-tab` y `set-tab-dirty`.
- Al cerrar la pestaña activa se selecciona la siguiente a la derecha o, si no la hay, la de la izquierda. En esta fase, cerrar la última pestaña deja una nueva en blanco; la Fase 4 sustituirá ese comportamiento por el cierre de la ventana y la restauración de sesión.

### Atajos activos en esta fase

| Atajo                                        | Acción                            |
| -------------------------------------------- | --------------------------------- |
| `Ctrl+N`, `Ctrl+T`                           | Nueva pestaña                     |
| `Ctrl+W`                                     | Cerrar pestaña activa             |
| `Ctrl+Tab`, `Ctrl+PageDown`                  | Pestaña siguiente (con envoltura) |
| `Ctrl+Shift+Tab`, `Ctrl+PageUp`              | Pestaña anterior (con envoltura)  |
| `Ctrl+1` … `Ctrl+8`                          | Ir a la pestaña N                 |
| `Ctrl+9`                                     | Ir a la última pestaña            |
| `Ctrl+,`                                     | Abrir Ajustes                     |
| `Alt+F4`                                     | Cerrar la ventana                 |
| `Ctrl+O`, `Ctrl+S`, `Ctrl+Shift+S`, `Ctrl+P` | Reservados (aviso de Fase 3)      |
| `Ctrl+F`, `Ctrl+H`, `F3`, `Shift+F3`         | Reservados (aviso de Fase 2)      |

`Ctrl+Z`, `Ctrl+Y`, `Ctrl+X`, `Ctrl+C`, `Ctrl+V`, `Ctrl+A` y `Supr` están declarados como comandos de ámbito `editor` y no se capturan en la carcasa.

## Comprobaciones automáticas

| Comprobación                                                                     | Resultado                                                                     |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `npm run typecheck`                                                              | Pasa                                                                          |
| `npm run lint`                                                                   | Pasa (0 avisos)                                                               |
| `npm run format:check`                                                           | Pasa                                                                          |
| `npm test`                                                                       | 35 pruebas en 5 archivos: `shortcuts`, `tabs`, `TabStrip`, `App` y `platform` |
| `npm run test:e2e`                                                               | 8 pruebas Playwright contra la vista previa con Edge en modo headless         |
| `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check`                      | Pasa                                                                          |
| `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` | Pasa                                                                          |
| `cargo test --manifest-path src-tauri/Cargo.toml`                                | 2 pruebas                                                                     |
| `npm run tauri build -- --no-bundle`                                             | Pasa; genera `src-tauri/target/release/supernotas.exe`                        |

Cobertura de las pruebas destacadas:

- **Unitarias de atajos:** análisis, formato de interfaz y ARIA, coincidencia exacta de modificadores, rechazo de eventos en composición y `Meta`, ausencia de atajos duplicados en el catálogo y de referencias rotas en los menús.
- **Unitarias de pestañas:** creación numerada, activación, cierre de la activa y de la inactiva, creación de una nueva al cerrar la última, ciclo con envoltura, selección por índice y última, reordenación por índice de inserción con límites e indicador de modificación por pestaña.
- **Componente `TabStrip`:** semántica de pestañas, indicador de cambios, clic, clic central, teclado y arrastre por puntero con umbral y reordenación.
- **Componente `App`:** comandos por botón y por atajo, `defaultPrevented`, menús con teclado y puntero, modal de Ajustes con trampa de foco y restauración, avisos de comandos pendientes con su temporizador, y tema del sistema con seguimiento en vivo.
- **Playwright:** shell completo, pestañas y atajos, cierre de la última pestaña y clic central, desbordamiento horizontal con desplazamiento automático de la activa, arrastre de pestañas con puntero, menús con teclado y puntero, atajos reservados con `defaultPrevented` y modal de Ajustes con temas y preferencia del sistema. Se comprueba que la consola quede sin errores.

## Verificación en la ventana real

Se compiló la aplicación de escritorio (`supernotas.exe`) y se lanzó con depuración remota de WebView2, **solo durante la prueba**, para inspeccionar y accionar la interfaz mediante el protocolo CDP sin tocar el ratón físico. Las acciones se ejecutaron con clics del DOM y eventos de teclado sintéticos dentro de la propia página.

Resultados observados:

- La ventana se abre visible, no minimizada, con título `SuperNotas`, contenido de 980×680 (exterior 996×688) y `__TAURI_INTERNALS__` presente.
- El shell muestra una pestaña «Sin título», el panel asociado, los menús Archivo, Editar y Ver, los tres controles de ventana y las ocho zonas de redimensionado, con el tema claro resuelto al arrancar.
- Clic en `+`: pasa a haber dos pestañas con «Sin título 2» activa y el panel la refleja.
- Evento `Ctrl+N`: añade «Sin título 3» como activa. Evento `Ctrl+W`: vuelve a dos pestañas con «Sin título 2» activa.
- Menú Archivo abierto: se listan los siete comandos con sus atajos; «Nueva pestaña», «Cerrar pestaña» y «Salir» habilitados y «Abrir…», «Guardar», «Guardar como…» e «Imprimir…» deshabilitados.
- Menú Ver abierto y clic en «Tema oscuro»: `data-theme="dark"` y el menú se cierra. Captura revisada sin defectos visuales.
- `Ctrl+,`: abre el diálogo Ajustes con «Oscuro» marcado; clic en «Claro» cambia el tema a claro al instante. Con la animación terminada, el diálogo es opaco (`opacity: 1`, fondo `rgb(243, 243, 243)`).
- Escape cierra el diálogo (la restauración del foco al botón de Ajustes está cubierta por las pruebas de componente y Playwright).
- `Ctrl+S`: muestra el aviso ««Guardar» estará disponible en la Fase 3.».
- Sin errores de consola durante toda la sesión.

## Incidencias resueltas durante la fase

- La trampa de foco del modal ordenaba los elementos por selector CSS, lo que situaba los radios ocultos al final; ahora filtra `tabIndex >= 0` y los ordena en orden del documento, de modo que el último elemento enfocable real es el botón «Cerrar» del pie.
- La página no declaraba icono y el navegador pedía `/favicon.ico` (404 en consola). Se añadió `public/favicon.svg` y su `<link rel="icon">`.
- Las pruebas Playwright usan coincidencia exacta de nombres accesibles porque «Sin título» es prefijo de «Sin título 2» y «Cerrar» lo es de «Cerrar Sin título».

## Notas para las siguientes fases

- El editor de la Fase 2 sustituirá el marcador central del panel por CodeMirror con un `EditorState` por pestaña y conectará `set-tab-dirty` con el estado real del documento.
- Los comandos de la Fase 2 y 3 ya están catalogados con su atajo; bastará cambiar su ámbito, implementarlos y habilitarlos en `App`.
- El aviso de comandos pendientes y los textos «Fase N» de los menús desaparecerán cuando todas las fases estén implementadas.
- `src/App.tsx` concentra todavía el cambio de comandos por `switch`; si crece en la Fase 2 convendrá extraer un despachador por ámbito.
