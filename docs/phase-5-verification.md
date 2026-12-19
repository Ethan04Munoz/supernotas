# Fase 5 — Verificación de vista previa Markdown e impresión completa

Registro de lo construido y de las comprobaciones de la Fase 5 (vista previa Markdown de solo lectura, imágenes locales, seguridad de renderizado, ancho persistente y «Imprimir vista previa»). Se ejecutó en el equipo real con Windows 10 22H2 sin usar el ratón físico: toda la validación fue por código, con pruebas automáticas, Playwright y la ventana real de la aplicación controlada mediante WebView2 con depuración remota.

## Estado de la puerta de salida

La puerta de salida de la Fase 5 se cumple:

- **Solo extensiones Markdown:** la vista previa está disponible únicamente en `.md`, `.markdown` y `.mkd`. En el resto, el botón de la barra de menús y `Ctrl+Shift+V` quedan deshabilitados con una explicación, y al guardar como `.md` el botón se habilita al momento. Guardar como otro tipo cierra y deshabilita la vista previa de esa pestaña.
- **Panel derecho redimensionable:** editor y vista previa conviven lado a lado; el divisor admite arrastre con puntero y teclado (`Inicio`/`Fin`/flechas) entre el 25 % y el 75 %, con 50 % por defecto. El editor permanece visible y se reajusta; al ocultar la vista previa recupera todo el ancho. El ancho se persiste en Ajustes y el estado abierto/cerrado por pestaña en la sesión.
- **Actualización en vivo e independiente:** la vista previa se renderiza con un retardo de 160 ms (dentro del margen de 150–200 ms), tiene su propio contenedor con scroll independiente y solo convierte el texto del editor cuando la pestaña activa es Markdown y tiene la vista previa abierta.
- **GFM y seguridad:** se renderizan títulos, listas, tablas, tareas de solo lectura, citas, tachado, autollenlaces, enlaces y bloques de código resaltado. El HTML crudo está deshabilitado en `markdown-it`, el resultado pasa por DOMPurify, las imágenes remotas se sustituyen por un marcador sin emitir etiquetas `<img>` y los enlaces externos solo se abren mediante el plugin `opener` de Tauri si usan `http`, `https` o `mailto`; la ventana nunca navega.
- **Imágenes locales relativas:** se cargan mediante el comando Rust `read_local_image`, que valida ruta relativa, decodificación de porcentaje, extensión, firma del contenido y límite de 10 MB, y devuelve el contenido en base64. El frontend las muestra como `data:` mediante una caché en memoria y usa marcadores con texto alternativo si faltan o están bloqueadas.
- **Imprimir vista previa:** el elemento «Imprimir vista previa» de Archivo solo está habilitado con el panel abierto y reutiliza el contenedor de impresión en modo HTML renderizado, sin cambiar la impresión de texto plano con fuente configurada.

Siguen pendientes las **tres comprobaciones interactivas** heredadas de la Fase 0 (redimensionar con ratón real, arrastrar un archivo con el ratón físico desde el Explorador y el diálogo de impresión del sistema), ahora también el arrastre con ratón físico del divisor de la vista previa y de las pestañas para la QA final. El divisor se validó con eventos de puntero sintéticos en pruebas de componente y en la ventana real; el contenedor de impresión de la vista previa se validó con Playwright e IPC simulado para no abrir el diálogo del sistema durante la batería.

## Qué incluye la fase

### Rutas, URLs y renderizado Markdown

