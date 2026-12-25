# FIFA 14 — Cantera real de ojeadores + Editor de carrera

**Idiomas:** [中文](README.md) · [English](README.en.md) · **Español** · [日本語](README.ja.md) · [Português](README.pt.md) · [Русский](README.ru.md) · [العربية](README.ar.md)

**Novedad 2026-12-26:** [FIFA14 Plus: edición de dorsales añadida en la propia ventana de FIFA14 (v0.11, sin segundo icono; reglas de dorsales y elección manual)](fifa14-apk-plus/README.md). APK: `fifa14-apk-plus/apk/fifa14-plus-v0.11.apk`. La firma cambia; lee el README antes de instalar.

Este repositorio contiene dos partes independientes:

1. **Cantera de jugadores reales para ojeadores** — sustituye los 16.282 jugadores ficticios (`400000–416281`) de la base de datos original de FIFA 14 por futbolistas profesionales reales (convocatorias de torneos 2014–2026 + valoraciones FIFA15–FC26) y escribe la máxima puntuación histórica de potencial para los 1.826 jugadores que ya existían en la base original. Incluye dos archivos `fifa.db` listos para copiar y scripts de despliegue.
2. **App editora de carrera (2.6, con editor de atributos integrado)** — herramienta flotante para Android. En el modo carrera aparece un botón **改** (editar), ocultable y desactivable. Selecciona un jugador, escribe un dorsal y la partida se modifica directamente; si el dorsal está ocupado, los dos jugadores intercambian sus números. Desde 2.1 los nombres se leen en tiempo real del `fifa.db` de la tablet (sin índice incrustado). Desde 2.2 el editor de atributos/potencial abre directamente con la **plantilla del equipo actual de la carrera** y permite buscar en toda la partida. La versión 2.3 añade resúmenes de atributos por posición en las filas de la plantilla, un editor de atributos agrupado como FIFA14 en una cuadrícula de varias columnas con recomendaciones por posición y un botón **收起键盘** (ocultar teclado) para cerrar el teclado numérico. La versión 2.4 pule la usabilidad tras una prueba real con adb + Android CLI: campos numéricos de 44dp con etiquetas accesibles, confirmación al volver con cambios sin guardar, línea de estado persistente, 还原 (restaurar) devuelve los valores de la base, 清空 vacía la búsqueda y se conserva el desplazamiento de la lista; los números modificados se ven en azul. La versión 2.5 quita la exigencia de root: con permiso de almacenamiento, el cambio de dorsal y de atributos funciona sin root; root solo se usa para forzar el cierre y como alternativa. Verificado en el dispositivo con Android CLI (denegando root en Magisk) y en FIFA 14. La versión 2.6 añade un diálogo de **reglas de protección de dorsales** (cada línea: idEquipo|númerosVacantes|dorsal=idJugador; p. ej. 47|3,6|2=206058) y un parche para desbloquear fichajes entre rivales en historicrivalries; consulta el análisis chino de la 2.6.

> Probado en una Xiaomi Mi Pad 4 con root (Magisk), Android 10, FIFA 14 original (paquete `com.ea.game.fifa14_row`). Para otros dispositivos o paquetes, ajusta las rutas de los scripts.

> Notas técnicas detalladas (en chino): [corrección del índice en vivo 2.1](docs/jersey_live_index_fix_20261224.md) · [lista de equipo del editor 2.2](docs/attr_team_list_20261224.md) · [Experiencia de trabajo / lecciones de ingeniería](docs/work_experience.md) · [Manual detallado de la app (chino)](jersey-app/README.md) · [editor de atributos agrupado 2.3](docs/attr_editor_2_3_20261225.md) · [usabilidad 2.4 + prueba con Android CLI](docs/attr_editor_2_4_20261225.md) · [investigación de dorsales sin root 2.5](docs/nonroot_jersey_20261225.md) · [2.6 protección de dorsales / fichajes entre rivales](docs/jersey_rules_20261225.md)

---

## Parte 1 — Cantera de jugadores reales para ojeadores

### Archivos

| Archivo | Dónde va en la tablet |
|---|---|
| `scout/main_fifa.db` | `Android/data/com.ea.game.fifa14_row/data/cmn/fifa.db` |
| `scout/newdb_fifa.db` | `Android/data/com.ea.game.fifa14_row/data/cmn/New DB/fifa.db` |

Rutas completas (`/sdcard` es `/data/media/0`):

```text
/sdcard/Android/data/com.ea.game.fifa14_row/data/cmn/fifa.db
/sdcard/Android/data/com.ea.game.fifa14_row/data/cmn/New DB/fifa.db
```

MD5:

```text
dfa2df76162b8fa0221b0bc727e758e8  main_fifa.db   (4,141,385 B)
11e2438f72f1c5966f26dc4033a29a6f  newdb_fifa.db  (4,742,345 B)
```

