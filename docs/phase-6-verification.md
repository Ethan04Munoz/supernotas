# Fase 6 — Verificación de acabados, QA y distribución

Registro de lo construido y de las comprobaciones de la Fase 6 (Ajustes completos, diálogo Acerca de, integración opcional con `.txt`, accesibilidad, icono, metadatos, instalador NSIS y ejecutable portable). Se ejecutó en el equipo real con Windows 10 22H2 sin usar el ratón físico: toda la validación fue por código, con pruebas automáticas, Playwright y la ventana real de la aplicación controlada mediante WebView2 con depuración remota.

## Estado de la puerta de salida

La puerta de salida de la Fase 6 se cumple y la **versión 1.0.0** queda completada:

- **Ajustes completos:** Apariencia (tema), Inicio, Editor (fuente, tamaño y opciones de ajuste de línea, números de línea y barra de estado), Vista previa de Markdown (ancho 25–75 %), Integración con Windows (botón que abre Aplicaciones predeterminadas) y Restablecer con confirmación que conserva pestañas, archivos, borradores y asociaciones.
- **Acerca de:** nuevo diálogo accesible desde Archivo → Acerca de SuperNotas con nombre, versión 1.0.0, descripción, privacidad y tecnologías; foco atrapado y restaurado.
- **Integración opcional con `.txt`:** el instalador registra siempre SuperNotas en «Abrir con» y en Aplicaciones predeterminadas sin cambiar la aplicación predeterminada; ofrece una página con la casilla **Asociar SuperNotas con archivos .txt**. Al marcarla se registra la clase predeterminada de `.txt` guardando la anterior para restaurarla al desinstalar. El Bloc de notas clásico no se elimina ni se modifica.
- **Instalador y portable:** `SuperNotas_1.0.0_x64-setup.exe` es un instalador NSIS por usuario en español que instala en `%LOCALAPPDATA%\SuperNotas`, incluye el arranque de WebView2 (`embedBootstrapper`) y no requiere administrador. `SuperNotas_1.0.0_portable.exe` funciona sin instalación. Ambos guardan los datos en `%LOCALAPPDATA%\com.supernotas.notepad\`.
- **Acabados:** icono propio en SVG con todas las variantes generadas (ICO, ICNS, PNG y logotipos de Windows) y favicon actualizado, versión 1.0.0 sincronizada en todos los metadatos, textos de error revisados, README y guía de uso completos.
- **Criterios de aceptación:** las pruebas de regresión de las fases 1–5 siguen superando los criterios 1–6, y el criterio 7 se verificó de forma nativa con instalación limpia, ejecución, desinstalación, asociación opcional y portable.

Siguen pendientes las **tres comprobaciones interactivas** heredadas de la Fase 0 (redimensionar con ratón físico, arrastrar y soltar desde el Explorador con ratón físico y el diálogo de impresión del sistema abierto manualmente), más el arrastre con ratón físico de pestañas y del divisor de la vista previa para la QA final. La página interactiva del instalador se compiló en el guion NSIS generado y su lógica de asociación se validó de forma nativa con la opción desatendida equivalente `/ASSOC`.

## Qué incluye la fase

### Ajustes completos y diálogo Acerca de

- `src/components/SettingsDialog.tsx` añade:
  - **Editor → Opciones de edición** con casillas accesibles y descripción para **Ajuste de línea**, **Números de línea** y **Barra de estado**, sincronizadas con el menú Ver y el editor.
  - **Integración con Windows** con explicación de la integración con `.txt` y el botón **Abrir aplicaciones predeterminadas**.
  - **Restablecer** con descripción y botón **Restablecer ajustes…**.
  - El texto de nota final se actualizó para indicar que la codificación y el fin de línea se cambian desde la barra de estado y que los datos se guardan solo en el equipo.
- `src/App.tsx` incorpora el restablecimiento con confirmación mediante el diálogo existente: Cancelar es la acción enfocada por defecto y, al confirmar, se restauran tema, inicio, opciones del editor, fuente, tamaño y ancho de vista previa a los valores predeterminados, se actualiza el estado y se persiste, sin cerrar pestañas ni tocar archivos, borradores o asociaciones de Windows. El foco vuelve al botón de restablecer al cerrar la confirmación y se muestra el aviso «Ajustes restablecidos.».
- Se añadió el comando `app.about` en Archivo → **Acerca de SuperNotas**. `src/components/AboutDialog.tsx` muestra el icono, el nombre, «Versión 1.0.0», la descripción, la política de privacidad (datos solo locales, sin envío a Internet ni actualizaciones automáticas) y las tecnologías, con `role="dialog"`, `aria-modal`, `aria-labelledby`, `aria-describedby`, `Escape`, cierre al pulsar el fondo, trampa de foco y restauración del foco anterior.
- `src/app/version.ts` centraliza `APP_NAME`, `APP_VERSION` («1.0.0») y `APP_DESCRIPTION`.
- Se revisaron los textos de error: el mensaje genérico de `fileErrorMessage` pasa a «Ha ocurrido un error inesperado.» y los errores de apertura de Aplicaciones predeterminadas se muestran como aviso temporal con el detalle devuelto por el sistema.

### Integración con Windows y asociación opcional

- `src/lib/platform.ts` expone `openDefaultAppsSettings()`, que invoca el comando Rust `open_default_apps_settings` dentro de Tauri y rechaza con el aviso de solo escritorio fuera de la aplicación.
- `src-tauri/src/lib.rs` implementa `open_default_apps_settings` con el crate `open` y la característica `shellexecute-on-windows` (ShellExecuteExW directo, sin consola) abriendo `ms-settings:defaultapps`. Un error devuelve «No se pudieron abrir las aplicaciones predeterminadas de Windows: …». Se añadió una prueba unitaria de la URI.
- `src-tauri/tauri.conf.json` configura el instalador NSIS:
  - `installMode: currentUser` (instalación por usuario en `%LOCALAPPDATA%\SuperNotas`).
  - `languages: ["Spanish"]` para la interfaz del instalador.
  - `webviewInstallMode: { type: "embedBootstrapper", silent: true }` para incluir el arranque de WebView2 en el ejecutable del instalador.
  - Metadatos de producto y versión 1.0.0, publicador y copyright.
- `src-tauri/nsis/installer.nsi` es la plantilla NSIS de Tauri 2.13.1 adaptada para incluir la página personalizada **Integración con Windows** entre la selección de carpeta y la instalación y para reconocer `/ASSOC` en instalaciones desatendidas. Los hooks se incluyen después de declarar las variables base para que la página pueda consultar `$PassiveMode` y `$UpdateMode` sin advertencias.
- `src-tauri/nsis/hooks.nsh` implementa la integración:
  - **Siempre al instalar:** registra el ProgID `SuperNotas.txt` con descripción, icono, verbo «Abrir con SuperNotas» y comando `"$INSTDIR\supernotas.exe" "%1"`; lo añade a `HKCU\Software\Classes\.txt\OpenWithProgids`; registra `Applications\supernotas.exe` con `SupportedTypes` `.txt`; y declara `Software\SuperNotas\Capabilities` con `ApplicationName`, descripción, `FileAssociations\.txt = SuperNotas.txt` y la entrada en `Software\RegisteredApplications`.
  - **Casilla de asociación:** si el usuario la marca (o se pasa `/ASSOC` en modo desatendido), guarda la clase predeterminada anterior de `.txt` en `Software\SuperNotas\Integration\PreviousTxtClass` y establece `HKCU\Software\Classes\.txt` en `SuperNotas.txt`, marcando `AssociatedTxt = 1`. Si se desmarca o no se marca, no se crea ninguna asociación predeterminada; si una instalación anterior la había creado y se desmarca, restaura la clase anterior. En actualizaciones desatendidas se conserva el estado salvo indicación explícita.
  - **Desinstalación:** si la clase `.txt` sigue apuntando a SuperNotas, restaura la clase anterior (o elimina el valor si antes no existía); elimina el valor de `OpenWithProgids`, el ProgID, la entrada de Aplicaciones, la de Aplicaciones registradas, las claves de capacidades e integración, la clave de instalación de SuperNotas y los espacios vacíos; notifica el cambio con `SHChangeNotify`. En actualizaciones no elimina la integración antes de reinstalarla.
  - El Bloc de notas clásico (`notepad.exe` y la clase `txtfile`) nunca se modifica ni se elimina.

### Accesibilidad, pulido visual e icono

- Se añadieron estilos `:focus-visible` coherentes para botones de diálogo, casillas de opciones de edición, rango de ancho de vista previa, opciones de búsqueda y botones generales; anchuras de diálogo específicas para Ajustes (500 px), mensajes (450 px) y Acerca de (450 px), con el cuerpo desplazable cuando la ventana es baja.
- Las casillas de las opciones de edición usan `label` asociado y `aria-describedby` hacia su descripción; el botón de integración y el de restablecer describen su acción; el botón Cancelar de la confirmación de restablecimiento recibe el foco inicial; las regiones de Ajustes están etiquetadas con `aria-labelledby`; el aviso de resultado usa `role="status"`.
- Se revisó el contraste de los tokens claro/oscuro existentes, los estados deshabilitados y los indicadores de foco, y se mantuvo el soporte de movimiento reducido.
- `src-tauri/icons/icon.svg` define el icono de la aplicación (cuadrado redondeado con degradado azul, hojas superpuestas y renglones). Se generaron con `tauri icon` todas las variantes de Windows, macOS y PNG (`32x32`, `128x128`, `128x128@2x`, `icon.png`, `icon.ico`, `icon.icns`, logotipos `Square*` y `StoreLogo`), y se actualizó `public/favicon.svg` y el icono SVG del componente `SuperNotasIcon`.
- Se revisaron y actualizaron `README.md` y la nueva guía de uso [`docs/user-guide.md`](./user-guide.md).

### Versión, metadatos y artefactos

- Versión **1.0.0** sincronizada en `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, `src-tauri/tauri.conf.json` y `src/app/version.ts`; una prueba automática comprueba la coherencia y la configuración de empaquetado.
- Artefactos generados en `artifacts/` (carpeta ignorada por git), regenerados con la corrección de privacidad descrita al final:
  - `SuperNotas_1.0.0_x64-setup.exe` — 3 847 930 bytes, SHA-256 `752E424874B69BD14FB43ACDC8229C5839ADCABFDCE66573C8D75A0FAAB7C979`.
  - `SuperNotas_1.0.0_portable.exe` — 5 433 856 bytes, SHA-256 `0780A325D5AE1F8D68D1D6B2D45C6F5561BA7F4556A0E3A3FEE5782FD9E6AA73`.
