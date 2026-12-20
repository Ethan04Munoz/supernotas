# Plan del proyecto: SuperNotas

Bloc de notas para Windows 10 inspirado en el Bloc de notas de Windows 11: pestañas dentro de una única ventana, sesión persistente sin diálogos al cerrar, atajos estándar, edición de texto plano y vista previa de Markdown.

## 1. Decisiones de partida

| Área            | Decisión                                                                                                                                                                                                              |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Base            | Tauri 2 + Rust + React + TypeScript + Vite                                                                                                                                                                            |
| Nombre e idioma | SuperNotas, interfaz solo en español                                                                                                                                                                                  |
| Ventana         | Una sola ventana e instancia, con pestañas integradas al estilo Windows 11                                                                                                                                            |
| Alcance         | Completo: búsqueda/reemplazo, ajuste de línea, zoom, barra de estado, codificación y saltos de línea, fuente configurable, impresión, números de línea opcionales, arrastrar y soltar, recientes y temas claro/oscuro |
| Cierre          | X y Alt+F4 cierran sin preguntar y guardan la sesión; los archivos solo cambian con Ctrl+S. Cerrar una pestaña modificada pregunta Guardar / No guardar / Cancelar                                                    |
| Markdown        | Vista previa de solo lectura para `.md`, `.markdown` y `.mkd`, como panel derecho redimensionable que se muestra u oculta; actualización en vivo y scroll independiente                                               |
| Datos           | Sesión, borradores y ajustes en datos locales del usuario (`%LOCALAPPDATA%`) tanto en instalador como en portable                                                                                                     |
| Distribución    | Instalador NSIS por usuario + ejecutable portable; integración opcional con `.txt` sin cambiar asociaciones sin permiso                                                                                               |
| Archivos        | Objetivo: notas normales, fluidas hasta ~5 MB; límite de 10 MB con aviso claro                                                                                                                                        |

## 2. Arquitectura técnica

- **Frontend:** React + TypeScript. CodeMirror 6 como motor del editor, con un `EditorState` por pestaña para conservar deshacer/rehacer, cursor y selección al cambiar de pestaña. Sin resaltado de sintaxis en el editor, para mantener la sencillez del Bloc de notas.
- **Markdown:** `markdown-it` con soporte GFM, `highlight.js` solo para bloques de código y `DOMPurify` para sanear la salida.
- **Backend Rust:** lectura/escritura de archivos con codificación y saltos de línea, sesión y borradores, ajustes, archivos recientes, listado de fuentes del sistema y carga segura de imágenes locales para la vista previa.
- **Plugins de Tauri:** diálogos nativos de abrir/guardar, instancia única, portapapeles, apertura de enlaces externos y estado de ventana.
- **Seguridad:** CSP estricta, sin HTML crudo en Markdown, sin recursos remotos automáticos, sin acceso a shell y solo los permisos de Tauri estrictamente necesarios. Los enlaces externos se abren en el navegador predeterminado.

### Persistencia de la sesión

```text
%LOCALAPPDATA%\com.supernotas.notepad\
  settings.json
  session\session.json        ← pestañas, orden, activa, cursores, zoom, estados
  session\drafts\<id>.txt     ← contenido de cada pestaña en UTF-8
```

- El contenido se guarda en borradores separados con escritura atómica y un retardo corto (~500 ms); se fuerza el volcado al cambiar de pestaña y al cerrar.
- `session.json` guarda metadatos: título, ruta, codificación, fin de línea, indicador de cambios sin guardar, hash/fecha del último guardado, cursor, scroll, zoom y estado de la vista previa.
- Al cerrar con X o Alt+F4 se intercepta el cierre, se vuelca lo pendiente y se cierra sin diálogos. Si fallara la escritura, se avisa con Reintentar / Cerrar de todos modos.
- Los borradores se guardan sin cifrar, igual que el Bloc de notas de Windows 11; conviene no usarlo para contraseñas.

### Restauración y archivos modificados fuera