- `src/markdown/paths.ts` centraliza las extensiones permitidas (`md`, `markdown`, `mkd`) con comparación sin distinguir mayúsculas y el texto de explicación cuando la vista previa no está disponible.
- `src/markdown/urls.ts` valida enlaces externos permitidos (`http`, `https`, `mailto`) y clasifica las fuentes de imagen en locales, remotas (`http`, `https` o protocolo relativo) y bloqueadas (esquemas como `data:`, `javascript:` o `file:`, rutas absolutas y unidades de Windows).
- `src/markdown/render.ts` configura `markdown-it` con `html: false` y `linkify: true`, añade una regla principal para tareas GFM que genera casillas deshabilitadas de solo lectura con `aria-readonly="true"`, resalta bloques cercados con `highlight.js/lib/common` y escapa el código de lenguajes desconocidos. Los enlaces no externos pierden `href` y quedan marcados como bloqueados; las imágenes remotas, bloqueadas o pendientes se representan con marcadores textuales, mientras que las locales solo se convierten en `<img>` cuando la caché entrega un `data:image/...;base64,...` válido.
- El HTML final se sanea con DOMPurify con perfil HTML, etiquetas peligrosas prohibidas, atributo `style` prohibido y una expresión regular de URI que permite `http`, `https`, `mailto`, imágenes `data:` locales y valores relativos o sin esquema. Esta última parte conserva la alternativa de valores sin protocolo para que DOMPurify no elimine atributos legítimos como `rel` o `type` de los enlaces y las casillas.
- `src/components/MarkdownPreview.tsx` aplica el retardo de 160 ms, resuelve las imágenes locales de forma asíncrona por ruta de documento y fuente, informa del HTML renderizado para la impresión e intercepta clic y clic auxiliar en enlaces: solo los externos permitidos se abren fuera mediante `openExternalUrl`, y el resto nunca navega.

### Imágenes locales en Rust

- `src-tauri/src/images.rs` añade el comando `read_local_image(markdownPath, relativePath)` y la estructura `LocalImage { mime, size, base64 }`.
- Rechaza rutas vacías, con bytes nulos, con dos puntos (esquemas o unidades), rutas absolutas, UNC o con prefijo de unidad. Decodifica secuencias `%XX` y resuelve la ruta respecto a la carpeta del documento.
- Admite PNG, JPEG, GIF, WebP, BMP, AVIF y SVG, comprobando la firma real del contenido además de la extensión. AVIF exige la marca `ftyp` y SVG exige contenido de marcado SVG en la cabecera analizada.
- Limita el tamaño a 10 MB antes de leer, devuelve el contenido codificado en base64 y expone errores públicos con códigos `invalidImagePath`, `unsupportedImage`, `notFound` y `tooLarge`.
- `src/preview/imageCache.ts` mantiene una caché en memoria por documento y fuente para las imágenes ya cargadas, de modo que los rerenderizados de la vista previa no repiten la lectura.

### Integración en la aplicación y rendimiento

- `src/session/types.ts` incorpora `previewWidth` a `AppSettings` (0,25–0,75, 0,50 por defecto) y `previewOpen` opcional a `SessionTab`, con normalización y límites. `src-tauri/src/session.rs` añade `preview_width` con valor por defecto y `preview_open` con `#[serde(default)]` para leer ajustes y sesiones anteriores sin migración.
- `src/state/tabs.ts` guarda `previewOpen` en cada pestaña, lo reinicia al cargar un documento nuevo o guardar como un tipo que no sea Markdown y lo conserva al guardar como otro Markdown. `src/session/restore.ts` solo restaura la vista previa abierta en pestañas Markdown y `src/session/snapshot.ts` la incluye en la instantánea.
- `EditorPane` informa del documento activo al cambiar de pestaña, recargar una pestaña o montar el editor, y App mantiene el texto de vista previa asociado a la pestaña activa. Así la conversión a texto de CodeMirror ocurre en vivo solo cuando la pestaña activa es Markdown con vista previa abierta, sin penalizar la edición de documentos grandes en pestañas sin vista previa.
- `src/components/PreviewDivider.tsx` implementa el divisor accesible con `role="separator"`, valores ARIA entre 25 y 75, arrastre mediante eventos de puntero con captura en ventana, bloqueo de selección durante el arrastre y pasos de teclado de 5 puntos, además de `Inicio` y `Fin`.
- `src/App.tsx` integra el panel derecho, el estado de apertura por pestaña, el ancho persistente, los comandos `view.preview` y `file.printPreview`, la sincronización del HTML renderizado y el contenedor de impresión en modo texto o vista previa. `EditorPane` recibe el indicador de vista previa activa para emitir el documento activo solo cuando corresponde.
- `src/components/MenuBar.tsx` añade el botón de vista previa con estado pulsado, explicación cuando está deshabilitado y envoltorio de acciones; `src/app/commands.ts` y `src/app/menus.ts` registran `Vista previa de Markdown` (`Ctrl+Shift+V`) e `Imprimir vista previa`.
- `src/components/SettingsDialog.tsx` incorpora la sección «Vista previa de Markdown» con un control de rango de 25 % a 75 %, sincronizado con el ancho guardado.
- `src/styles/global.css` añade los estilos del botón, el divisor, el panel con scroll propio, la tipografía Markdown clara y oscura, tablas, tareas, bloques de código con resaltado, marcadores de imagen, estilos de impresión de la vista previa y el rango de Ajustes.
- `src/lib/platform.ts` expone `readLocalImage` y `openExternalUrl`; Tauri registra `tauri-plugin-opener` y el permiso `opener:allow-open-url`, y la CSP ya permitía imágenes `data:` locales sin habilitar orígenes remotos.