> Reconstrucción completa del 2026-11-29: la lista de candidatos se deduplica por Sofifa / fecha de nacimiento / nombre; los donantes se filtran estrictamente por posición real + identidad (fecha de nacimiento + nombre); potencial del donante ≤ potencial del jugador; el objetivo de habilidad actual es el Overall máximo histórico; los jugadores de 4–9 años ven su cumpleaños ajustado a 9,5 años; los nombres demasiado largos se acortan. Auditoría y detalles: [docs/scout_donor_fix_20261129.md](docs/scout_donor_fix_20261129.md). Tras esta reconstrucción el mapeo pid → jugador cambia respecto a bases anteriores, así que **es obligatorio empezar una carrera nueva**.

### Envío en un clic (recomendado)

Requiere `adb` en el ordenador, tablet con root y FIFA 14 original instalado.

```bash
python tools/push_db.py --adb "C:\path\to\adb.exe"
```

El script detiene FIFA 14 → copia ambas bases a `/data/local/tmp` → hace copia de seguridad de los dos `fifa.db` existentes en la tablet (con marca de tiempo) → los sobrescribe → restaura el uid/gid original y permisos `664` → muestra el MD5 para verificar.

En macOS/Linux usa `tools/push_db.sh`. Si copias a mano, conserva el propietario y los permisos originales.

### Notas

- **Las partidas de carrera antiguas no son compatibles con este conjunto de bases; hay que crear una carrera nueva** (el mapeo de pid cambió tras la reconstrucción del 2026-11-29). Las partidas viejas solo sirven para diagnosticar.
- Las bases contienen solo datos de jugadores (nombre, cumpleaños, nacionalidad, posición, atributos, potencial…). No incluyen recursos OBB ni texturas.
- `scout/assignment.csv` — lista completa de 16.282 jugadores (pid, sección, nombre, cumpleaños, nacionalidad, posición 2026, potencial, donante).
- `scout/scout_guide.md|csv` — listas de búsqueda de ojeadores por temporada × sección (teniendo en cuenta la regla de debut a los 16 años).
- `scout/FIFA14_球探球员_按年份板块.xlsx` — libro heredado por año/sección. Los datos definitivos son `scout_guide.csv` y `scout/assignment.csv`.
- `scout/ballon_verification.csv` — verificación jugador por jugador de 140 futbolistas de nivel Balón de Oro.
- Los scripts de construcción están en `scout/scripts/` (requieren conjuntos de datos locales; ajusta las rutas). Detalles: [scout/SCOUT_BUILD.md](scout/SCOUT_BUILD.md), [docs/scout_full_notes.md](docs/scout_full_notes.md), [docs/scout_donor_fix_20261129.md](docs/scout_donor_fix_20261129.md).

### Problemas conocidos (2026-11-29)

- **Cierre inesperado al final de temporada sin corregir**: la base reparada sigue provocando SIGSEGV en el cambio de temporada (corrupción del heap del allocator de `libFIFA14.so`), sin relación con los datos de los donantes. La tablet está probando un OBB v4 (`MAX_PER_TEAM_BUYS/SALES` 12→3) con una carrera nueva.
- **El mapeo final pid → jugador difiere de bases anteriores**; las carreras viejas no pueden continuar: empieza una carrera nueva.
- Evidencia completa, tabla de overall de la partida, OBB v4 y comandos de reversión: [docs/FIFA14_球探池与闪退修复_20261129.md](docs/FIFA14_球探池与闪退修复_20261129.md).

---

## Parte 2 — App editora de carrera (dorsales, atributos, potencial)

APK: `jersey-app/apk/jersey-app.apk` (versión 2.5, versionCode 7). Manual detallado en chino: [jersey-app/README.md](jersey-app/README.md).

### Qué hace la app

- Un único botón circular **改** de 46 dp flota sobre la pantalla, se puede arrastrar a cualquier sitio y recuerda su posición. Tócalo para abrir el panel.
- El panel localiza automáticamente el **equipo actual de la carrera** en la cabecera de la partida y muestra la plantilla ordenada por dorsal. Equipos y jugadores admiten búsqueda difusa; la búsqueda de jugadores cubre toda la partida y muestra el equipo de cada uno; la de equipos ignora el orden de las palabras (`AC Milan` / `Milan AC` / `milan` coinciden).
- Toca **改** junto a un jugador → escribe un número 1–99 → confirma. Si el número está ocupado, ambos jugadores lo intercambian (`已与 XXX 交换 a↔b`).
- **收起** oculta el panel y deja solo el botón. Mantén pulsado el botón para **移除按钮** (se restaura desde la notificación), **恢复改号前的备份** o **退出面板**.
- Antes de la primera escritura la partida se copia como `<partida>.bak_jersey`. Cada escritura se relee y compara byte a byte; cualquier diferencia se informa como error.
- Tras editar, vuelve a la pantalla **Opciones de carga** (读取选项) del juego y recarga la carrera; si no, el juego no releerá la partida. No edites con la carrera cargada: el juego sobrescribe la partida al salir.