- Las pestañas guardadas con cambios pendientes vuelven con su texto, su punto de modificación y su borrador intacto; el archivo en disco sigue sin tocarse.
- Si una pestaña estaba limpia y el archivo cambió mientras la app estaba cerrada, se recarga la versión del disco.
- Si hay cambios locales y el archivo también cambió fuera, se conserva el borrador y se marca conflicto; al pulsar Ctrl+S se ofrece Sobrescribir / Guardar como / Cancelar.
- Si el archivo desapareció, se conserva el texto y se avisa; al guardar se pide destino.
- Abrir un archivo ya abierto enfoca su pestaña. Guardar como sobre una ruta abierta en otra pestaña se bloquea con un aviso.

## 3. Comportamiento funcional

### Ventana, pestañas y menús

- Barra de título propia con pestañas integradas, botón `+`, arrastre para mover la ventana, doble clic para maximizar, controles minimizar/maximizar/cerrar al estilo Win11 y bordes redimensionables.
- Pestañas con título truncado, tooltip con la ruta completa, punto de cambios sin guardar que se convierte en X al pasar el ratón, cierre con clic central, arrastre para reordenar y desplazamiento horizontal cuando hay muchas.
- Pestañas nuevas: «Sin título», «Sin título 2», etc. Al guardar, el título pasa a ser el nombre del archivo.
- Cerrar la última pestaña cierra la ventana. Si esa pestaña tiene cambios, primero se aplica el diálogo de pestaña (Guardar / No guardar / Cancelar); tras cerrarla, la próxima apertura muestra una pestaña en blanco.
- Menús **Archivo, Editar, Ver** y botón de **Ajustes**, con menús desplegables propios, navegables por teclado.
- Clic derecho en el editor con menú contextual: Deshacer, Rehacer, Cortar, Copiar, Pegar, Eliminar y Seleccionar todo.

### Atajos

| Acción                                     | Atajo                                             |
| ------------------------------------------ | ------------------------------------------------- |
| Nueva pestaña                              | Ctrl+N y Ctrl+T                                   |
| Abrir / Guardar / Guardar como             | Ctrl+O / Ctrl+S / Ctrl+Shift+S                    |
| Imprimir                                   | Ctrl+P                                            |
| Cerrar pestaña                             | Ctrl+W                                            |
| Cambiar de pestaña                         | Ctrl+Tab, Ctrl+Shift+Tab, Ctrl+RePág, Ctrl+AvPág  |
| Ir a pestaña                               | Ctrl+1…8; Ctrl+9 va a la última                   |
| Reabrir pestaña cerrada                    | Ctrl+Shift+T                                      |
| Edición                                    | Ctrl+A, Ctrl+Z, Ctrl+Y y Ctrl+Shift+Z, Ctrl+X/C/V |
| Buscar / siguiente / anterior / reemplazar | Ctrl+F / F3 / Shift+F3 / Ctrl+H                   |
| Zoom                                       | Ctrl++ o Ctrl+=, Ctrl+-, Ctrl+0, Ctrl+rueda       |
| Vista previa Markdown                      | Ctrl+Shift+V (solo en archivos Markdown)          |
| Cerrar ventana                             | Alt+F4 o X                                        |

- Los atajos de edición los gestiona el editor; los de aplicación se capturan antes de que WebView2 pueda interpretarlos (evitando su buscar, imprimir, zoom o recargar propios).
- Zoom por pestaña, del 50 % al 300 % en pasos del 10 %, con 100 % por defecto; se guarda en la sesión.
- Ctrl+Shift+T reabre desde disco hasta las últimas 10 pestañas cerradas; no resucita borradores descartados con «No guardar» que nunca tuvieron archivo.

### Editor, archivos y búsqueda

