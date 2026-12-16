# C-Writing

Un espacio de práctica para explorar implementaciones web, experiencias interactivas y animaciones, construido con Astro y TypeScript. Writing incorpora una carpeta editorial 3D y Studio presenta una credencial interactiva a partir de modelos exportados desde Blender.

## Requisitos y comandos

Usar Node 22.23.4 (`nvm install` y `nvm use` si se utiliza nvm) y npm. Instalar las dependencias con `npm ci`.

| Comando                       | Función                                       |
| ----------------------------- | --------------------------------------------- |
| `npm run dev -- --background` | Inicia Astro en segundo plano.                |
| `npm run astro -- dev status` | Consulta el servidor en segundo plano.        |
| `npm run astro -- dev logs`   | Consulta sus registros.                       |
| `npm run astro -- dev stop`   | Detiene el servidor.                          |
| `npm run build`               | Genera el sitio estático en `dist/`.          |
| `npm run preview`             | Previsualiza la compilación local.            |
| `npm run verify`              | Comprueba formato, lint, tipos y compilación. |
| `npm run format`              | Aplica formato.                               |

`npm run verify` es también el control ejecutado en CI. Para las pruebas de navegador, instalar los navegadores de Playwright con `npx playwright install` y ejecutar primero `npm run build`: la configuración de Playwright sirve `dist/` en el puerto 4177. `npm run test:lab` compila y ejecuta toda la suite de Playwright, pese a su nombre. Las pruebas específicas para los modelos se indican más abajo.

## Recursos 3D y archivos de origen

Los archivos de `public/` se sirven como recursos estáticos. El código incorpora `import.meta.env.BASE_URL` en las rutas de los modelos para respetar la base configurada en Astro. Los GLB incluyen geometría, materiales y texturas; algunas imágenes de Writing también se cargan por separado para personalizar la carpeta. Las imágenes sueltas no modifican automáticamente las texturas incrustadas en un GLB.

| Recurso                                                                                         | Uso actual                                                                                                                           |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `public/models/EditorialFolder_6docs.glb`                                                       | Carpeta animada de Writing.                                                                                                          |
| `public/models/folder_cover_editorial.png` y `folder_document_01.png`, `folder_document_02.png` | Arte externo predeterminado para la portada y las dos primeras páginas visibles. Una entrada puede indicar sus propias imágenes.     |
| `public/lanyard/models/Lanyard_Reference.glb`                                                   | Modelo completo utilizado por Studio y por la página de inspección. Su cinta sirve de base a la deformación en tiempo real.          |
| `public/lanyard/models/Lanyard_Dynamic.glb`                                                     | Variante sin cinta principal, utilizada en la comparación de `/lanyard-audit/`; Studio no la carga como modelo principal.            |
| `public/lanyard/textures/`                                                                      | Texturas y configuración conservadas como recursos de trabajo. Studio usa los materiales y mapas incluidos en el GLB de referencia.  |
| `public/studio/`                                                                                | Recursos de implementaciones anteriores o alternativas; la ruta actual `/studio/` usa `StudioOwnLanyard.jsx` y el GLB de referencia. |

Los `.blend` editables no se encuentran en los archivos del proyecto revisados. Conservarlos junto con las fuentes de sus texturas fuera del GLB y registrar su ubicación y versión: el archivo exportado no reemplaza una copia editable del trabajo de Blender. Antes de publicar o redistribuir recursos de terceros o derivados, confirmar sus condiciones de uso; la procedencia y las licencias de algunos recursos de referencia de Studio siguen pendientes de confirmación. Ver [la investigación de Studio](docs/investigacion-studio-lanyard-fase-0.md).

## Writing: carpeta editorial

La escena usa `GLTFLoader` de Three.js y se monta desde `src/scripts/writing-folder.ts`. `src/scripts/writing-folder-instance.ts` prepara materiales, texturas y animación; `writing-folder-controller.ts` controla la interacción. El modelo exportado y el código forman un contrato: una reexportación visualmente similar puede dejar de funcionar si cambia su estructura interna.

### Contrato del GLB