### Requisitos, instalación y primer inicio

- Android 6+ con permiso de almacenamiento (root opcional: sin él se pueden editar dorsales y atributos; solo forzar el cierre requiere root); permiso de superposición (se solicita al primer inicio); FIFA 14 original `com.ea.game.fifa14_row` con partidas en `/sdcard/Android/data/com.ea.game.fifa14_row/SAVECAREER.*`. Probado en Mi Pad 4 (Android 10 / crDroid) con Magisk.
- Instalación: `python tools/install_app.py --adb adb`, o `adb install -r jersey-app/apk/jersey-app.apk`.
- Abre **FIFA14 改号**; comprueba que las tres líneas de estado indican autorizado / en ejecución / activado (已授权 / 运行中 / 已开启); pulsa **开启改号面板**; vuelve al modo carrera de FIFA 14.

### Editor de atributos / potencial (desde 2.0; lista del equipo en 2.2; 2.3 con grupos, recomendaciones, cuadrícula y teclado; 2.4 usabilidad) + 2.5 sin root
- Filas de 2.3: cinco atributos relacionados con la posición (GK → estirada, reflejos, colocación del portero, manejo, reacciones; otros → velocidad de sprint, aceleración + tres sugerencias más de la posición).
- Editor 2.3: 26 atributos agrupados como en FIFA14 (velocidad, tiro, pase, regate, defensa, físico, mental, portero) en una cuadrícula de hasta 4 columnas según el ancho de pantalla (el Mi Pad 4 en horizontal usa 4); el potencial está en la fila superior de controles. La línea `位置建议（RB 右后卫）· 优先修改：…` y las ★ naranjas marcan los campos recomendados por posición y se actualizan al cambiar el desplegable de posición.
- Teclado y guardado 2.3: botón persistente **收起键盘**, la tecla ✓ del teclado (IME done) y tocar un área vacía cierran el teclado numérico; `adjustResize` mantiene la barra inferior sobre el teclado.
- Usabilidad 2.4: campos numéricos de 44dp y etiquetas pulsables; al volver se confirma antes de descartar cambios; la línea inferior muestra `已改动 N 项 · 尚未保存` o `已保存并校验…`; 还原 devuelve los valores de la base, 清空 vacía la búsqueda y se conserva el desplazamiento. Probado con adb + Android CLI.
- 2.5 sin root: `SaveBackend` lee/escribe `SAVECAREER` directamente con permiso de almacenamiento (temporal+rename, copia y lectura de verificación byte a byte), con root como alternativa; el botón de inicio ya no se bloquea sin root; sin root la app pide volver a «Leer opciones» en vez de forzar el cierre. Probado: De Sciglio #2→#99 visible en la plantilla de FIFA 14 con root denegado.

- Se abre desde la pantalla principal: **打开改能力 / 潜力编辑器** (`AttrEditorActivity`). Viene dentro del mismo APK desde 2.1; no hace falta instalar `attr-app` por separado.
- Vista por defecto en 2.2: **plantilla del equipo actual de la carrera** — dorsal, nombre, posición, potencial — ordenada por dorsal; toca un jugador para editar. La cabecera muestra p. ej. `当前球队：Milan (id 47) · 23 人` y los recuentos `主库 32564 人 / New DB 32565 人`.
- Al escribir en el buscador se hace una búsqueda difusa en toda la partida (muestra el equipo de cada jugador); al vaciarlo se vuelve al equipo actual; **刷新** relee las bases y la partida actual; Atrás desde la página de edición conserva el texto de búsqueda.
- Los jugadores generados por la carrera que no están en `fifa.db` (p. ej. pid 213666) se marcan como **生涯生成球员**; al tocarlos aparece `该球员是生涯生成球员，不在 fifa.db 中，无法改能力/潜力` y no se abre el editor.
- Edición: 26 atributos (aceleración, agresividad, control de balón, centros, regate, tiro, tiros libres, cabeceo, pase largo, disparo lejano, marcaje, compostura, colocación, potencial, reacciones, pase corto, potencia de disparo, velocidad de sprint, resistencia, fuerza, entradas, conciencia táctica, estirada del portero, colocación del portero, manejo del portero, reflejos del portero), 12 posiciones (GK, RB, CB, LB, CDM, RM, CM, LM, LW, CAM, RW, ST). Introduce un valor objetivo y pulsa **全部补到目标值** (sube los atributos por debajo del objetivo); por defecto 80. La valoración global la recalcula el propio juego.
- **Cierra FIFA 14 por completo antes de guardar.** La app edita copias en memoria de ambas bases y luego escribe la base principal y New DB. El primer guardado crea una copia `.bak_attr` de cada una; la escritura usa un archivo temporal y relectura byte a byte.
- Sin root la app escribe directamente con permiso de almacenamiento en `/storage/emulated/0/Android/data/com.ea.game.fifa14_row/data/cmn/`; con root puede forzar el cierre de FIFA 14 antes de guardar.
- Leer el equipo actual lee `SAVECAREER` directamente con permiso de almacenamiento (2.5: sin root; solo usa root como alternativa si la lectura directa falla).
- Estado de verificación: el editor agrupado de la 2.3 se verificó en la Mi Pad 4 (Android 10): resúmenes de atributos en la plantilla, cuadrícula de 4 columnas, recomendaciones por posición y cierre del teclado. El guardado se verificó en el dispositivo con De Sciglio (pid 206058): objetivo 80 → guardar en ambas bases → estirada 10→80, entrada 79→80, centro 78→80, potencial 78→80, velocidad de sprint 85 sin cambios; ambas bases coincidieron. Después se restauraron las bases originales desde `.bak_attr` y se comprobó el md5. La ruta de guardado de 2.0 se había verificado antes en un emulador Android 14 (Maignan). **No se comprobó la valoración global dentro de FIFA 14 tras la edición.**

