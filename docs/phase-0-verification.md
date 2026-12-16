# Fase 0 — Verificación técnica

Registro de entorno, spikes y decisiones tomadas durante la Fase 0. Se ejecutó en el equipo real con Windows 10 22H2.

## Estado de la puerta de salida

La base, las comprobaciones automáticas y los spikes de barra de título, diálogos, instancia única y eventos de arrastrar y soltar están verificados. La sesión de Windows permaneció bloqueada durante la validación, por lo que quedan **tres comprobaciones interactivas pendientes**, aceptadas para quedar documentadas:

1. Redimensionar la ventana con ratón real desde el borde derecho y la esquina inferior derecha.
2. Arrastrar un archivo real desde el Explorador de Windows y soltarlo sobre la ventana.
3. Abrir, comprobar y cerrar el diálogo de impresión del sistema desde «Imprimir prueba».

El detalle de cada una está en la sección correspondiente de este documento.

## Entorno verificado

| Herramienta               | Versión / resultado                           |
| ------------------------- | --------------------------------------------- |
| Sistema operativo         | Windows 10 Enterprise 22H2, compilación 19045 |
| Arquitectura              | x64                                           |
| Node.js / npm             | 24.14.1 / 11.17.0                             |
| Rust                      | 1.100.1 (stable, `x86_64-pc-windows-msvc`)    |
| rustfmt / clippy          | 1.11.0 / 0.1.100                              |
| Visual Studio Build Tools | 2026 con herramientas C++ x64                 |
| WebView2 Runtime          | 159.0.4402.55                                 |
| Tauri CLI / crate         | 2.13.1                                        |
| React / Vite / TypeScript | 19.3.1 / 8.4.4 / 6.0.3                        |
| Vitest / Playwright       | 5.1.2 / 1.66.0                                |

Rust se instaló con `rustup` (perfil mínimo + `rustfmt` + `clippy`) y quedó disponible en `%USERPROFILE%\.cargo\bin`.

## Resultados de los spikes

### 1. Barra de título personalizada

**Decisión: se mantiene la barra propia sin marco nativo.** No hace falta el plan alternativo de barra nativa.

- `decorations: false` y `shadow: true`. El área de cliente mide 980×680 y la ventana exterior 996×688; el margen extra de 8 px por lado corresponde a la sombra.
- Arrastre y doble clic en la zona libre mediante `data-tauri-drag-region`. Tauri inyecta el script que llama a `start_dragging` e `internal_toggle_maximize`.
- Permisos necesarios en `capabilities/default.json`: `core:window:allow-start-dragging`, `core:window:allow-internal-toggle-maximize`, `core:window:allow-minimize`, `core:window:allow-toggle-maximize`, `core:window:allow-close`, `core:window:allow-is-maximized`, `core:window:allow-start-resize-dragging` y `core:window:allow-set-focus`.
- Ocho zonas de redimensionado propias (4 bordes y 4 esquinas) que llaman a `startResizeDragging`.
- Los botones minimizar, maximizar/restaurar y cerrar son HTML/CSS; el estado maximizado se sincroniza con `onResized` + `isMaximized`.

**Comprobaciones realizadas**

- [x] Arrastrar la barra mueve la ventana: posición exterior 470,180 → 570,230 (Δ +100, +50) con ratón real sintetizado.
- [x] Doble clic en la zona libre maximiza: cliente 980×680 → 1920×1040 y estado de interfaz «Maximizada».
- [x] Segundo doble clic restaura: vuelve a 980×680 y estado «Normal».
- [x] Botón maximizar: ventana maximizada y botón convertido en «Restaurar».
- [x] Botón restaurar: vuelve al tamaño y posición anteriores.
- [x] Botón minimizar: ventana minimizada; `ShowWindow(SW_RESTORE)` la restaura.
- [x] Botón cerrar: termina el proceso con código 0.
- [ ] Redimensionar desde el borde derecho y la esquina inferior derecha con ratón real. El código está conectado; la sesión de escritorio se bloqueó durante esta comprobación y queda pendiente de repetirla con el escritorio desbloqueado.

### 2. Diálogos nativos

**Decisión: `tauri-plugin-dialog` 2.9.0.**