- El instalador se compiló sin advertencias de `makensis`; el guion generado contiene `INSTALLWEBVIEW2MODE "embedBootstrapper"`, la ruta al arranque `MicrosoftEdgeWebview2Setup.exe` y la página personalizada de integración.
- La etiqueta de versión `v1.0.0` marca el commit final de la fase.

## Comprobaciones automáticas

| Comprobación                                                                     | Resultado                                                                                         |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `npm run typecheck`                                                              | Pasa                                                                                              |
| `npm run lint`                                                                   | Pasa (0 avisos)                                                                                   |
| `npm run format:check`                                                           | Pasa                                                                                              |
| `npm test`                                                                       | 142 pruebas en 18 archivos                                                                        |
| `npm run test:e2e`                                                               | 34 pruebas Playwright (10 de editor, 8 de archivos, 7 de sesión, 8 de shell y 1 de accesibilidad) |
| `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check`                      | Pasa                                                                                              |
| `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` | Pasa                                                                                              |
| `cargo test --manifest-path src-tauri/Cargo.toml`                                | 22 pruebas (9 de archivos, 6 de sesión, 3 de imágenes y 4 de argumentos/fuentes/URI)              |
| `npm run tauri build`                                                            | Pasa; genera `supernotas.exe` y `SuperNotas_1.0.0_x64-setup.exe` (3,67 MiB)                       |