- Ajuste de línea, números de línea opcionales, barra de estado y zoom; Tab inserta un tabulador real, sin autoindentación ni autocierre de signos.
- Barra de estado: Ln/Col, selección o total de caracteres, codificación, fin de línea y zoom. Codificación y fin de línea se pueden cambiar desde la barra y marcan el documento como modificado.
- Codificaciones: UTF-8, UTF-8 con BOM, UTF-16 LE, UTF-16 BE y ANSI (Windows-1252). Detección por BOM, validación UTF-8 estricta y ANSI como alternativa. Si ANSI no puede representar algún carácter, se avisa y se ofrece UTF-8 antes de guardar.
- Saltos de línea: CRLF, LF y CR. Se detectan y conservan; los nuevos documentos usan UTF-8 sin BOM y CRLF.
- Buscar y reemplazar: distinguir mayúsculas, palabra completa, envolver, contador de coincidencias, Reemplazar y Reemplazar todo (deshecho en un solo paso). Esc cierra la barra y devuelve el foco al editor. Sin expresiones regulares en esta versión.
- Arrastrar y soltar varios archivos sobre la ventana los abre como pestañas. Instancia única: abrir un archivo desde Explorer lo añade a la ventana existente; si la app no estaba abierta, restaura la sesión y añade el archivo como pestaña activa.
- Archivos recientes: hasta 15, con opción de limpiar la lista; si falta uno, se avisa y se elimina.
- Impresión: Ctrl+P imprime el texto plano del editor con la fuente configurada. Si la vista previa Markdown está abierta, Archivo ofrece además «Imprimir vista previa» para imprimir el Markdown renderizado.

### Vista previa Markdown

- Disponible solo en archivos con extensión `.md`, `.markdown` o `.mkd`. En el resto, el botón queda deshabilitado con explicación; al guardar como `.md` se habilita al momento.
- Panel derecho de solo lectura con divisor arrastrable (entre 25 % y 75 % del ancho, 50 % por defecto). El editor permanece siempre visible a la izquierda y se reajusta; al ocultar la vista previa vuelve a ocupar todo el ancho. El ancho se recuerda en Ajustes y el estado abierto/cerrado por pestaña en la sesión.
- Actualización en vivo con retardo de ~150–200 ms; editor y vista previa tienen scroll independiente.
- Renderiza títulos, listas, tablas, listas de tareas, citas, tachado, autollenlaces, bloques de código con resaltado y enlaces. Las casillas de tareas son de solo lectura.
- Imágenes locales relativas al archivo `.md` (PNG, JPEG, GIF, WebP, BMP, AVIF y SVG), con caché en memoria y límite de 10 MB. Si faltan, se muestra un marcador con el texto alternativo.
- HTML crudo deshabilitado y salida saneada con DOMPurify. Las imágenes remotas no se cargan: se muestra un marcador indicándolo. Los enlaces `http`, `https` y `mailto` se abren en el sistema; la ventana nunca navega fuera de la app.

### Ajustes e integración con Windows

- **Inicio:** continuar la sesión anterior (por defecto) o iniciar con una pestaña en blanco. Cambiar a lo segundo avisa de que los borradores de la sesión actual se descartarán en el próximo inicio.
- **Apariencia:** tema Sistema / Claro / Oscuro y fuente del editor (familia y tamaño; por defecto Consolas 11).
- **Editor:** ajuste de línea activado, números de línea desactivados y barra de estado visible por defecto.
- **Integración:** botón que abre la página de aplicaciones predeterminadas de Windows para elegir SuperNotas como app de `.txt`. El instalador registra a SuperNotas en «Abrir con» y ofrece la casilla de asociación; el Bloc de notas clásico no se elimina.

## 4. Fases de implementación

Cada fase deja la aplicación ejecutable, incluye sus pruebas y termina con una puerta de salida que debe cumplirse antes de pasar a la siguiente.