### Opcional: botón automático al iniciar el juego (módulo Magisk)

Instala `magisk-module/`; cada vez que arranca FIFA 14 aparece el botón **改** sin abrir antes la app. Consulta [magisk-module/README.md](magisk-module/README.md); también explica por qué no se modificó el APK del juego.

### Nota sobre la firma

La versión 2.1 pasó a un certificado de firma nuevo (se perdió el keystore antiguo), por lo que no se puede instalar encima de versiones anteriores. Haz copia de `jersey.xml` (id del equipo, posición del botón flotante), desinstala la app vieja, instala la 2.2 y vuelve a conceder root en Magisk. El nuevo keystore vive fuera del repositorio y nunca se sube a git.

### Limitaciones conocidas

- Solo se probó `com.ea.game.fifa14_row` y partidas originales; otras versiones requieren cambiar `SaveBackend.DIR`.
- Los nombres salen en vivo de las dos bases del dispositivo; los jugadores generados por la carrera salen de la partida. Solo si el formato de la partida cambia y el análisis falla, la app recurre a `pid N`.
- Rango de dorsales 1–99. Las escrituras de la partida se hacen en segundo plano; la interfaz recuerda recargar la carrera.
- La edición de atributos de jugadores generados por la carrera no se admite a propósito (no tienen fila en la base que editar).

## Lecciones de ingeniería clave

- Verifica en el juego, no solo en disco: la relectura, el CRC y los permisos son necesarios pero no suficientes.
- Lee los datos del dispositivo en vivo: un índice incrustado quedó obsoleto y nombró mal a 12.139 de 32.564 jugadores; la corrección lee las bases de la tablet en tiempo de ejecución.
- Valida la identidad del donante por posición real + fecha de nacimiento + nombre; una reconstrucción cambia el mapeo de pid, así que es obligatoria una carrera nueva.
- Recalcula el CRC de la partida, conserva propietario/permisos, haz copia previa y relee cada escritura.
- Cada corrección deja un guardián ejecutable; se informa por separado lo verificado, lo no verificado y lo pendiente.

Lecciones completas: [docs/work_experience.md](docs/work_experience.md) (chino, con resumen en inglés).

---

## Estructura del repositorio

```text
scout/         bases de la cantera de ojeadores, lista completa, guías de ojeo, tabla de verificación, scripts
jersey-app/    código de la app editora, script de compilación, APK firmado
magisk-module/ módulo Magisk: muestra el botón automáticamente al iniciar FIFA 14
tools/         push_db (subir bases), verify_md5, patch_career_cpu (opcional), verify_live_index (guardián)
docs/          formato de partida, investigación de dorsales, notas de la cantera, lecciones de ingeniería
```

Documentos clave: [docs/README.md](docs/README.md) (índice) · [docs/work_experience.md](docs/work_experience.md) (experiencia de trabajo / lecciones, chino con resumen en inglés) · [docs/save_format.md](docs/save_format.md).

## Descargo de responsabilidad

Solo para uso personal y sin conexión. Posee una copia legítima del juego; modificar archivos y partidas conlleva riesgos: haz copia de seguridad primero. Los archivos de base de datos son versiones modificadas de datos originales del juego; los derechos de autor pertenecen a sus titulares. Este repositorio es solo para intercambio técnico y uso personal.
