# Guía de uso de SuperNotas

SuperNotas es un bloc de notas para Windows 10 inspirado en el Bloc de notas de Windows 11: pestañas en una sola ventana, sesión persistente, edición de texto plano, vista previa de Markdown e impresión.

## Requisitos e instalación

Requisitos: Windows 10 22H2 x64 y WebView2 Runtime. La mayoría de equipos Windows 10 actualizados ya incluyen WebView2; el instalador de SuperNotas incorpora el arranque de WebView2 para descargarlo e instalarlo si faltara.

### Instalador

1. Ejecuta `SuperNotas_1.0.0_x64-setup.exe`.
2. Elige la carpeta de instalación o acepta la predeterminada. La instalación es por usuario y no requiere permisos de administrador.
3. En la página **Integración con Windows** puedes marcar la casilla **Asociar SuperNotas con archivos .txt**:
   - Si la dejas desmarcada, SuperNotas se añade a la lista **Abrir con** de los archivos `.txt`, pero la aplicación predeterminada no cambia.
   - Si la marcas, SuperNotas se registra como aplicación predeterminada para `.txt` en el perfil actual. Windows 10 puede mantener una elección previa del usuario; en ese caso puedes cambiarla en **Aplicaciones predeterminadas** de Windows.
   - El Bloc de notas clásico no se elimina ni se modifica.
4. Al terminar puedes abrir SuperNotas desde el acceso directo del menú Inicio, el escritorio o el propio instalador.

### Versión portable