| Fase | Foco                              | Hito al cerrar                                         | Riesgo     |
| ---- | --------------------------------- | ------------------------------------------------------ | ---------- |
| 0    | Fundaciones y pruebas de riesgo   | Base técnica validada en Windows 10                    | Alto       |
| 1    | Shell visual, pestañas y menús    | Navegación y aspecto Win11 funcionando                 | Medio      |
| 2    | Editor y edición                  | Edición de texto completa en memoria                   | Medio      |
| 3    | Archivos y documentos             | Abrir, guardar e imprimir sin pérdida de datos         | Medio      |
| 4    | Sesión, cierre y recuperación     | **MVP funcional**: cerrar sin guardar y recuperar todo | Alto       |
| 5    | Vista previa Markdown e impresión | Funciones completas                                    | Medio-alto |
| 6    | Integración, QA y distribución    | Instalador + portable verificados                      | Medio      |

### Fase 0 — Fundaciones y reducción de riesgos

**Objetivo:** dejar el proyecto listo y resolver pronto lo que podría obligar a rehacer trabajo.

- Instalar Rust (toolchain MSVC mediante `rustup`); los Build Tools y WebView2 ya están.
- Crear el proyecto Tauri 2 + React + TypeScript + Vite, estructura de carpetas, scripts npm, ESLint/Prettier, `rustfmt`/`clippy`, Vitest, `cargo test` y esqueleto de Playwright.
- Configurar identificador `com.supernotas.notepad`, CSP inicial, capacidades mínimas de Tauri y ventana base.
- **Spikes técnicos:** barra de título personalizada en Windows 10 (arrastrar, redimensionar, doble clic, ajustar a bordes, botones), impresión desde WebView2, diálogos nativos, arrastrar y soltar archivos e instancia única con argumentos.
- Documentar decisión y plan alternativo si la barra personalizada falla.

**Entregable:** esqueleto de app que arranca en Windows 10 con la estrategia de barra de título decidida y una prueba de impresión funcionando.

**Puerta de salida:** build, lint y pruebas pasan; los cinco spikes están verificados en Windows 10 22H2.

### Fase 1 — Shell visual, pestañas y menús

**Objetivo:** construir toda la carcasa de la aplicación sin entrar aún en archivos ni sesión.

- Tokens de diseño claro/oscuro inspirados en Windows 11 y tema que sigue al sistema.
- Barra de título con pestañas integradas, botón `+`, controles de ventana y área de arrastre.
- Pestañas: «Sin título N», activa, cambio con teclado, cierre, clic central, punto de modificación, arrastre para reordenar y desbordamiento horizontal.
- Menús Archivo, Editar y Ver, botón de Ajustes y modal de Ajustes vacío; navegación completa por teclado.
- Registro central de comandos y atajos, con captura previa para anular los atajos propios de WebView2.
- Base del estado de pestañas/UI y sus pruebas unitarias.

**Entregable:** ventana Win11 con pestañas vacías, menús y cambio de tema.

**Puerta de salida:** todas las interacciones de pestañas y ventana funcionan en Windows 10; los atajos de la carcasa no disparan funciones del navegador.

### Fase 2 — Editor y edición

**Objetivo:** editor de texto plano completo, todavía sin tocar disco.

- CodeMirror 6 con un `EditorState` por pestaña para conservar deshacer/rehacer, cursor y selección.
- Ajuste de línea, números de línea opcionales, zoom por pestaña, fuente configurable y listado de fuentes del sistema.
- Barra de estado: Ln/Col, selección/caracteres, zoom, codificación y fin de línea (estos dos últimos solo informativos hasta la Fase 3).
- Buscar y reemplazar: mayúsculas, palabra completa, envolver, contador, Reemplazar, Reemplazar todo en un solo paso de deshacer, F3/Shift+F3 y Esc.
- Menú contextual del editor y portapapeles; Tab inserta tabulación real, sin autoindentación ni autocierre.
- Atajos de edición, zoom y vista; pruebas de componente y de lógica.

**Entregable:** editor completo en memoria con múltiples pestañas y atajos estándar.

**Puerta de salida:** cambiar de pestaña conserva historial y cursor; búsqueda/reemplazo y todos los atajos de edición funcionan sin interferencias de WebView2; un documento de 5 MB sigue siendo fluido.

### Fase 3 — Archivos y documentos