Cobertura nueva de la fase:

- **Metadatos y empaquetado (`src/app/version.test.ts`, 3 pruebas):** sincronización de la versión 1.0.0 en frontend, npm, Cargo y Tauri; configuración NSIS por usuario, idioma español, WebView2 embebido, plantilla y hooks sin `fileAssociations` automático; presencia de la página y opción `/ASSOC`; existencia de iconos, fuente SVG y favicon.
- **Ajustes y Acerca de (`src/App.test.tsx`, 2 pruebas nuevas):** toggles de opciones de edición con efecto en barra de estado y menú Ver, apertura del botón de integración con aviso fuera de Tauri, confirmación de restablecimiento con Cancelar y Restablecer, y diálogo Acerca de con versión 1.0.0, trampa de foco, Escape y restauración de foco.
- **Sesión y ajustes (`src/Session.test.tsx`, 2 pruebas nuevas):** restablecimiento completo con persistencia de valores predeterminados sin cerrar pestañas ni perder el texto modificado; apertura de Aplicaciones predeterminadas mediante el puente simulado y aviso de error si falla.
- **Errores (`src/files/files.test.ts`):** mensaje genérico actualizado a «Ha ocurrido un error inesperado.».
- **Puente de plataforma (`tests/unit/platform.test.ts`):** rechazo de `openDefaultAppsSettings` fuera de Tauri con el aviso de aplicación de escritorio.
- **Rust (`src-tauri/src/lib.rs`):** prueba de la URI `ms-settings:defaultapps` para Aplicaciones predeterminadas.
- **Playwright (`tests/e2e/session.spec.ts`, `tests/e2e/accessibility.spec.ts`):** flujo completo de Ajustes con opciones de edición, barra de estado, integración simulada, cancelación y confirmación de restablecimiento, persistencia de valores, menú Ver, apertura de Acerca de y foco; comprobación de que todos los controles visibles de shell, Ajustes y Acerca de tienen nombre accesible.
- Las 135 pruebas unitarias y 32 pruebas Playwright anteriores siguen pasando con las expectativas actualizadas.