- Mantener `Folder_Root`, `Cover_Front`, `Spine` y los seis nodos `Document_01` a `Document_06`. El orden visual de las hojas en el código es 01, 04, 03, 06, 02 y 05. Sus transformaciones y pivotes determinan el movimiento de cada hoja.
- Conservar el clip `Folder_Open` y sus objetivos de animación, incluidos los morph targets utilizados por el lomo. Three.js controla el progreso del clip; no se reproduce simplemente en bucle. La constante `motion` en `writing-folder-instance.ts` define los recorridos de las hojas y la apertura.
- Conservar los nombres y mapas de los materiales utilizados por el código: `M_Folder_Front`, `M_Folder_Back`, `M_Folder_Edges_Inside`, `M_Paper`, `M_Paper_Edges` y `M_Document_01_Print`. La portada externa reemplaza la imagen del mapa existente de `M_Folder_Front` y hereda sus UV y su orientación; debe existir ese mapa para que funcione la sustitución.
- La segunda página impresa se aplica a `Document_04`: el código separa las caras usando geometría indexada y normales locales orientadas hacia +Z y -Z. Si cambia esa geometría o sus normales, la segunda imagen puede no aplicarse aunque el modelo cargue.
- El código suaviza normales en copias locales de la geometría del lomo y de la unión de la portada. Tras cambiar geometría, escala o pivotes, revisar esa corrección, las sombras y la apertura, ya que contiene umbrales ajustados al modelo actual.

### Imágenes y contenido

Los artículos están en `src/content/writing/` y su esquema en `src/content.config.ts`. Cada entrada publicada requiere `publishedAt` y un objeto `artwork` con `cover`, `color` hexadecimal y exactamente dos rutas en `pages`. Las rutas son relativas a `public/`, deben estar dentro de `models/` y apuntar a imágenes existentes. Los estados `example` también se muestran; `draft` queda excluido de las rutas y del listado. El ejemplo existente muestra la estructura de frontmatter en `src/content/writing/the-culture-of-technology-events.md`.

La primera entrada ordenada por `number` aporta inicialmente la portada, el color y las dos imágenes del modelo. Cuando hay varias entradas, el carrusel crea copias visuales del modelo; al cambiar contenido o arte, comprobar en el navegador la correspondencia entre cada carpeta y su artículo. Si no hay arte definido, se utiliza la configuración predeterminada de `src/config/writing-cover.mjs` y las imágenes predeterminadas. Si falla la imagen externa de portada, el modelo conserva su portada incrustada.

Las imágenes impresas se procesan en un canvas: el código reduce sus dimensiones a la mitad y transforma su luminancia para producir tinta y papel adaptados a los temas claro y oscuro. Se espera un diseño claro sobre fondo oscuro; una imagen a color o con contraste invertido no conservará necesariamente su apariencia original. Verificar la composición, orientación y legibilidad en ambos temas. El respaldo HTML usa la portada externa y mantiene enlaces accesibles si WebGL o la carga del modelo fallan; también se contempla el uso sin JavaScript y con movimiento reducido.

### Caché y actualización

`astro.config.mjs` calcula una huella SHA-256 del GLB y de las imágenes predeterminadas durante el arranque de Astro o la compilación. Las imágenes declaradas en el contenido también se versionan por su contenido. Al reemplazar uno de esos archivos, reiniciar el servidor de desarrollo y generar una nueva compilación para actualizar las huellas. La compilación necesita que existan el GLB y las imágenes que procesa.

En producción, `writing-model-cache.ts` puede guardar el GLB en Cache Storage con una URL versionada; valida su cabecera y, cuando está disponible SubtleCrypto, la huella del contenido. Si el almacenamiento no está disponible, recurre a la red. En desarrollo no utiliza esa caché persistente. La descarga anticipada se omite si el navegador indica ahorro de datos o una conexión 2G.

## Studio: credencial y cinta

`src/pages/studio.astro` monta una isla React con `src/components/lanyard/StudioOwnLanyard.jsx`. React Three Fiber y Drei cargan la escena; Rapier calcula la física. El GLB de referencia aporta la credencial, las piezas, los materiales y la forma inicial de la cinta. La cinta no es una animación de Blender reproducida en la web: `ribbonGeometry.js` clona y deforma su geometría en tiempo real a partir de una cadena física. El tramo superior incluye además un plano generado por código.

### Contrato del GLB