**Objetivo:** abrir, interpretar, guardar e imprimir archivos reales con seguridad.

- Backend Rust: detección y conversión UTF-8, UTF-8 con BOM, UTF-16 LE/BE y ANSI; CRLF, LF y CR; límite de 10 MB y rechazo de binarios.
- Abrir, Guardar y Guardar como con diálogos nativos; `.txt` por defecto; detección de archivo ya abierto; bloqueo de Guardar como sobre otra pestaña.
- Seguimiento de cambios sin guardar; Ctrl+S solo escribe cuando el usuario lo pide.
- Cambio de codificación y fin de línea desde la barra de estado, con aviso si ANSI pierde caracteres.
- Archivos recientes (15), arrastrar y soltar, instancia única y apertura desde argumentos/Explorer.
- Impresión de texto plano con Ctrl+P.

**Entregable:** SuperNotas ya es un bloc de notas de archivos utilizable.

**Puerta de salida:** archivos de prueba en todas las codificaciones y saltos de línea sobreviven a abrir–editar–guardar; el disco solo cambia con una acción explícita; recientes, drag & drop, argv e impresión funcionan.

### Fase 4 — Sesión, cierre y recuperación

**Objetivo:** cumplir el requisito central: cerrar sin guardar y encontrar todo al reabrir.

- Almacén de sesión: `session.json` + borradores por pestaña, escritura atómica, copia de respaldo y versionado del esquema.
- Volcado con retardo (~500 ms) y forzado al cambiar de pestaña o cerrar.
- Interceptar X/Alt+F4, volcar lo pendiente y cerrar sin diálogos; manejo del fallo de escritura.
- Restauración al inicio: pestañas, orden, activa, texto, cursor, scroll, zoom y estado de modificación; ajuste para continuar sesión o iniciar en blanco.
- Diálogo de pestaña modificada: Guardar / No guardar / Cancelar; Cancelar en Guardar como mantiene la pestaña abierta.
- Cierre de la última pestaña: aplica el diálogo si está modificada y después cierra la ventana; una sesión sin pestañas abre una nueva en blanco.
- Conflictos por cambios externos, archivos desaparecidos, recientes inválidos y pila de Ctrl+Shift+T para pestañas cerradas.
- Persistencia de tamaño, posición y estado maximizado de la ventana.

**Entregable:** **MVP funcional** que ya satisface la petición original completa salvo Markdown.

**Puerta de salida:** se cumplen los criterios de aceptación 1, 2, 3, 4 y 6; pruebas de restauración, cierre, cancelación, conflictos y recuperación tras matar el proceso.

### Fase 5 — Vista previa Markdown e impresión completa

**Objetivo:** añadir la vista previa de solo lectura y la impresión renderizada.

- Disponible solo en `.md`, `.markdown` y `.mkd`; botón y Ctrl+Shift+V deshabilitados en el resto y habilitados al guardar como Markdown.
- Panel derecho redimensionable (25–75 %, 50 % por defecto), editor siempre visible que se reajusta; ancho persistente y estado abierto/cerrado por pestaña.
- Renderizado en vivo con retardo de 150–200 ms y scroll independiente.
- GFM con tablas, tareas de solo lectura, tachado, autollenlaces, citas, resaltado de código y enlaces externos en el navegador.
- HTML crudo deshabilitado, DOMPurify, bloqueo de imágenes remotas y apertura segura de enlaces.
- Imágenes locales relativas mediante comando Rust con validación de tipo y tamaño, caché en memoria y marcador si faltan.
- «Imprimir vista previa» cuando el panel está abierto, reutilizando el contenedor de impresión.

**Entregable:** documentos Markdown editables con vista previa fiel lado a lado.

**Puerta de salida:** criterio de aceptación 5 y pruebas de seguridad contra scripts, HTML crudo, imágenes remotas y navegación interna; el editor nunca queda oculto ni tapado.

### Fase 6 — Acabados, QA y distribución

**Objetivo:** convertir el MVP en una versión instalable y entregable.