`SuperNotas_1.0.0_portable.exe` es un único ejecutable que se puede copiar y ejecutar desde cualquier carpeta sin instalación. Los ajustes, la sesión y los borradores se guardan igualmente en `%LOCALAPPDATA%\com.supernotas.notepad\`. La versión portable no crea accesos directos ni registra asociaciones de archivos.

### Desinstalación

Desinstala SuperNotas desde **Configuración → Aplicaciones → Aplicaciones instaladas**. El desinstalador elimina el programa, los accesos directos y las entradas de **Abrir con** y **Aplicaciones predeterminadas** creadas por el instalador. Si SuperNotas seguía siendo la clase predeterminada de `.txt`, restaura la clase anterior. Los datos de sesión y ajustes pueden eliminarse con la casilla correspondiente del desinstalador.

## Primeros pasos

- Cada ventana muestra pestañas integradas en la barra de título. Crea pestañas con el botón **+**, `Ctrl+N` o `Ctrl+T`.
- Una pestaña nueva se llama «Sin título», «Sin título 2», etc. Al guardarla pasa a mostrar el nombre del archivo.
- El punto junto al título indica cambios sin guardar; al pasar el puntero se convierte en una X para cerrar la pestaña. También se puede cerrar con clic central o `Ctrl+W`.
- **Cerrar la ventana (X o Alt+F4) nunca pregunta por archivos**: SuperNotas guarda la sesión y los borradores y se cierra. Los archivos del disco solo cambian cuando pulsas `Ctrl+S` o usas **Guardar**.
- Al volver a abrir se restauran las pestañas, el orden, la pestaña activa, el texto, el cursor, el scroll, el zoom y el estado de modificación. Si una pestaña estaba limpia y el archivo cambió fuera, se recarga del disco; si había cambios locales y el archivo también cambió, se conserva el borrador y se marca un conflicto.
- Los borradores se guardan sin cifrar en el equipo, igual que en el Bloc de notas de Windows 11. No los uses para contraseñas.

## Menús y atajos

| Acción                                     | Atajo o ruta                                             |
| ------------------------------------------ | -------------------------------------------------------- |
| Nueva pestaña                              | `Ctrl+N`, `Ctrl+T` o botón **+**                         |
| Abrir                                      | `Ctrl+O` o Archivo → Abrir…                              |
| Guardar / Guardar como                     | `Ctrl+S` / `Ctrl+Shift+S`                                |
| Imprimir / Imprimir vista previa           | `Ctrl+P` / Archivo → Imprimir vista previa               |
| Cerrar pestaña                             | `Ctrl+W`                                                 |
| Reabrir pestaña cerrada                    | `Ctrl+Shift+T` (hasta 10)                                |
| Cambiar de pestaña                         | `Ctrl+Tab`, `Ctrl+Shift+Tab`, `Ctrl+RePág`, `Ctrl+AvPág` |
| Ir a pestaña 1–8 / última                  | `Ctrl+1`…`Ctrl+8` / `Ctrl+9`                             |
| Deshacer / Rehacer                         | `Ctrl+Z` / `Ctrl+Y` o `Ctrl+Shift+Z`                     |
| Cortar, Copiar, Pegar, Eliminar            | `Ctrl+X`, `Ctrl+C`, `Ctrl+V`, `Supr`                     |
| Seleccionar todo                           | `Ctrl+A`                                                 |
| Buscar / Siguiente / Anterior / Reemplazar | `Ctrl+F`, `F3`, `Shift+F3`, `Ctrl+H`                     |
| Zoom                                       | `Ctrl+=`, `Ctrl+-`, `Ctrl+0` y `Ctrl+rueda`              |
| Vista previa Markdown                      | `Ctrl+Shift+V` o botón de vista previa                   |
| Ajustes                                    | `Ctrl+,` o botón de engranaje                            |
| Acerca de SuperNotas                       | Archivo → Acerca de SuperNotas                           |
| Cerrar ventana                             | `Alt+F4` o botón X                                       |

El menú **Editar** y el menú contextual del editor (clic derecho) ofrecen las mismas acciones de edición. Tab inserta un tabulador real; no hay autoindentación ni autocierre de signos.

## Archivos y documentos

- Al abrir un archivo se detectan automáticamente la codificación (UTF-8, UTF-8 con BOM, UTF-16 LE, UTF-16 BE o ANSI Windows-1252) y el fin de línea (CRLF, LF o CR). Se conservan al guardar.
- El límite de tamaño es de 10 MB; los archivos binarios o demasiado grandes se rechazan con un aviso claro.
- La barra de estado permite cambiar la codificación y el fin de línea. El cambio marca la pestaña como modificada. Si ANSI no puede representar algún carácter, se avisa antes de guardar y se ofrece guardar en UTF-8.
- Si el archivo cambia fuera de SuperNotas o desaparece, al guardar se avisa y se ofrecen opciones para sobrescribir, guardar como otro archivo o cancelar.
- Guardar como sobre una ruta que ya está abierta en otra pestaña se bloquea para evitar duplicados.
- Los archivos recientes se guardan hasta un máximo de 15 y se pueden limpiar desde Archivo. Si falta uno, se avisa y se quita de la lista.
- Puedes arrastrar y soltar varios archivos sobre la ventana para abrirlos como pestañas. SuperNotas usa una sola instancia: abrir un archivo desde el Explorador lo añade a la ventana existente.
- Al cerrar una pestaña modificada se pregunta **Guardar / No guardar / Cancelar**. Cerrar la última pestaña cierra la ventana tras aplicar el diálogo si procede; la siguiente apertura muestra una pestaña en blanco.

## Edición y búsqueda

- **Ajuste de línea**, **Números de línea** y **Barra de estado** se pueden activar o desactivar desde el menú **Ver** o desde **Ajustes → Editor → Opciones de edición**.
- El zoom es independiente por pestaña, del 50 % al 300 % en pasos del 10 %, y se guarda en la sesión.
- En **Ajustes → Editor** se elige la fuente del sistema y el tamaño.
- La búsqueda admite distinguir mayúsculas y minúsculas, palabra completa y envolver. Muestra el contador de coincidencias, permite **Reemplazar** y **Reemplazar todo** en un solo paso de deshacer, y se cierra con `Esc` devolviendo el foco al editor.

## Vista previa de Markdown

- Está disponible solo en archivos con extensión `.md`, `.markdown` o `.mkd`. En el resto, el botón de la barra de menús queda deshabilitado con una explicación y `Ctrl+Shift+V` no hace nada. Al guardar un documento como `.md`, el botón se habilita al momento.
- Abre o cierra la vista previa con el botón de la barra de menús o `Ctrl+Shift+V`. El editor permanece siempre visible a la izquierda y el panel de solo lectura aparece a la derecha.
- Arrastra el divisor para cambiar el ancho de la vista previa entre el 25 % y el 75 % del ancho de la ventana. Con el foco en el divisor también se ajusta con `←`/`→`/`↑`/`↓`, `Inicio` (25 %) y `Fin` (75 %). El ancho se guarda en **Ajustes → Vista previa de Markdown**; el estado abierto o cerrado se recuerda por pestaña en la sesión.
- El contenido se actualiza automáticamente unos 160 ms después de editar, con scroll independiente del editor.
- Se renderizan títulos, listas, tablas, listas de tareas (casillas de solo lectura), citas, texto tachado, autollenlaces, bloques de código con resaltado y enlaces.
- El HTML crudo está deshabilitado y la salida se sanea con DOMPurify. Los scripts y etiquetas peligrosas no se ejecutan.
- Las imágenes locales relativas al archivo `.md` se cargan en formatos PNG, JPEG, GIF, WebP, BMP, AVIF y SVG, con un límite de 10 MB. Si falta una imagen se muestra un marcador con su texto alternativo. Las imágenes remotas nunca se descargan: se sustituyen por un marcador que indica que no se cargaron.
- Los enlaces `http`, `https` y `mailto` se abren en el navegador o cliente de correo predeterminado del sistema. La ventana de SuperNotas nunca navega fuera de la aplicación; los enlaces con otros esquemas o relativos quedan bloqueados.
- Con la vista previa abierta, **Archivo → Imprimir vista previa** imprime el Markdown renderizado. `Ctrl+P` sigue imprimiendo el texto plano del editor con la fuente configurada.

## Ajustes

El botón de engranaje o `Ctrl+,` abre **Ajustes**, con navegación por teclado y foco atrapado mientras el diálogo está abierto:

- **Apariencia:** tema Sistema, Claro u Oscuro. Sistema sigue la configuración de Windows.
- **Inicio:** continuar la sesión anterior (predeterminado) o iniciar con una pestaña en blanco. Al elegir la pestaña en blanco se avisa de que los borradores de la sesión actual se descartarán en el próximo inicio.
- **Editor:** fuente, tamaño y opciones de ajuste de línea, números de línea y barra de estado.
- **Vista previa de Markdown:** ancho entre el 25 % y el 75 %.
- **Integración con Windows:** botón **Abrir aplicaciones predeterminadas** que abre la página de aplicaciones predeterminadas de Windows para elegir SuperNotas como aplicación de `.txt`. El Bloc de notas clásico no se modifica.
- **Restablecer:** **Restablecer ajustes…** pide confirmación y restaura apariencia, inicio, opciones del editor y ancho de la vista previa a sus valores predeterminados. No cierra pestañas ni borra archivos, borradores o asociaciones de Windows.

Todos los ajustes se guardan en `settings.json` dentro de `%LOCALAPPDATA%\com.supernotas.notepad\`.

## Datos y privacidad

SuperNotas guarda los datos locales en `%LOCALAPPDATA%\com.supernotas.notepad\`:

```text
settings.json
session\session.json
session\drafts\<id>.txt
```

La sesión, los borradores y los ajustes se escriben de forma atómica y con copia de respaldo. SuperNotas no envía información a Internet, no incluye telemetría ni se actualiza automáticamente. Los enlaces externos del Markdown solo se abren en el sistema cuando el usuario hace clic en ellos.

## Acerca de y solución de problemas

- **Archivo → Acerca de SuperNotas** muestra la versión instalada (1.0.0), el propósito de la aplicación y sus notas de privacidad y tecnología.
- Si un archivo aparece como ausente o en conflicto al arrancar, SuperNotas conserva el texto en la pestaña y avisa. Guarda con `Ctrl+S` para elegir un destino o resolver el conflicto.
- Si el instalador no puede mostrar la interfaz, comprueba que WebView2 Runtime esté instalado o vuelve a ejecutar el instalador para que use el arranque incluido.
- Si la página de Aplicaciones predeterminadas no se abre desde Ajustes, ábrela manualmente desde **Configuración → Aplicaciones → Aplicaciones predeterminadas**.
- La impresión utiliza el diálogo del sistema de Windows; elige allí la impresora y las copias.