### Atajos y acciones nuevas

| Atajo / acción                             | Comportamiento en esta fase                                                              |
| ------------------------------------------ | ---------------------------------------------------------------------------------------- |
| `Ctrl+Shift+V`                             | Abre o cierra la vista previa de la pestaña Markdown activa; ignorado en el resto        |
| Botón de vista previa                      | Equivalente al atajo, deshabilitado con explicación fuera de `.md`, `.markdown` y `.mkd` |
| `Inicio` / `Fin` / flechas en el divisor   | Ajusta el ancho de la vista previa entre 25 % y 75 % con foco en el divisor              |
| Archivo → Imprimir vista previa            | Habilitado solo con la vista previa abierta; imprime el HTML renderizado                 |
| Ajustes → Vista previa de Markdown → Ancho | Ajusta y persiste el ancho entre 25 % y 75 %                                             |

## Comprobaciones automáticas

| Comprobación                                                                     | Resultado                                                                        |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `npm run typecheck`                                                              | Pasa                                                                             |
| `npm run lint`                                                                   | Pasa (0 avisos)                                                                  |
| `npm run format:check`                                                           | Pasa                                                                             |
| `npm test`                                                                       | 135 pruebas en 17 archivos                                                       |
| `npm run test:e2e`                                                               | 32 pruebas Playwright (10 de editor, 8 de shell, 8 de archivos y 6 de sesión)    |
| `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check`                      | Pasa                                                                             |
| `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` | Pasa                                                                             |
| `cargo test --manifest-path src-tauri/Cargo.toml`                                | 21 pruebas (9 de archivos, 6 de sesión, 3 de imágenes y 3 de argumentos/fuentes) |
| `npm run tauri build -- --no-bundle`                                             | Pasa; genera `src-tauri/target/release/supernotas.exe`                           |

Cobertura de las pruebas destacadas:

- **Unitarias de Markdown (`src/markdown/markdown.test.ts`, 9 pruebas):** extensiones permitidas, URLs externas y clasificación de imágenes; renderizado de GFM, tareas de solo lectura, resaltado de código, bloqueo de HTML crudo y enlaces peligrosos, marcadores y resolución de imágenes locales y saneamiento de extensiones.
- **Componentes de vista previa (`src/components/MarkdownPreview.test.tsx` y `PreviewDivider.test.tsx`, 8 pruebas):** retardo exacto de 160 ms, notificación del HTML, carga asíncrona de imágenes con marcador de ausente, apertura externa sin navegación, error al abrir enlace, semántica ARIA del divisor, teclado con límites, arrastre con puntero y clic no primario.
- **Integración de vista previa (`src/Preview.test.tsx`, 3 pruebas):** botón deshabilitado en texto plano y habilitado tras Guardar como Markdown, menú de impresión deshabilitado/habilitado y contenedor renderizado, actualización en vivo, ancho por teclado y en Ajustes con persistencia, estado por pestaña, restauración de sesión con ancho y vista previa abierta, imagen local y enlace externo seguro.
- **Sesión y pestañas:** normalización de `previewWidth` con límites y valores inválidos, instantánea con `previewOpen`, restauración solo en Markdown y compatibilidad con sesiones antiguas, alternancia de vista previa por pestaña y reinicio al guardar como no Markdown.
- **Puente de plataforma (`tests/unit/platform.test.ts`):** rechazo de `readLocalImage` fuera de Tauri, apertura de URLs permitidas y rechazo de protocolos no permitidos.
- **Rust (`src-tauri/src/images.rs` y `session.rs`):** lectura de PNG/SVG/AVIF con rutas percent-encoded, rechazo de rutas inseguras, esquemas, extensiones no admitidas, contenido falso, archivo ausente y más de 10 MB; deserialización de ajustes y pestañas antiguas sin campos de vista previa.
- **Playwright (`tests/e2e/files.spec.ts` y `session.spec.ts`):** vista previa lado a lado con GFM, tareas de solo lectura, imágenes locales, marcador de ausente y remota, bloqueo de `<img>` remoto, actualización en vivo, divisor con puntero y teclado entre 25 % y 75 %, enlace externo mediante `opener` simulado sin navegación, enlace relativo bloqueado, estado por pestaña, «Imprimir vista previa» con contenedor HTML, habilitación inmediata tras Guardar como `.md`, restauración de ancho y estado abierto/cerrado tras recargar y persistencia del cambio de ancho en Ajustes.
- Las 112 pruebas unitarias y 29 pruebas Playwright de las fases anteriores siguen pasando con las expectativas actualizadas.

## Verificación en la ventana real

Se compiló la aplicación de escritorio (`supernotas.exe`) y se ejecutó una batería nativa sobre la ventana real con WebView2 y depuración remota usando solo código (teclado y clics del DOM sintéticos, eventos de puntero de Playwright y lectura de archivos de sesión y ajustes), sin tocar el ratón físico. Se registraron **83 comprobaciones, todas correctas**, sin errores de consola. Los datos previos de la aplicación se respaldaron antes de la prueba y se restauraron al terminar; los archivos temporales se eliminaron.

Resultados observados:

- **Apertura de archivos y disponibilidad:** se abrieron `doc.md` y `plano.txt` como pestañas. En `plano.txt` el botón de vista previa estaba deshabilitado con la explicación de extensiones y `Ctrl+Shift+V` no mostró ningún panel. Al activar `doc.md`, el botón se habilitó y el elemento «Imprimir vista previa» de Archivo seguía deshabilitado con su explicación hasta abrir la vista previa.
- **Renderizado y seguridad:** `Ctrl+Shift+V` abrió el panel con `aria-pressed="true"`. Se comprobaron el título, la lista, las dos tareas (una marcada y otra pendiente, ambas deshabilitadas y de solo lectura), la tabla, la cita, el tachado, el resaltado de código, el enlace externo con `rel="noopener noreferrer"` y el enlace relativo sin `href` y marcado como bloqueado. No apareció ningún `<script>` ni `<iframe>`, no se ejecutó el código del HTML crudo, el texto crudo se mostró escapado y no se emitió ninguna etiqueta `<img>` remota; los marcadores de imagen ausente y remota mostraron sus textos esperados.
- **Imágenes locales reales:** el comando Rust cargó `imagenes/foto%20dos.png` (con espacio percent-encoded) y la vista previa mostró un `data:image/png;base64,...` idéntico al archivo temporal; la imagen decodificó con ancho natural 1. La imagen inexistente mostró «Imagen no disponible: falta» y la remota «Imagen remota no cargada: remota». Tras reiniciar el proceso, la imagen local volvió a cargarse mediante el comando Rust.
- **Editor visible y scroll independiente:** con la vista previa al 50 % el editor permaneció visible y se reajustó al ancho restante. El panel de vista previa tenía su propio desbordamiento; desplazarlo a 120 no cambió el scroll del editor (0), y desplazar el editor a 90 mantuvo el scroll de la vista previa en 120.
- **Actualización en vivo:** tras escribir `## Nuevo` al final del documento con el editor enfocado, la vista previa actualizó el nuevo encabezado de nivel 2.
- **Enlaces:** los atributos del enlace externo eran los esperados y el enlace relativo bloqueado, al pulsarlo, no cambió la URL de la aplicación ni la sacó de `http://tauri.localhost`. La apertura externa mediante `plugin:opener|open_url`, la interceptación del clic y la garantía de no navegación se cubren con Playwright e IPC simulado, evitando lanzar un navegador del sistema durante la batería nativa.
- **Impresión:** con la vista previa abierta, «Imprimir vista previa» apareció habilitado en el menú Archivo y se cerró el menú con Escape; el contenedor `print-document-preview` con el HTML renderizado y su título/salto de línea se verificó en Playwright con `print_main_window` simulado para no abrir el diálogo del sistema.
- **Divisor y ancho:** con el foco en el divisor, `Inicio` fijó 25 % y el estilo del panel; `Izquierda` permaneció en 25 %; `Derecha` pasó a 30 %; `Fin` fijó 75 %; `Izquierda` bajó a 70 %. Un arrastre de puntero sintético hacia la derecha redujo el valor dentro de 25–75 y mantuvo coherentes el valor ARIA y el ancho del panel.
- **Ajustes, sesión y reinicio:** el rango de Ajustes tenía límites 25 y 75, coincidía con el valor actual del divisor y al cambiarlo a 60 % actualizó el panel y el texto «60 %». `settings.json` guardó `previewWidth: 0.6`; al cerrar la ventana, `session.json` guardó las dos pestañas con `previewOpen: true` para `doc.md`, `false` para `plano.txt`, la pestaña activa `doc.md`, el estado modificado y el borrador con `## Nuevo`. Al relanzar, se restauraron ambas pestañas, la vista previa abierta al 60 %, el encabezado `Nuevo` y la imagen local. Al ocultar la vista previa con el botón, el editor recuperó el ancho completo y la sesión persistió `previewOpen: false`; un segundo reinicio arrancó con la vista previa cerrada y, al abrirla de nuevo, conservó el ancho del 60 % desde Ajustes.

## Incidencias y decisiones resueltas durante la fase

- DOMPurify 3.5 aplica la expresión regular de URI también a atributos que no son URI cuando se proporciona una expresión personalizada. La primera versión solo admitía esquemas y valores `data:image`, lo que eliminaba `rel` de los enlaces y `type` de las casillas. Se corrigió conservando la alternativa de valores sin esquema de la expresión predeterminada, y las pruebas cubren tanto los atributos legítimos como el bloqueo de `javascript:` y `data:` en enlaces.
- El renderizador de imágenes locales no añade una fuente a la lista de pendientes cuando ya tiene un resultado de imagen ausente, evitando solicitudes repetidas; la caché de módulo conserva las imágenes ya cargadas y el estado por componente evita recargar las ausentes durante la misma vista.
- El ancho de la vista previa se formatea con dos decimales al pasarlo a porcentaje CSS para evitar valores como `55.00000000000001%` procedentes de la aritmética de punto flotante.
- Para cumplir las reglas de efectos de React sin estados sincrónicos innecesarios, el texto de vista previa se asocia a la pestaña activa y `EditorPane` notifica el documento activo al cambiar de pestaña, recargar o montar; la edición en vivo sigue llegando por el callback de cambios del documento.
- Las pruebas Rust de imágenes rechazan cualquier ruta relativa con dos puntos para cubrir a la vez esquemas URL y unidades de Windows antes de consultar el sistema de archivos.

## Notas para las siguientes fases

- La Fase 6 completará el resto de Ajustes (restablecer), el diálogo Acerca de, la integración con `.txt`, la accesibilidad y pulido visual, el icono y la matriz de distribución NSIS/portable.
- La comprobación del diálogo de impresión del sistema con la vista previa abierta sigue pendiente de la QA interactiva, igual que las comprobaciones con ratón físico heredadas de la Fase 0.
