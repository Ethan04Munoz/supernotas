# Fase 2 — Verificación del editor

Registro de lo construido y de las comprobaciones de la Fase 2 (editor y edición). Se ejecutó en el equipo real con Windows 10 22H2 sin usar el ratón físico: toda la validación fue por código, con pruebas automáticas y con la ventana real de la aplicación controlada mediante WebView2 con depuración remota.

## Estado de la puerta de salida

La puerta de salida de la Fase 2 se cumple:

- Cambiar de pestaña conserva el documento, el cursor, la selección, el historial de deshacer/rehacer, el desplazamiento y el estado de modificación; se comprobó con pruebas de componente, Playwright y en la ventana real.
- Buscar, reemplazar y todos los atajos de edición funcionan sin interferencias de WebView2; se comprobaron por código en la ventana real con el portapapeles nativo real y con un documento de 5 MB.
- Un documento de 5 MB (52 429 líneas, 5 242 900 caracteres) se pegó y se editó con tiempos muy por debajo del presupuesto de fluidez.

Siguen pendientes las **tres comprobaciones interactivas** heredadas de la Fase 0 (redimensionar con ratón real, arrastrar un archivo desde el Explorador y el diálogo de impresión) y la de arrastrar pestañas con ratón físico añadida para la QA final.

## Qué incluye la fase

### Editor CodeMirror 6 por pestaña

- Una única vista de CodeMirror (`EditorView`) y un `EditorState` por pestaña en `src/editor/EditorPane.tsx`. Al cambiar de pestaña se guarda el estado anterior, su selección, su historial y su posición de desplazamiento, y se instala el estado de la pestaña activa con `view.setState`.
- Cada pestaña conserva su documento, cursor, selección, historial de deshacer/rehacer y línea base para calcular el estado modificado. El punto de la pestaña se sincroniza con `set-tab-dirty` cuando el documento difiere de la línea base.
- Ajuste de línea activado por defecto, números de línea desactivados por defecto y zoom independiente por pestaña (50–300 %, pasos de 10, 100 % inicial) combinado con la fuente y el tamaño globales.
- `Tab` inserta una tabulación literal (`\t`) y `Shift+Tab` se consume sin modificar el texto; `Enter` inserta un salto de línea sin autoindentación; no hay autocierre de paréntesis, comillas ni corchetes.
- Edición con los atajos estándar: `Ctrl+Z`/`Ctrl+Y`, `Ctrl+Shift+Z` para rehacer, `Ctrl+A`, `Ctrl+C`, `Ctrl+X`, `Ctrl+V` y `Supr`/`Retroceso`.

### Buscar y reemplazar

- Lógica pura en `src/editor/search.ts`: búsqueda literal con opciones de mayúsculas y minúsculas y palabra completa, cálculo de siguiente/anterior coincidencia con o sin envoltura, y reemplazo individual o de todas las coincidencias.
- Panel propio `FindPanel` con `Ctrl+F` y `Ctrl+H`: campo de búsqueda, campo de reemplazo, casillas «Mayúsculas y minúsculas», «Palabra completa» y «Envolver», contador `N de M`, botones Anterior/Siguiente, Reemplazar, Reemplazar todo y Cerrar.
- `F3` y `Shift+F3` navegan entre coincidencias con el panel abierto o cerrado. `Flecha abajo` y `Flecha arriba` también saltan a la siguiente y anterior.
- Sin envoltura se muestran los avisos `Fin del documento`, `Inicio del documento` o `Sin resultados desde el cursor` según corresponda.
- `Esc` cierra el panel, limpia los resaltados y devuelve el foco al editor.
- Resaltado de coincidencias mediante un `StateField` propio (`src/editor/highlight.ts`) con un máximo de 4000 decoraciones; los cambios del documento desplazan las decoraciones existentes y las búsquedas explícitas las reconstruyen.
- Reemplazar una coincidencia y Reemplazar todo se registran como pasos de deshacer independientes y aislados; Reemplazar todo se deshace en un solo `Ctrl+Z`.
- La consulta, el reemplazo y las opciones se conservan al cerrar y volver a abrir el panel.

### Portapapeles y menú contextual