- Conservar `Strap_Main_Reference`, los materiales `M_Strap_EXPORT_Front` y `M_Strap_EXPORT_Back`, y los atributos de posición, índices y segundo juego de UV (`uv1` en Three.js). La reconstrucción agrupa vértices por la coordenada longitudinal de esas UV métricas; no depende del orden original de vértices.
- La implementación actual exige 177 secciones en ambas caras, cinco vértices por sección y un vértice central con U = 0,5. Los 17 puntos físicos se corresponden con esas secciones a intervalos de 11. Cambiar la topología o las UV exige adaptar tanto la reconstrucción como el muestreo físico; no basta con renombrar la malla.
- Conservar `Strap_Join_Front`, `Strap_Join_Back` y `Strap_Join` para las uniones, y `SM_Card` con un material estándar y su mapa para la tarjeta y su collider. El giro frontal utiliza `SM_Core.001`, cuyo nombre Three.js normaliza al cargarlo. Revisar sus pivotes, orientación, jerarquía y transformaciones al reexportar.
- El GLB de referencia actual requiere las extensiones `EXT_texture_webp` y `KHR_texture_transform`. Verificar la compatibilidad de los navegadores y de cualquier nuevo proceso de exportación o compresión; introducir Draco u otra extensión puede requerir configurar un decodificador adicional.

El arrastre y la simulación tienen límites deliberados de fuerza y desplazamiento; no son una simulación completa de tela. El botón de giro ofrece acceso por teclado y, con movimiento reducido, se evita la simulación dinámica y el giro se aplica inmediatamente. El componente contempla mensajes de error si la escena no puede cargarse o se pierde el contexto WebGL.

La ruta `/lanyard-audit/` permite comparar los GLB de referencia y dinámico, mostrar anclajes y probar flexión y torsión de la cinta. Es una página de diagnóstico incluida en la compilación actual. `node scripts/inspect-lanyard.mjs` inspecciona el GLB de referencia y muestra medidas, secciones y posiciones de los extremos; sirve para comparar exportaciones, pero no sustituye la revisión visual ni las pruebas de interacción.

## Reexportar y verificar un modelo

1. Partir de una copia editable conocida del `.blend` y conservar una copia de seguridad. Exportar en glTF 2.0 binario (`.glb`), comprobando que el resultado conserva las mallas, materiales, UV, transformaciones y, para Writing, animación y morph targets necesarios. No asumir que Blender y Three.js usan el mismo espacio de coordenadas ni que el exportador conserva el orden de vértices.
2. Sustituir el GLB correspondiente y las imágenes externas que realmente deban cambiar. Si cambian nombres, jerarquía, topología, pivotes, escala o materiales, actualizar también el código que depende de ellos. Evitar añadir compresión o extensiones sin comprobar que el cargador y los navegadores las admiten.
3. Para Studio, ejecutar `node scripts/inspect-lanyard.mjs` y revisar `/lanyard-audit/`. Para Writing, comprobar la portada de respaldo, las dos páginas, el lomo y el clip con sus imágenes y temas reales.
4. Ejecutar `npm run verify`, `node --test tests/ribbon-geometry.test.mjs` y, tras compilar, `npx playwright test tests/folder-model.spec.ts tests/folder-position.spec.ts tests/writing.spec.ts tests/writing-carousel.spec.ts tests/studio.spec.ts tests/lanyard-audit.spec.ts`. Algunas pruebas dependen de WebGL o de las capacidades del navegador y pueden omitirse en determinados entornos; revisar el resultado y no interpretar una omisión como una aprobación.
5. Revisar visualmente escritorio y móvil, claro y oscuro, ratón, táctil y teclado, movimiento reducido y los estados de carga o error. En Studio comprobar entrada, arrastre, suelta y giro; en Writing comprobar apertura, selección, navegación, retorno y respaldo sin WebGL. Las pruebas automáticas no garantizan por sí solas la apariencia ni la estabilidad física en todos los dispositivos.

Para detalles y resultados de investigaciones anteriores, consultar [la guía de implementación del lanyard](docs/CODEX_LANYARD_IMPLEMENTATION_GUIDE.md), [su auditoría](docs/auditoria-lanyard.md), [la carpeta editorial](docs/writing-folder.md) y [la evaluación de la base](docs/base-tecnica.md). Algunos documentos describen fases o implementaciones anteriores: ante diferencias, contrastar con el código y los recursos actuales.