- [x] «Abrir archivos» se abre como diálogo nativo modal.
- [x] Selección múltiple de dos archivos devuelve ambas rutas.
- [x] Cancelar el diálogo devuelve lista vacía y limpia el resultado anterior.
- [x] «Guardar como» se abre y devuelve la ruta elegida.
- [x] Permisos `dialog:allow-open` y `dialog:allow-save` cubren lo necesario.

Las pruebas se automatizaron con mensajes Win32 a los controles del diálogo porque el escritorio se bloqueó de forma intermitente durante la sesión; el plugin y el diálogo reales son los de Windows.

### 3. Instancia única y argumentos

**Decisión: `tauri-plugin-single-instance` 2.5.5.**

- [x] Un archivo pasado como argumento al arrancar aparece en la interfaz como archivo recibido; las rutas relativas se resuelven contra el directorio actual y se deduplican.
- [x] Lanzar una segunda instancia con otro archivo hace que el segundo proceso termine con código 0.
- [x] La primera instancia sigue viva y recibe el evento `second-instance-open`; el archivo transferido aparece en la tarjeta «Instancia única» de la interfaz.
- [x] Pruebas unitarias Rust para extracción, resolución y deduplicación de argumentos.

### 4. Arrastrar y soltar

**Decisión: `dragDropEnabled: true` y `getCurrentWebview().onDragDropEvent`.**

- [x] Evento `enter`: la zona de soltar se marca activa y muestra «Suelta los archivos ahora».
- [x] Evento `over`: se mantiene el estado activo.
- [x] Evento `drop`: se desactiva el resaltado y se listan todas las rutas recibidas.
- [x] Evento `leave`: se desactiva el resaltado.
- [ ] Arrastrar realmente un archivo desde el Explorador de Windows y soltarlo sobre la ventana. Los eventos se inyectaron con el mismo mecanismo de eventos de Tauri (`tauri://drag-*`); la prueba con ratón físico queda pendiente por el bloqueo del escritorio.

### 5. Impresión desde WebView2

**Decisión: comando Rust `print_main_window` que llama a `WebviewWindow::print()` de Tauri.**

- [x] El comando compila, está registrado y la interfaz lo invoca.
- [x] La hoja `@media print` oculta la interfaz y deja solo el texto de prueba.
- [ ] Abrir el diálogo de impresión del sistema, comprobar la vista previa y cerrarlo sin bloquear la aplicación. Al pulsar «Imprimir prueba» con la sesión de Windows bloqueada, la llamada de impresión queda esperando al escritorio interactivo; hay que repetirla con la sesión desbloqueada antes de cerrar la puerta de la Fase 0.

## CSP y seguridad inicial

- CSP de producción: `default-src 'self'; connect-src ipc: http://ipc.localhost; img-src 'self' asset: http://asset.localhost data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:`.
- CSP de desarrollo añade `ws://localhost:1420 http://localhost:1420` para HMR.
- Capacidades mínimas: `core:default`, permisos de ventana enumerados arriba y diálogos.
- Sin errores ni avisos de consola en las ejecuciones nativas de la spike.
- Identificador final `com.supernotas.notepad` (se evita el sufijo `.app` que Tauri desaconseja).

## Calidad y compilación

| Comprobación                                                                     | Resultado                                              |
| -------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `npm run typecheck`                                                              | Pasa                                                   |
| `npm run lint`                                                                   | Pasa                                                   |
| `npm run format:check`                                                           | Pasa                                                   |
| `npm test` (6 pruebas, 2 archivos)                                               | Pasa                                                   |
| `npm run test:e2e` (Edge, 1 prueba)                                              | Pasa                                                   |
| `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check`                      | Pasa                                                   |
| `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` | Pasa                                                   |
| `cargo test --manifest-path src-tauri/Cargo.toml` (2 pruebas)                    | Pasa                                                   |
| `npm run tauri build -- --no-bundle`                                             | Pasa; genera `src-tauri/target/release/supernotas.exe` |

## Notas para las siguientes fases

- La aplicación de validación se sustituirá por la interfaz real en la Fase 1; la configuración de ventana, CSP, plugins y permisos se conserva.
- Las pruebas nativas de esta fase se apoyaron en WebView2 con depuración remota y automatización Win32. La variable `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` solo se usó en las pruebas, nunca en la configuración de la app.
- El escritorio de la máquina se bloqueó de forma intermitente durante la validación, lo que impidió completar las tres comprobaciones con ratón/diálogo marcadas como pendientes.
