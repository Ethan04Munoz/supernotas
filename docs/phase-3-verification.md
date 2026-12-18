# Fase 3 — Verificación de archivos y documentos

Registro de lo construido y de las comprobaciones de la Fase 3 (archivos, codificaciones, recientes, arrastrar y soltar e impresión de texto plano). Se ejecutó en el equipo real con Windows 10 22H2 sin usar el ratón físico: toda la validación fue por código, con pruebas automáticas, con Playwright y con la ventana real de la aplicación controlada mediante WebView2 con depuración remota.

## Estado de la puerta de salida

La puerta de salida de la Fase 3 se cumple:

- Los archivos de prueba en UTF-8, UTF-8 con BOM, UTF-16 LE, UTF-16 BE y ANSI (Windows-1252), con saltos CRLF, LF y CR, sobreviven a abrir–editar–guardar tanto en las pruebas Rust como en la verificación nativa con el backend real.
- El disco solo cambia con una acción explícita: abrir, cambiar de pestaña, editar, cambiar codificación o fin de línea y cerrar no escriben; solo `Ctrl+S` o Guardar escriben.
- Los archivos de más de 10 MB y los binarios se rechazan con un aviso claro; ANSI avisa antes de perder caracteres y ofrece UTF-8 antes de guardar.
- Los recientes (máximo 15), el arrastrar y soltar, la instancia única con argumentos y la impresión de texto plano están implementados y cubiertos por pruebas; los eventos de arrastrar y soltar y la instancia única se validaron en la ventana real con el backend y en Playwright con IPC simulado.

Siguen pendientes las **tres comprobaciones interactivas** heredadas de la Fase 0 (redimensionar con ratón real, arrastrar un archivo con el ratón físico desde el Explorador y el diálogo de impresión del sistema), más el arrastre de pestañas con ratón físico para la QA final. El diálogo de impresión es el único aspecto de la impresión que no se abrió en la ventana nativa durante esta fase; el contenedor de impresión y el comando se comprobaron en componente, Playwright y con el comando real presente en el backend.

## Qué incluye la fase

### Backend Rust de archivos