## Verificación nativa en Windows 10 22H2

Se ejecutó una batería nativa de código sobre los artefactos finales: **102 comprobaciones, todas correctas**, sin errores de consola. Los datos previos de la aplicación se respaldaron y restauraron; el registro de asociación y la instalación temporal se limpiaron al terminar, quedando `.txt` apuntando de nuevo a `txtfile` y sin claves de SuperNotas.

Resultados observados:

- **Metadatos y empaquetado:** el portable y el instalador informan `ProductName=SuperNotas`, `FileVersion=1.0.0`, `ProductVersion=1.0.0` y copyright «Copyright (c) 2026 SuperNotas»; el portable incluye `CompanyName=SuperNotas`. El guion NSIS generado contiene `INSTALLWEBVIEW2MODE "embedBootstrapper"`, la página personalizada `Page custom AssociateTxtPage AssociateTxtPageLeave`, la opción `/ASSOC` y la ruta del arranque `MicrosoftEdgeWebview2Setup.exe` presente en disco.
- **Portable:** copiado a una carpeta temporal con espacios en el nombre y ejecutado sin instalación. Abrió el archivo pasado como argumento (`portable.txt`), mostró Acerca de con «Versión 1.0.0» y su icono, y abrió Ajustes con las seis secciones nuevas, foco inicial en Cerrar ajustes y valores predeterminados correctos. Las casillas de opciones de edición ocultaron y restauraron la barra de estado. El botón de Aplicaciones predeterminadas ejecutó el comando nativo sin mostrar aviso de error. La confirmación de restablecimiento enfocó Cancelar, conservó los valores al cancelar y restauró tema Sistema, inicio continuar, fuente Consolas 14, ancho 50 % y casillas predeterminadas al confirmar, con el aviso «Ajustes restablecidos.». `settings.json` quedó en `%LOCALAPPDATA%\com.supernotas.notepad\` con esos valores; al editar se escribió el borrador en `session\drafts\tab-1.txt`, el archivo del disco no cambió y al cerrar la ventana el proceso terminó con código 0. Un segundo lanzamiento del portable restauró el borrador editado y el punto de modificación sin tocar el disco.
- **Instalación limpia sin asociación (`/S`):** el instalador terminó con código 0, creó `%LOCALAPPDATA%\SuperNotas\supernotas.exe` y `uninstall.exe`, los accesos directos de escritorio y menú Inicio, las claves de desinstalación con versión 1.0.0 y publicador SuperNotas, `OpenWithProgids`, el ProgID con comando `"…\supernotas.exe" "%1"`, `Applications\supernotas.exe\SupportedTypes`, `Capabilities\FileAssociations` y `RegisteredApplications`. La clase predeterminada de `.txt` siguió siendo `txtfile`, no se creó el valor de asociación en `HKCU\Software\Classes\.txt`, y `notepad.exe` y la clase `txtfile` permanecieron intactos. La aplicación instalada abrió un `.txt` pasado por argumento, mostró Acerca de 1.0.0, cerró con código 0 y guardó sus datos en `%LOCALAPPDATA%\com.supernotas.notepad\`.
- **Desinstalación sin asociación:** el desinstalador silencioso terminó con código 0, eliminó la carpeta de instalación, ambos accesos directos, el ProgID, el valor de `OpenWithProgids`, `Applications\supernotas.exe`, `RegisteredApplications`, `Capabilities`, `Integration`, la clave de desinstalación y la clave de instalación de SuperNotas. Los datos de la aplicación se conservaron (el borrado es opcional en el desinstalador), `.txt` siguió apuntando a `txtfile` y el Bloc de notas clásico permaneció presente con su comando original.
- **Instalación con asociación (`/S /ASSOC`, equivalente desatendido de marcar la casilla):** `HKCU\Software\Classes\.txt` y `HKCR\.txt` pasaron a `SuperNotas.txt`, `AssociatedTxt` quedó en `1` con la clase anterior registrada, y el Bloc de notas clásico y su comando `txtfile` siguieron intactos. La desinstalación restauró `.txt` a `txtfile`, eliminó el valor de `HKCU\Software\Classes\.txt`, el ProgID, la integración y los accesos directos, manteniendo `notepad.exe` y el comando de `txtfile`.
- **Limpieza final:** no quedaron carpeta de instalación, claves de SuperNotas ni valores de asociación; `%LOCALAPPDATA%\com.supernotas.notepad\` volvió a su estado previo y `.txt` apunta a `txtfile`.

## Incidencias y decisiones resueltas durante la fase

- Tauri `fileAssociations` escribe siempre la asociación predeterminada de `.txt` al instalar, lo que habría cambiado la aplicación predeterminada sin permiso. Se optó por no usar esa opción y registrar la integración mediante hooks NSIS propios con página opcional, «Abrir con» siempre disponible y asociación predeterminada solo tras marcar la casilla.
- El primer guion NSIS incluía los hooks antes de las declaraciones `Var` de la plantilla, lo que hacía que `$PassiveMode` se tratara como constante desconocida. Se movió la inclusión de los hooks después de las variables base y el instalador se recompiló sin advertencias.
- Las descripciones con caracteres españoles en los hooks se guardaron con BOM UTF-8 para que `makensis` las compile correctamente; se comprobó en el Registro que `ApplicationDescription` contiene el código Unicode de la `ñ` y no caracteres corruptos.
- El instalador conservaba la clave `HKCU\Software\SuperNotas\SuperNotas` tras desinstalar; se añadió su limpieza (y la de la clave padre si queda vacía) en `NSIS_HOOK_POSTUNINSTALL`, y se verificó que no quedan claves de SuperNotas.
- El copyright del instalador se dejó en ASCII (`Copyright (c) 2026 SuperNotas`) para evitar problemas de codificación en el guion NSIS generado.
- La comprobación de borradores del portable se ajustó para esperar a que el volcado con retardo contuviera el texto editado, en lugar de leer la primera versión no vacía del archivo.

## Corrección de privacidad de los artefactos (post-1.0.0)

Una auditoría de los binarios de la entrega detectó que el ejecutable de la aplicación incrustaba rutas absolutas del equipo de compilación: rustc embebe la ruta de origen de cada ubicación de pánico y las dependencias del registry de Cargo se compilan desde una ruta absoluta dentro del perfil del usuario. En total, 205 rutas de 52 dependencias (`…\.cargo\registry\src\index.crates.io-…`) aparecían en el portable y, comprimidas dentro del payload LZMA, en el instalador NSIS, revelando el nombre de la cuenta de Windows que compiló. El resto de la auditoría estuvo limpio: metadatos de versión genéricos (`SuperNotas` y copyright sin datos personales), binarios sin firmar (una firma Authenticode con certificado personal incrustaría el nombre real), sin sourcemaps en `dist/`, iconos sin metadatos de texto, sin ADS de zona, sin telemetría ni endpoints externos en el frontend y el stub de NSIS solo con el branding de Nullsoft. Durante la verificación de los binarios regenerados apareció además una única coincidencia en minúscula del nombre de cuenta, rastreada hasta el diccionario estático público de Brotli (RFC 7932) que Tauri incrusta para comprimir los recursos: contiene palabras frecuentes de varios idiomas presentes en millones de binarios y no constituye un rastro del equipo de compilación.

Corrección y prevención aplicadas:

- `scripts/build-release.ps1` (`npm run release`) ejecuta la puerta de salida completa (`npm run check`, `npm run test:e2e`, `npm run tauri build`), copia el instalador y el portable a `artifacts/` y termina con la auditoría. Para el paso de Rust activa `CARGO_ENCODED_RUSTFLAGS` con `--remap-path-prefix` que reescribe en tiempo de ejecución —sin registrar ninguna ruta del equipo en el repositorio— el perfil del usuario, el registry y los checkouts de git a los marcadores `[user]`, `[registry]` y `[git-checkouts]`. Las 205 ubicaciones de pánico pasaron a mostrarse como `[registry]\index.crates.io-…\crate-x.y.z\src\…` y se comprobó por código que ya no queda ninguna ruta `Users\` ni `\.cargo` en los binarios.
- `scripts/audit-artifacts.ps1` (`npm run audit:artifacts`) escanea en ASCII y UTF-16 el binario de release sin empaquetar y los artefactos finales: falla la entrega si aparece cualquier ruta `Users\` o `Users/`, la ruta del perfil o el nombre de cuenta con su grafía canónica, o sourcemaps en `dist/`; avisa de `.cargo`, `.rustup`, `.git\` y de la entrada PDB (que solo contiene el nombre `supernotas.pdb`, sin ruta del equipo). El nombre de cuenta se lee del entorno en tiempo de ejecución y la comprobación cruda distingue mayúsculas para no confundirlo con palabras en minúscula de los diccionarios públicos que dependen del backend, como el de Brotli. El payload comprimido del NSIS se valida a través del binario sin comprimir que empaqueta.
- Ambos artefactos 1.0.0 se regeneraron con el remapeo y superaron la auditoría con 0 fallos; la puerta de salida de la fase se re-ejecutó completa antes del empaquetado (142 pruebas unitarias, 34 Playwright, 22 de Rust y compilación de escritorio correcta). Los binarios anteriores, que incrustaban las rutas del equipo (SHA-256 `4421FAEA…` y `D4FC8403…`), quedan sustituidos.
- Pendiente: cuando Cargo 1.101 esté estable, sustituir el remapeo del wrapper por `trim-paths = "object"` en `[profile.release]` de `src-tauri/Cargo.toml` y conservar la auditoría como puerta de salida permanente.

## Notas para el mantenimiento

- La comprobación interactiva de las páginas del instalador y del diálogo de impresión del sistema con ratón físico queda recomendada para la QA manual de una futura versión, junto con las comprobaciones heredadas de la Fase 0.
- Para generar una nueva entrega: actualizar la versión en `src/app/version.ts`, `package.json`, `src-tauri/Cargo.toml` y `src-tauri/tauri.conf.json` y ejecutar `npm run release`, que corre `npm run check`, `npm run test:e2e` y `npm run tauri build`, copia el instalador y el portable a `artifacts/` con el remapeo de rutas del equipo de compilación y termina con la auditoría de privacidad; `npm run audit:artifacts` se puede lanzar aparte en cualquier momento.