- Completar Ajustes (inicio, tema, fuente, ajustes de editor, ancho de vista previa, restablecer), diálogo Acerca de y textos de error.
- Integración opcional con `.txt`: alta en «Abrir con» desde el instalador y botón que abre Aplicaciones predeterminadas de Windows.
- Repaso de accesibilidad (foco visible, roles ARIA, navegación por teclado, contraste) y pulido visual.
- Completar la matriz de pruebas: unitarias, componente, Playwright con IPC simulado, `cargo test` y pruebas nativas.
- Icono, metadatos de versión, README y guía de uso.
- Generar instalador NSIS por usuario y ejecutable portable; incluir arranque de WebView2 en el instalador.
- Probar instalación limpia, desinstalación y portable en Windows 10 22H2.

**Entregable:** versión 1.0 con instalador, portable, documentación y pruebas completas.

**Puerta de salida:** pasan los 7 criterios de aceptación; instalador y portable funcionan en una instalación limpia; árbol limpio y etiqueta de versión creada.

## 5. Pruebas y criterios de aceptación

- **Unitarias:** Vitest + Testing Library para estado, pestañas, atajos, ajustes y renderizado Markdown; `cargo test` para códecs, detección, rutas, sesión y escritura atómica.
- **UI con IPC simulado:** Playwright para flujos de pestañas, sesión, búsqueda, ajustes y vista previa.
- **Nativas:** comprobaciones reales de diálogos, impresión, drag & drop, cierre y restauración; si es viable, WebdriverIO + `tauri-driver`.
- **Criterios clave de aceptación:**
  1. Escribir en «Sin título», cerrar con Alt+F4 y reabrir: el texto, la pestaña y el cursor están ahí, sin diálogos.
  2. Abrir un archivo, editarlo y cerrar con X: el archivo del disco no cambia; al reabrir están los cambios con su punto de modificación; Ctrl+S los guarda con la codificación y saltos de línea originales.
  3. Cerrar una pestaña modificada pregunta; Cancelar la mantiene, Guardar respeta cancelar el diálogo de guardado y No guardar la cierra sin tocar el disco.
  4. Todos los atajos funcionan con el foco en el editor, en la barra de búsqueda o en la vista previa, sin que WebView2 abra sus propios diálogos.
  5. Un `.md` muestra la vista previa solo en las extensiones permitidas, el editor se reajusta, la vista previa se actualiza en vivo y bloquea HTML crudo, scripts e imágenes remotas.
  6. Archivos UTF-8/UTF-16/ANSI y CRLF/LF/CR sobreviven a abrir, editar y guardar; los archivos de más de 10 MB o binarios se rechazan con un aviso claro.
  7. Instalador y portable funcionan en Windows 10 22H2 y los datos quedan en `%LOCALAPPDATA%`.

## 6. Riesgos y supuestos

- **Rust:** se instaló la toolchain estable MSVC (1.100.1) con `rustup` durante la Fase 0; los Build Tools de Visual Studio 2026 y WebView2 159 ya estaban disponibles.
- **Barra de título e impresión WebView2:** son los dos riesgos técnicos principales; se validan primero para no construir encima de una base frágil.
- **Portable:** requiere WebView2 en el equipo de destino; el instalador incluye el instalador de arranque de WebView2 si falta.
- **Privacidad:** los borradores locales no van cifrados; se puede desactivar la restauración en Ajustes.
- **Privacidad de los artefactos:** los binarios de entrega se compilan con remapeo de rutas del equipo de compilación (`scripts/build-release.ps1`) y se auditan antes de distribuirse (`scripts/audit-artifacts.ps1`); ningún dato del equipo de desarrollo queda incrustado en los ejecutables.
- **Supuestos:** límite de 10 MB, Ctrl+Shift+V para la vista previa, zoom por pestaña del 50 % al 300 %, la última pestaña modificada pregunta antes de cerrar la ventana y no hay regex, autoguardado en disco de archivos del usuario, nube, actualizaciones automáticas ni resaltado de sintaxis en el editor.