- `src-tauri/src/files.rs` concentra detección, conversión y acceso a disco; los comandos registrados son `read_document`, `write_document`, `get_recent_files` y `set_recent_files`.
- Detección de codificación: BOM UTF-8, BOM UTF-16 LE y BE; sin BOM se valida UTF-8 de forma estricta y, si falla, se interpreta como Windows-1252 (ANSI). Los archivos UTF-16 con longitud impar o sustitutos inválidos se rechazan.
- Tabla propia de Windows-1252 (incluidos los caracteres `0x80–0x9F` y los cinco huecos de control que se conservan para ida y vuelta). La codificación ANSI falla con el código `ansiUnrepresentable` si el texto contiene caracteres no representables.
- Detección de saltos de línea por el primer salto encontrado (`CRLF`, `LF` o `CR`); sin saltos se usa `CRLF`. El texto que recibe el editor está normalizado a `LF` y al guardar se aplica el fin de línea seleccionado.
- Límite de 10 MB (`10 * 1024 * 1024` bytes): se comprueba por metadatos antes de leer y por bytes codificados antes de escribir; error `tooLarge` con mensaje claro.
- Rechazo de binarios: bytes NUL, proporción alta de caracteres de control o contenido que no forma texto válido en ninguna codificación admitida; error `binary`.
- Escritura atómica: archivo temporal en la misma carpeta, `write_all`, `sync_all` y renombrado sobre el destino; el temporal se limpia si algo falla. Errores tipificados (`notFound`, `permissionDenied`, `io`, `tooLarge`, `binary`, `ansiUnrepresentable`) que el frontend muestra en diálogos de la aplicación.
- Lista de recientes persistida en `recent-files.json` dentro de `%LOCALAPPDATA%\com.supernotas.notepad\`: se sanea al leer y al escribir (sin vacíos, sin duplicados por ruta normalizada y con máximo de 15).

### Abrir, guardar y guardar como

- Abrir (`Ctrl+O`, menú Archivo → Abrir…): diálogo nativo de selección múltiple; cada archivo se abre en una pestaña nueva salvo que haya una pestaña sin título limpia, que se reutiliza para el primero, o que el archivo ya esté abierto en otra pestaña, en cuyo caso se activa la existente.
- Guardar (`Ctrl+S`, menú Archivo → Guardar): si la pestaña ya tiene ruta escribe directamente; si es «Sin título» pide ruta con diálogo nativo, con nombre sugerido `Sin título.txt` y `.txt` como formato inicial. Guardar como (`Ctrl+Shift+S`) siempre abre el diálogo con la ruta actual como valor inicial.
- Guardar como sobre una ruta ya abierta en otra pestaña se bloquea con el diálogo «La ruta ya está abierta en otra pestaña» y no escribe. La comparación de rutas ignora mayúsculas y normaliza `/` y `\`.
- Al guardar se actualiza título, ruta, punto de modificación y recientes; la pestaña pasa a limpia solo tras confirmar la escritura. Si el documento cambia durante la escritura, la línea base guardada es la del texto escrito y los cambios posteriores siguen marcados como modificados.
- Cada pestaña guarda ruta, codificación y fin de línea actuales y los últimos guardados. Cambiar codificación o fin de línea desde la barra de estado marca la pestaña como modificada aunque no cambie el texto, y guardar con los valores originales vuelve a dejarla limpia.
- Los errores de lectura, guardado, permisos o límites se muestran en un diálogo modal accesible (`MessageDialog`) con botón Aceptar y cierre con `Esc`.

### Codificación, fin de línea y ANSI

- La barra de estado muestra botones desplegables para la codificación (`UTF-8`, `UTF-8 con BOM`, `UTF-16 LE`, `UTF-16 BE`, `ANSI`) y el fin de línea (`CRLF`, `LF`, `CR`). Los menús se abren hacia arriba, navegan con flechas, Inicio y Fin, se cierran con `Esc` devolviendo el foco al botón y se cierran al pulsar fuera.
- Al elegir ANSI con caracteres no representables se abre el diálogo «Codificación ANSI» con las acciones «Usar UTF-8» y «Mantener ANSI».
- Si se mantiene ANSI y se intenta guardar, antes de escribir se muestra «Guardar en ANSI» con «Guardar en UTF-8» y «Cancelar». La acción UTF-8 guarda en UTF-8, actualiza la barra de estado y limpia la modificación; el archivo nunca se escribe con pérdida silenciosa de caracteres. El backend repite la comprobación como defensa.

### Recientes, arrastrar y soltar e instancia única

- El menú Archivo muestra hasta 15 archivos recientes por nombre con la ruta completa en el tooltip y la acción «Limpiar lista de recientes». Un reciente desaparecido muestra un aviso («El archivo ya no existe y se quitó de la lista de recientes.»), se elimina de la lista y se persiste.
- Arrastrar archivos sobre la ventana muestra una capa de soltar; al soltar se abren como pestañas con el mismo flujo que Abrir… y se añaden a recientes. Salir de la ventana o soltar oculta la capa.
- Al arrancar con argumentos de archivo (`supernotas.exe nota.txt`) se abren como pestañas. Lanzar una segunda instancia con un archivo provoca que la segunda salga con código 0 y que la primera reciba `second-instance-open` y abra el archivo en una pestaña activa.

### Impresión de texto plano

- `Ctrl+P` y Archivo → Imprimir… capturan el texto completo del editor activo (no solo las líneas virtualizadas de CodeMirror) y lo colocan en un contenedor `pre.print-document` oculto en pantalla, con la familia y el tamaño de fuente configurados en Ajustes.
- La hoja `@media print` oculta el shell de la aplicación y muestra solo ese documento con saltos de línea conservados, ajuste de palabras y color negro sobre blanco. Después de renderizarlo se invoca el comando Rust `print_main_window`.
- Si el comando de impresión falla, se muestra un aviso no bloqueante.

## Atajos activos en esta fase

| Atajo          | Acción                         |
| -------------- | ------------------------------ |
| `Ctrl+O`       | Abrir archivos                 |
| `Ctrl+S`       | Guardar la pestaña activa      |
| `Ctrl+Shift+S` | Guardar como                   |
| `Ctrl+P`       | Imprimir el texto plano activo |

El resto de atajos de la carcasa y del editor se mantiene igual que en las fases anteriores. Reabrir pestañas cerradas (`Ctrl+Shift+T`) llegará con la sesión en la Fase 4.

## Comprobaciones automáticas

| Comprobación                                                                     | Resultado                                                        |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `npm run typecheck`                                                              | Pasa                                                             |
| `npm run lint`                                                                   | Pasa (0 avisos)                                                  |
| `npm run format:check`                                                           | Pasa                                                             |
| `npm test`                                                                       | 85 pruebas en 11 archivos                                        |
| `npm run test:e2e`                                                               | 24 pruebas Playwright (10 de editor, 8 de shell y 6 de archivos) |
| `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check`                      | Pasa                                                             |
| `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` | Pasa                                                             |
| `cargo test --manifest-path src-tauri/Cargo.toml`                                | 12 pruebas (9 de archivos y 3 de argumentos/fuentes)             |
| `npm run tauri build -- --no-bundle`                                             | Pasa; genera `src-tauri/target/release/supernotas.exe`           |

Cobertura de las pruebas destacadas:

- **Rust (`src-tauri/src/files.rs`, 9 pruebas):** ida y vuelta de las cinco codificaciones con CRLF/LF/CR y comparación de bytes/BOM; UTF-8 sin BOM estricto y caída a Windows-1252; BOM de UTF-8 y UTF-16 LE/BE y rechazo de UTF-16 inválido; rechazo de NUL y binarios con muchos controles; detección del primer salto de línea y valor por defecto CRLF; rechazo de ANSI no representable y de documentos de más de 10 MB; lectura, sobrescritura atómica sin temporales, archivo inexistente y límite comprobado por metadatos; saneado, deduplicación y persistencia de recientes.
- **Unitarias del frontend (`src/files/files.test.ts`, 6 pruebas):** etiquetas de codificación y fin de línea; representabilidad Windows-1252; normalización de rutas de Windows; títulos y nombre `.txt` sugerido; altas, bajas y límite de 15 recientes; mensajes y códigos de error.
- **Componente/integración (`src/Files.test.tsx`, 11 pruebas con plataforma simulada):** apertura con codificación y fin de línea detectados sin escribir; reutilización de pestaña vacía; archivo ya abierto; diálogo de error para binarios; guardar «Sin título» con `.txt`, título, recientes y reutilización de ruta; cambio de codificación y fin de línea con marca de modificación y guardado explícito; bloqueo de Guardar como sobre otra pestaña; avisos ANSI y oferta de UTF-8; recientes con faltantes y limpieza; capa y apertura por arrastrar y soltar; archivos de arranque y segunda instancia; impresión con fuente configurada y error de impresión.
- **Playwright (`tests/e2e/files.spec.ts`, 6 pruebas con IPC de Tauri simulado):** varios archivos, cambio de codificación/fin de línea y escritura solo con `Ctrl+S`; guardado de «Sin título» con aviso ANSI y UTF-8; bloqueo de Guardar como; recientes, faltante, limpieza y error de apertura; archivos de arranque, segunda instancia y soltar con capa visual; impresión con fuente por defecto y tras cambiar a Courier New 20.
- Las 18 pruebas Playwright anteriores (shell y editor) siguen pasando con los menús de Archivo ya habilitados y la nueva barra de estado.

## Verificación en la ventana real

Se compiló la aplicación de escritorio (`supernotas.exe`) y se lanzó con depuración remota de WebView2, **solo durante la prueba**, con dos archivos de prueba como argumentos. La validación combinó llamadas reales a los comandos Rust con acciones de teclado y clics del DOM dentro de la página, sin tocar el ratón físico. Se registraron 58 comprobaciones, todas correctas, sin errores de consola.

Resultados observados:

- **Arranque con argumentos:** se abrieron dos pestañas, `inicio-utf8.txt` y `utf16.txt` (activa); el contenido UTF-16 se mostró como `Texto UTF-16\ncon CRLF\n` (normalizado a LF en el editor), con estado `UTF-16 LE` y `CRLF`, sin punto de modificación y con el archivo del disco intacto. El menú Archivo mostró ambos recientes y `recent-files.json` los contenía.
- **Edición y guardado explícito (UTF-8/LF):** al escribir «¡Editado!» al final de la pestaña UTF-8 apareció el punto de modificación y el disco siguió intacto; tras `Ctrl+S` desapareció el punto y los bytes del archivo coincidieron exactamente con el texto UTF-8 con saltos LF. La relectura con `read_document` devolvió el mismo texto.
- **Cambio de fin de línea (UTF-16 LE):** en la pestaña `utf16.txt` se cambió `Fin de línea` de `CRLF` a `LF` desde la barra de estado; la pestaña quedó modificada, el disco no cambió y tras `Ctrl+S` el archivo quedó con BOM `FF FE`, texto UTF-16 LE y saltos LF; `read_document` devolvió `utf-16le` y `lf`.
- **Matriz real de códecs y saltos de línea:** para `utf-8/lf`, `utf-8-bom/crlf`, `utf-16le/cr`, `utf-16be/lf` y `windows-1252/crlf` se escribió mediante los comandos reales y se compararon los bytes exactos (incluidos BOM y saltos) y la relectura con codificación y fin de línea detectados. Tamaños observados: 11, 16, 22, 22 y 17 bytes.
- **Límites y errores:** `read_document` rechazó un PNG con `binary`, un archivo de 10 MB + 1 byte con `tooLarge` y una ruta inexistente con `notFound`; `write_document` rechazó «hola 日本» en ANSI con `ansiUnrepresentable` sin crear el archivo.
- **Segunda instancia:** lanzar `supernotas.exe` con `ansi-malo.txt` terminó con código 0 en la segunda instancia; la primera abrió `ansi-malo.txt` como tercera pestaña activa con contenido `hola 日本`, `UTF-8` y `LF`.
- **Avisos ANSI:** al elegir ANSI con texto japonés se abrió «Codificación ANSI» con «Usar UTF-8» y «Mantener ANSI»; mantener ANSI marcó la pestaña como modificada; `Ctrl+S` abrió «Guardar en ANSI» con «Guardar en UTF-8» y «Cancelar» sin haber escrito todavía; «Guardar en UTF-8» escribió el archivo en UTF-8, mantuvo el contenido intacto, limpió la modificación y cambió el estado a `UTF-8`.
- **Recientes:** el archivo guardado apareció en `recent-files.json`; «Limpiar lista de recientes» dejó el archivo persistido como `[]` y la opción desapareció del menú.
- **Captura revisada:** tema claro con las tres pestañas y la barra de estado `UTF-8` / `LF`, sin defectos visuales.
- La impresión de texto plano mediante `Ctrl+P` se validó en Playwright con el comando simulado, en componente con el puente de plataforma y en Rust por la presencia del comando `print_main_window`; abrir el diálogo de impresión del sistema en la ventana real sigue formando parte de las comprobaciones interactivas heredadas de la Fase 0.

## Incidencias resueltas durante la fase

- El primer diseño del script de verificación sobrescribía el mock de `matchMedia` con `vi.resetAllMocks`; se cambió a reiniciar solo los mocks de la plataforma de archivos.
- Las pruebas Playwright con nombres accesibles parciales chocaban con «Guardar» / «Guardar como…» y «CR» / «CRLF»; se fijó la coincidencia exacta donde corresponde.
- `clippy` señaló `chunks_exact(2)` y la comparación manual de paridad; se sustituyeron por `as_chunks::<2>()` e `is_multiple_of(2)`.
- Las escrituras de refs de la aplicación se movieron a `useEffect` para cumplir la regla `react-hooks/refs` de ESLint sin cambiar el comportamiento de los manejadores asíncronos.
- El texto de la nota de Ajustes se actualizó para no seguir presentando la codificación y el fin de línea como funciones futuras.

## Notas para las siguientes fases

- La sesión persistente y el cierre sin diálogos (Fase 4) reutilizarán `read_document`/`write_document` y el estado de pestañas; el cierre de la última pestaña seguirá creando una pestaña nueva hasta entonces.
- La persistencia de ajustes, el ancho de la vista previa y la restauración de pestañas, zoom, fuente y scroll llegarán en la Fase 4 y la Fase 6.
- La impresión renderizada de Markdown y la vista previa llegarán en la Fase 5, reutilizando el contenedor de impresión.
- Las pruebas nativas de esta fase se apoyaron en WebView2 con depuración remota y en la carpeta de datos locales de la aplicación; los archivos de prueba temporales y los recientes previos se restauraron al terminar.