- `src/editor/clipboard.ts` implementa copiar, cortar, pegar, eliminar selección o carácter y seleccionar todo con el portapapeles del sistema mediante `tauri-plugin-clipboard-manager` 2.5.0 y permisos `clipboard-manager:allow-read-text` y `clipboard-manager:allow-write-text`; fuera de Tauri usa `navigator.clipboard`.
- Las operaciones que modifican el documento llevan la anotación `isolateHistory.of('full')` para que cortar, pegar, eliminar, reemplazar y reemplazar todo no se fusionen con la operación anterior o siguiente del historial.
- Menú contextual propio `EditorContextMenu` con Deshacer, Rehacer, Cortar, Copiar, Pegar, Eliminar, Seleccionar todo y Buscar…, con estados deshabilitados cuando no hay selección, navegación con flechas, `Home`, `Esc` y cierre al hacer clic fuera.
- Los comandos Editar del menú superior (deshacer, rehacer, cortar, copiar, pegar, eliminar y seleccionar todo) delegan en el editor activo.

### Barra de estado, vistas y ajustes

- Barra de estado `StatusBar`: `Ln`/`Col` basados en 1, longitud de la selección o total de caracteres, zoom de la pestaña, codificación `UTF-8` y fin de línea `CRLF` (informativos hasta la Fase 3).
- Menú Ver: tema del sistema/claro/oscuro, Ajuste de línea, Números de línea y Barra de estado como entradas conmutables con estado marcado, y zoom con `Ctrl+=`, `Ctrl+-` y `Ctrl+0`.
- Diálogo de Ajustes con el tema existente y los nuevos controles de fuente y tamaño. La fuente se elige de la lista de fuentes del sistema; el tamaño se limita a 8–48 px y se aplica al instante.
- Comando Rust `list_system_fonts` (`src-tauri/src/lib.rs`) que lee `HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Fonts` con `winreg` 0.56.0, quita sufijos como `(TrueType)`/`(OpenType)`, descarta nombres verticales que empiezan por `@`, ordena y deduplica sin distinguir mayúsculas. Enumera 199 familias en el equipo de prueba. Fuera de Tauri se usa la lista de respaldo de `src/editor/fonts.ts`.
- Los cambios de fuente, tamaño, ajuste de línea, números de línea y tema se aplican con `Compartment`s de CodeMirror para no recrear la vista ni perder estados.

### Atajos activos en esta fase

| Atajo                                          | Acción                                              |
| ---------------------------------------------- | --------------------------------------------------- |
| `Ctrl+F`, `Ctrl+H`                             | Abrir búsqueda y reemplazo                          |
| `F3`, `Shift+F3`                               | Siguiente y anterior coincidencia                   |
| `Ctrl+Z`, `Ctrl+Y`, `Ctrl+Shift+Z`             | Deshacer, rehacer y rehacer alternativo             |
| `Ctrl+A`, `Ctrl+C`, `Ctrl+X`, `Ctrl+V`, `Supr` | Seleccionar todo, copiar, cortar, pegar y eliminar  |
| `Tab`, `Shift+Tab`                             | Tabulación literal y consumo sin cambio             |
| `Ctrl+=`, `Ctrl+-`, `Ctrl+0`                   | Acercar, alejar y restablecer el zoom de la pestaña |
| `Esc`                                          | Cerrar búsqueda o menú contextual                   |

Los comandos de archivo, impresión y sesión siguen reservados con su aviso de fase correspondiente.

## Comprobaciones automáticas

| Comprobación                                                                     | Resultado                                                                |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `npm run typecheck`                                                              | Pasa                                                                     |
| `npm run lint`                                                                   | Pasa (0 avisos)                                                          |
| `npm run format:check`                                                           | Pasa                                                                     |
| `npm test`                                                                       | 65 pruebas en 9 archivos                                                 |
| `npm run test:e2e`                                                               | 18 pruebas Playwright (10 de editor y 8 de shell) contra la vista previa |
| `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check`                      | Pasa                                                                     |
| `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` | Pasa                                                                     |
| `cargo test --manifest-path src-tauri/Cargo.toml`                                | 3 pruebas                                                                |
| `npm run tauri build -- --no-bundle`                                             | Pasa; genera `src-tauri/target/release/supernotas.exe`                   |

Cobertura de las pruebas destacadas:

- **Unitarias de búsqueda (`search.test.ts`):** búsqueda literal, mayúsculas, palabra completa, coincidencias solapadas y adyacentes, siguiente/anterior con y sin envoltura, avisos de límite y reemplazo individual y global.
- **Unitarias de estado y fuentes (`status.test.ts`, `fonts.test.ts`):** línea/columna 1-based, selección y longitud total; recorte y redondeo de zoom y tamaño de fuente.
- **Componente `Editor` (`Editor.test.tsx`, 10 pruebas):** escritura y estado modificado, pestañas con estado e historial propios, búsqueda y reemplazo, opciones y atajos, menú Ver, zoom, Ajustes, menú contextual y portapapeles simulado, y menú Editar.
- **Rust:** extracción, resolución y deduplicación de argumentos, y limpieza de nombres de fuentes del registro.
- **Playwright (`tests/e2e/editor.spec.ts`, 10 pruebas):**
  - Escritura, punto de modificación, barra de estado, deshacer y cierre sin autoindentación ni autocierre; `Shift+Tab` no altera el texto.
  - Documento, cursor, historial y estado modificado por pestaña.
  - Búsqueda con contador, resaltados, `F3`/`Shift+F3`, mayúsculas, palabra completa, envoltura, límites y `Esc`.
  - Reemplazar y Reemplazar todo con un solo paso de deshacer.
  - Ajuste de línea, números de línea y barra de estado desde el menú Ver.
  - Zoom independiente por pestaña con atajos y tamaños de fuente efectivos.
  - Fuente y tamaño desde Ajustes con límites 8–48.
  - Menú contextual con estados deshabilitados, copiar, cortar, pegar, teclado y `Esc`.
  - Atajos de edición con portapapeles simulado y coherencia de selección y barra de estado.
  - Documento de 5 MB con pegado, navegación, escritura y salto al final dentro de presupuesto.
- **Shell (`tests/e2e/shell.spec.ts`):** los 8 casos de la Fase 1 se mantienen y ahora cubren el editor real.

## Verificación en la ventana real

Se compiló la aplicación de escritorio (`supernotas.exe`) y se lanzó con depuración remota de WebView2, **solo durante la prueba**, para inspeccionar y accionar la interfaz mediante CDP sin tocar el ratón físico. Las acciones se ejecutaron con teclado y eventos sintéticos dentro de la página. Se registraron 95 comprobaciones, todas correctas, sin errores de consola.

Resultados observados:

- La ventana se abre con título `SuperNotas`, contenido de 980×680 y `__TAURI_INTERNALS__` presente. El editor ocupa el panel central con `Ln 1, Col 1`, `0 caracteres`, zoom `100 %`, `UTF-8` y `CRLF`.
- Escritura de dos líneas: `uno`/`dos`, `7 caracteres`, punto de modificación visible y deshacer deja `3 caracteres`.
- `Tab` literal en dos líneas (`\ta`, `\tb`) y `(c` sin autocierre; `Shift+Tab` deja el documento intacto.
- Por pestaña: nueva pestaña vacía y limpia, cambio con `Ctrl+1`/`Ctrl+2`, restauración de texto, cursor `Ln 1, Col 5`, inserción, deshacer, rehacer y dos puntos de modificación.
- Búsqueda de `uno` en `Uno dos uno / algo uno mas / unos`: foco inicial en «Buscar», `1 de 4`, 4 resaltados, selección de 3 caracteres, recorrido con `F3` por `Ln 1, Col 12` → `Ln 2, Col 9` → `Ln 3, Col 4` → `Ln 1, Col 4` con envoltura, y `Shift+F3` de vuelta a `Ln 3, Col 4`.
- Mayúsculas (`3 de 3`), palabra completa (`1 de 2`) y sin envoltura: `Fin del documento` en `Ln 2, Col 9`, `Inicio del documento` al retroceder. `Esc` cierra el panel, devuelve el foco al editor y deja 0 resaltados.
- Al reabrir el panel se conservan la consulta `uno` y las opciones (mayúsculas y palabra completa marcadas, envolver desmarcado); es el comportamiento previsto. Reemplazar deja `X uno uno` y Reemplazar todo deja `X X X` con el contador `2 reemplazos` y 0 resaltados; `Ctrl+Z` deshace primero todo el reemplazo global (`X uno uno`) y después el reemplazo individual (`uno uno uno`).
- Portapapeles nativo (sin simulación): `Ctrl+C` copia `hola mundo` al portapapeles del sistema; `Supr` borra la selección; `Ctrl+V` pega; `Ctrl+X` vuelve a copiar y borra; pegar tras cortar restaura el texto; deshacer/rehacer con `Ctrl+Z`, `Ctrl+Y` y `Ctrl+Shift+Z` funcionan. El estado tras `Ctrl+Shift+Z` conserva la selección de 10 caracteres.
- Menú contextual: los 8 elementos con sus atajos y habilitados con selección, foco inicial en Deshacer, Copiar escribe en el portapapeles nativo, sin selección Copiar queda deshabilitado, Pegar restaura el texto, `Flecha abajo` mueve el foco a Rehacer y `Esc` lo devuelve al editor.
- Menú Ver: Ajuste de línea activado por defecto; desactivarlo, activar Números de línea, ocultar y mostrar la Barra de estado y comprobar los estados `aria-checked`; al final se restauran ajuste de línea activo y números de línea desactivados.
- Zoom: `Ctrl+=` `100 %` → `110 %` → `120 %`, `Ctrl+-` a `110 %`, `Ctrl+0` a `100 %`; una pestaña nueva arranca al `100 %`; la pestaña 2 al `120 %` muestra `16.8px` y la pestaña 1 al `110 %` muestra `15.4px`; al cerrar la pestaña 2, la pestaña 1 vuelve a su zoom.
- Fuentes: `list_system_fonts` devuelve 199 familias y el selector de Ajustes muestra exactamente las mismas 199 opciones. Elegir `Courier New` se aplica al editor; tamaño `20` → `20px`, `99` se limita a `48` → `48px`, `1` se limita a `8` → `8px`. `Esc` cierra el diálogo y devuelve el foco al botón de Ajustes.
- Documento de 5 MB: pegado por `Ctrl+V` desde el portapapeles nativo en **90 ms**, `Ctrl+Home` en **6 ms**, escritura de `X` al inicio en **4 ms** y `Ctrl+End` en **9 ms**, con la posición final `Ln 52430, Col 1` y la primera línea `X` seguida de 99 `a`. Todos los tiempos quedan muy por debajo de los presupuestos de 10 s / 5 s.
- Capturas revisadas en tema claro con búsqueda abierta y en tema oscuro con Ajustes abierto y cerrado: sin defectos visuales apreciables.

## Incidencias resueltas durante la fase

- Cortar y pegar seguidos se fusionaban en un solo paso de deshacer de CodeMirror. Las operaciones de portapapeles, eliminación, reemplazo y reemplazo global llevan ahora `isolateHistory.of('full')`, y las pruebas comprueban el historial paso a paso.
- Tras Copiar desde el menú contextual, el foco podía quedarse fuera del editor hasta que terminaba la escritura asíncrona del portapapeles. Ahora se restaura el foco del editor al completar la operación y hay cobertura Playwright de ello.
- El panel de búsqueda conserva consulta y opciones entre aperturas; las pruebas y la verificación nativa parten de un estado de búsqueda explícito para no depender de restos de casos anteriores.
- Durante las primeras ejecuciones de la verificación nativa, el acceso al portapapeles del sistema falló con `The native clipboard is not accessible due to being held by another party` y también fallaba `Get-Clipboard`/`Set-Clipboard` desde PowerShell, es decir, era una limitación externa a la aplicación (sesión de Windows bloqueada). Al liberarse el portapapeles se completó la ejecución nativa con el portapapeles real y las 95 comprobaciones pasaron.
- `cargo fmt` reformateó una aserción de prueba en `src-tauri/src/lib.rs`; el estilo se mantiene comprobado en `npm run check`.

## Notas para las siguientes fases

- La codificación y el fin de línea de la barra de estado son informativos; la Fase 3 implementará su detección, cambio y guardado junto con Abrir/Guardar/Imprimir.
- Cerrar la última pestaña sigue creando una pestaña nueva en blanco; la Fase 4 lo sustituirá por el cierre de ventana y la sesión persistente.
- El zoom, la fuente, el tamaño y las preferencias de vista viven en memoria durante la sesión; su persistencia llegará con la sesión en la Fase 4.
- Las pruebas de verificación nativa se apoyan en CDP y en WebView2; `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` solo se usó durante las pruebas, nunca en la configuración de la aplicación.
