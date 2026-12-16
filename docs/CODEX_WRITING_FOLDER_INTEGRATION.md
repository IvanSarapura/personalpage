# Integración del nuevo Editorial Folder 3D en Writing

## 1. Encargo y contexto

Trabajá sobre el repositorio `IvanSarapura/personalpage` (https://github.com/IvanSarapura/personalpage), específicamente en la sección `/writing/`. El objetivo es reemplazar la representación anterior del folder por el nuevo modelo tridimensional creado en Blender, `EditorialFolder_6docs.glb`, sin perder el diseño, contenido, comportamiento de navegación ni identidad editorial que ya tiene la página.

Referencias:

- Implementación actual: https://carter-writing.vercel.app/writing/
- Referencia de dirección artística e interacción: https://carterogunsola.com/writing
- Modelo nuevo: `EditorialFolder_6docs.glb`.
- Informe del exportador: `EditorialFolder_6docs_audit.txt`.
- Si está disponible, utilizar la captura reciente de la portada blanca «The Culture of Technology Events» como referencia de diseño propia, no como textura final (es una captura/render, no un arte plano UV).

El nuevo modelo es una mejora de la representación visual y funcional del folder, no un cambio de identidad de la página. Se desarrolló para representar un objeto físico de cartón editorial mate con documentos independientes, biseles, bordes, volumen, microrrelieve y deformación del lomo. Se busca una apariencia sobria, realista, táctil y minimalista. No reproducir literalmente los diseños gráficos de Carter; utilizar su página como referencia de materialidad, movimiento, sombras y superposición.

**Implementá los cambios en el código, no te limites a entregar una propuesta.** Antes de editar, revisá `AGENTS.md`, `git status`, la rama activa, `package.json` y los componentes reales de Writing. No descartes cambios locales del usuario. Conservá el sistema de navegación, datos de artículos, contenido, comportamiento responsive, accesibilidad, transición a lectura y demás funcionalidades que no sea necesario modificar. No migres tecnologías ni actualices dependencias sin una razón concreta. No hagas cambios en Lab, lanyard ni otras secciones salvo que una dependencia compartida lo exija y esté justificado.

## 2. Estado conocido del proyecto y alcance de la inspección

La rama pública `main` consultada contiene Astro `^7.4.13`, React `^19.3.1`, Three.js `^0.187.0`, React Three Fiber `^9.8.2`, Drei `^10.7.9`, GSAP `^3.15.1`, TypeScript `^6.0.3` y `@fontsource/schibsted-grotesk`. También existen Rapier y meshline para otras funcionalidades, pero este folder no necesita física. Confirmá las versiones instaladas en la rama local y respetá el lockfile. No se pudo inspeccionar externamente el árbol completo de `src`; no asumir nombres de componentes ni archivos de implementación concretos.

El README y AGENTS.md públicos indican Node 22.23.4, `npm ci`, `npm run dev -- --background` para iniciar el servidor, y `npm run verify` (formato, lint, tipos, build) como control de CI. Revisá los scripts locales antes de ejecutar. La página desplegada expone contenido editorial, vista previa de artículo y enlace de lectura; preservá esos comportamientos. La interacción exacta del sitio de referencia no se verificó mediante ejecución de eventos de puntero; las instrucciones de motion siguientes son objetivos de diseño, no una ingeniería inversa confirmada.

Identificá dónde se construye hoy el folder, si existe una escena WebGL/R3F o una composición DOM/CSS, cómo se generan los gráficos, cómo se orquesta el hover y la transición a lectura, dónde se montan los listeners y qué tests cubren Writing. Reutilizá esa infraestructura cuando sea adecuada. Retirá el renderer o geometría anterior únicamente cuando el reemplazo esté funcional y comprobado; no mantengas dos implementaciones 3D activas simultáneamente.

## 3. Contrato técnico del GLB (inspeccionado directamente)

El archivo suministrado es glTF 2.0, generado por Khronos glTF Blender I/O v5.3.43. Pesa 958.184 bytes (935,73 KiB, aproximadamente 0,96 MB). Contiene 9 mallas glTF, 18 primitivas, 2.356 triángulos, 2.487 registros de vértices, 6 materiales, 4 imágenes PNG embebidas, 2 canales UV por primitiva y un único clip de animación. No tiene buffers ni imágenes externos, ni requiere Draco/Meshopt. Utiliza las extensiones KHR_materials_specular y KHR_materials_ior. El informe de exportación no contiene fallos; esto no reemplaza la validación visual ni el validador de Khronos.

Jerarquía de nodos glTF:

```text
Folder_Root
├── Cover_Back
├── Cover_Front
├── Document_01
├── Document_02
├── Document_03
├── Document_04
├── Document_05
├── Document_06
└── Spine
```

ATENCIÓN: `GLTFLoader` puede convertir nodos con varias primitivas/materiales en `Group` con hijos Mesh. No asumir que `getObjectByName('Cover_Front')` ni `Document_01` devuelven un único `Mesh`, ni que el índice de material sea constante. Animar el nodo padre identificado por nombre y recorrer sus descendientes para configurar los materiales y sombras. Preservar los nombres y las relaciones internas; no fusionar las hojas ni sus primitivas si eso impide su animación o asignación de materiales. El lomo tiene morph targets, no huesos. No usar instancing que pierda la independencia de los morphs o las texturas particulares.

### Coordenadas y escala

El exportador ya convirtió los ejes de Blender a glTF. En el espacio local del folder, X positivo = derecha, Y positivo = arriba, Z positivo = frente (hacia el observador cuando mira la portada). No volver a rotar para corregir Z-up. Unidades en metros: altura 0,297 m, ancho total de cubiertas/lomo 0,219 m, grosor 0,014 m. La cubierta frontal mide 0,203 × 0,297 m sin contar lomo; la posterior mide 0,212 × 0,297 m sin contar lomo. Ambas cubiertas tienen 1,4 mm de espesor y contorno redondeado selectivo; la frontal tiene una hendidura lateral de aproximadamente 20 mm de profundidad. Cada documento se obtuvo dividiendo de verdad una malla de 3 mm en dos, dejando 1,4 mm de grosor por mitad y 0,2 mm de separación. No son hojas flexibles: son mallas rígidas y delgadas con biseles.

Orden real de capas, de frente a fondo, y transformaciones de reposo del archivo recibido:

| Nodo        | X (mm) | Y (mm) | Z (mm) | Giro local Z | Escala Y |
| ----------- | -----: | -----: | -----: | -----------: | -------: |
| Cover_Front |    -98 |      0 |   +6,3 |           0° |        1 |
| Document_01 |   9,10 |  -1,20 |   +4,0 |       -0,10° |    0,995 |
| Document_04 |  10,00 |  -0,50 |   +2,4 |       -0,10° |    0,995 |
| Document_03 |   6,55 |  +2,20 |   +0,8 |       +0,08° |    0,985 |
| Document_06 |   7,75 |  +1,40 |   -0,8 |       +0,08° |    0,985 |
| Document_02 |   9,30 |  -5,00 |   -2,4 |       +0,98° |        1 |
| Document_05 |   8,50 |  -4,00 |   -4,0 |       +0,98° |        1 |
| Cover_Back  |    -98 |      0 |   -6,3 |           0° |        1 |

Spine: posición local (-0,098, 0, 0) m. No ordenar las hojas por número para deducir profundidad: el orden es 01 → 04 → 03 → 06 → 02 → 05. Separación entre cubierta y documentos: aproximadamente 0,9 mm; separación entre hojas: 0,2 mm. En reposo algunas hojas sobresalen a la derecha y sus bordes superiores/inferiores están escalonados. La hoja más baja del archivo es 02 (mínimo Y ≈ -146,64 mm); la cubierta termina en -148,5 mm. La más alta es 03. La más a la derecha es 02 (máximo X ≈ 114,83 mm). No corregir estas posiciones automáticamente.

**Importante:** las transformaciones del GLB recibido coinciden con la distribución inicial posterior al split. Si el usuario entrega una reexportación posterior con el layout definitivo A/B u otros ajustes, ese nuevo GLB es la fuente de verdad. Leer dinámicamente los transforms reales en tiempo de carga; los números de esta tabla son documentación y no valores que deban hardcodearse. No resetear posiciones, escalas ni rotaciones a cero.

## 4. Materiales, UV y personalización editorial

| Material glTF         | Función                                | Roughness | Normal scale | Base color       |
| --------------------- | -------------------------------------- | --------: | -----------: | ---------------- |
| M_Folder_Front        | Cara exterior de la portada            |      0,76 |         0,38 | Textura gráfica  |
| M_Folder_Back         | Contraportada exterior                 |      0,76 |         0,38 | Color sólido     |
| M_Folder_Edges_Inside | Lomo, cantos e interiores de cubiertas |      0,80 |         0,38 | Color sólido     |
| M_Paper               | Papel y caras no impresas              |      0,88 |         0,20 | Color sólido     |
| M_Paper_Edges         | Bordes de hojas                        |      0,92 |            — | Textura de capas |
| M_Document_01_Print   | Cara frontal impresa de Document_01    |      0,88 |         0,20 | Textura gráfica  |

Metallic = 0 en todos. IOR de 1,46 en cartón y 1,45 en papel. Los materiales del archivo son double-sided; conservarlos inicialmente y ajustar `shadowSide` solo si hay un problema demostrado. GLTFLoader interpreta las extensiones PBR; no sustituir los materiales por MeshBasicMaterial ni reconstruirlos todos desde cero. El grano viene de un normal map reutilizable, no de un shader procedural de Blender. La luz, las sombras y el AO dinámico no están incorporados en el GLB.

Imágenes reales incrustadas:

| Imagen                  |  Resolución | Uso                          |
| ----------------------- | ----------: | ---------------------------- |
| folder_cover_editorial  | 1400 × 2048 | Base color portada           |
| folder_document_01      | 1509 × 2048 | Base color documento frontal |
| folder_web_grain_normal |   512 × 512 | Normal map compartido        |
| folder_web_paper_edges  |    32 × 512 | Base color de bordes         |

`TEXCOORD_0` (UVMap en Blender; `uv` en Three.js moderno) es el canal de las imágenes editoriales y de bordes. `TEXCOORD_1` (GrainUV en Blender; `uv1` en Three.js moderno) es el canal del normal map; contiene coordenadas repetidas a escala física. Mantener el `channel` y wrapping importados para el normal map. No copiar el UV principal al segundo ni asignar ambos mapas al mismo canal. Base colors en sRGB; normal maps en NoColorSpace. El normal map y el mapa de bordes deben compartirse, sin duplicarlos innecesariamente.

### Diseño gráfico a conservar

El archivo recibido aún contiene la portada azul de prueba «Building for the modern web.» y no la portada blanca actual de Writing. También tiene el lomo y contraportada azules (#19384E aproximadamente), y documentos gris carbón. **No publicar el arte de prueba como resultado final.** Reutilizá el pipeline de diseño existente (si genera CanvasTexture, SVG rasterizado, imágenes o DOM renderizado, evaluá cómo adaptarlo) para construir el mismo diseño editorial actual: número 01, título «The Culture of Technology Events», descripción y fecha 29.11.2026, composición con líneas horizontales, fondo de papel claro, tipografía y márgenes coherentes. Usar los datos de cada artículo, no hardcodear todos los textos de toda la galería. No cambiar la tipografía sin verificar la implementación existente; la dependencia Schibsted Grotesk no prueba que sea la familia efectivamente utilizada en la portada.

El arte debe ser plano, opaco, rectangular, sin sombras, esquinas redondeadas ni hendiduras dibujadas. La geometría real se encarga del contorno. La captura reciente de la portada tiene un contorno distinto al de la malla con hendidura: conservar el contorno del nuevo GLB, no deformarlo para copiar el screenshot. Adaptar las zonas seguras del arte a los UV y verificar que no se corte texto por la hendidura. Para la portada usar relación 203:297, p. ej. 1400×2048; documento 01 relación 207:281, p. ej. 1509×2048. Se pueden reducir las resoluciones para web si sigue legible.

Personalizar instancias por artículo: clonar el scene graph y únicamente los materiales que cambien (cache por material original dentro de cada instancia); compartir geometría y mapas inmutables. Clonar los materiales **antes** de sustituir texturas o colores. No mutar el glTF cacheado por `useGLTF`/GLTFLoader. Seleccionar materiales por nombre a través de cada Mesh y manejar material arrays si existen. Asignar textura de color con `texture.colorSpace = THREE.SRGBColorSpace`, `texture.flipY = false`, `texture.channel = 0`, clamp, filtros con mipmaps cuando corresponda y anisotropía razonable; para CanvasTexture o textura ya orientada por el pipeline anterior verificar con una imagen de prueba y evitar invertir dos veces. Mantener la base color del material impreso blanca (`material.color.set(0xffffff)`) para no teñir el arte. Conservar los valores PBR, `normalMap`, `normalScale` y `normalMap.channel`. Actualizar el material cuando corresponda. Sincronizar el color del lomo, contraportada y cantos con el color de fondo del arte (p. ej. blanco cálido para la portada actual) sin alterar el mapa de normales. Ajustar la iluminación global en vez de hornear sombras en el PNG.

Document_01 es el único objeto con material de impresión propio. Los otros cinco utilizan M_Paper y M_Paper_Edges. Si la UI existente requiere texto real en otras hojas durante hover o selección, asignar un material de impresión exclusivo a la cara frontal de las hojas correspondientes, sin contaminar bordes/reverso ni compartir el mismo material global. En el GLB actual, las caras frontales y posteriores de esos documentos pueden compartir una misma primitiva de papel: no asignar una textura a toda la primitiva sin verificar UV y normales. Preferir una reexportación de Blender con slots de impresión separados; alternativamente, dividir correctamente los grupos de triángulos de una geometría clonada por cara normal +Z local, preservando UV y normales, o usar una capa gráfica plana de prueba ajustada con precisión (evitar z-fighting). No hacer este trabajo para las cinco hojas si no es necesario. Conservar datos editoriales accesibles en HTML aun si se dibujan en CanvasTexture.

## 5. Animación existente y cómo usarla

Clip glTF: `Folder_Open`, duración exacta 2,5 segundos, 61 muestras (24 FPS) e interpolación lineal entre muestras de una curva de aceleración/desaceleración ya horneada. Tres canales exclusivamente:

- `Cover_Front`: translation.
- `Cover_Front`: rotation (cuaterniones, apertura hacia -Y local en glTF).
- `Spine`: weights (12 morph targets `Open_010`, `Open_020`, ... `Open_120`).

El clip mueve la cubierta frontal y deforma el lomo de forma sincronizada, evitando que ambos se separen en la apertura. En cerrado, los 12 pesos son 0. Al final Open_120 tiene peso 1; el resto, 0. La apertura alcanza 120°. El pivote de cubierta se desplaza desde (-0,098, 0, 0,0063) hasta aproximadamente (-0,114368, 0, 0,00315) m. No reemplazar el clip por una rotación independiente ni sobrescribir la traslación de Cover_Front con una animación externa. No animar los pesos del lomo por separado salvo que se construya un sistema equivalente y comprobado.

Controlar el clip como pose mediante un AnimationMixer por instancia y una AnimationAction pausada, o un mecanismo equivalente compatible con R3F. Ejemplo conceptual (adaptar a la arquitectura y evitar doble update):

```ts
const mixer = new THREE.AnimationMixer(model);
const clip = THREE.AnimationClip.findByName(animations, 'Folder_Open');
if (!clip) throw new Error('Missing Folder_Open');
const action = mixer.clipAction(clip);
action.setLoop(THREE.LoopOnce, 1);
action.clampWhenFinished = true;
action.play();
action.paused = true;

function setOpeningProgress(p: number) {
  action.time = THREE.MathUtils.clamp(p, 0, 1) * clip.duration;
  mixer.update(0);
}
```

No mezclar un `useAnimations` que actualice el mismo mixer automáticamente con un controlador que lo haga de nuevo sin entender el orden. No llamar a `mixer.setTime()` sin considerar las acciones pausadas. Si una acción se deshabilita al llegar al final, comprobar la posibilidad de volver atrás. Comprobar visualmente el estado cerrado, el intermedio y la reapertura/cierre repetidos.

La curva observada se aproxima a `angle = 120 * (1 - cos(PI * progress)) / 2` en grados (magnitud). Progreso 0,15 ≈ 6,5°; 0,20 ≈ 11,5°; 0,22 ≈ 13,8°; 0,50 = 60°; 1 = 120°. Si hace falta un control por grados, usar la inversa aproximada `acos(1 - 2 * angle/120)/PI` o muestrear el clip real. No confundir porcentaje temporal con porcentaje angular. No reproducir automáticamente los 2,5 s completos al hacer hover.

## 6. Interacción principal: hover y extracción de hojas

El efecto prioritario es que, cuando el usuario posiciona el mouse sobre el folder, las hojas se deslicen parcialmente hacia la derecha, se escalonen un poco más y transmitan materialidad, sin parecer una explosión de papeles. La composición inicial creada en Blender es intencional. La interacción debe partir de ella y regresar exactamente a ella. No centrar todas las hojas ni generar offsets aleatorios por frame. No crear rotaciones excesivas, rebotes de goma ni movimientos de cámara bruscos.

Separar transformaciones por responsabilidad, adaptando el esquema a la escena existente:

```text
FolderInstance (posición/escala de galería)
  HoverGroup (leve elevación y escala opcional)
    TiltGroup (inclinación opcional, independiente del layout)
      GLTF scene / Folder_Root
        Cover_Front + Spine (clip Folder_Open)
        Document_* (deslizamiento local independiente)
        Cover_Back (fijo)
```

Al cargar una instancia y antes de animar, guardar posición, quaternion/rotación y escala de reposo de los seis nodos. En cada update calcular transforms absolutos desde esa base más el offset animado, no sumar desplazamientos acumulativamente. Desplazar X e Y en el espacio del padre Folder_Root (X derecha, Y arriba); preservar Z para conservar las separaciones en profundidad. Para una pequeña rotación en el plano de la hoja utilizar Z local en glTF, no Y como en Blender. Mantener escala Y de origen. No usar el índice de render ni `renderOrder` como sustituto de profundidad física.

Propuesta inicial de parámetros de hover, sujetos a pruebas visuales con el diseño y escala reales. Son offsets extra, no posiciones absolutas:

| Hoja (frente → fondo) | ΔX derecha (mm) | ΔY arriba (mm) | Δrot Z (grados) |
| --------------------- | --------------: | -------------: | --------------: |
| 01                    |              10 |            0,6 |           -0,15 |
| 04                    |               7 |           -0,7 |           +0,18 |
| 03                    |               5 |            1,0 |           +0,10 |
| 06                    |             3,5 |           -0,4 |           -0,10 |
| 02                    |               2 |            0,5 |           +0,05 |
| 05                    |               1 |              0 |           -0,05 |

Convertir mm a metros (×0,001) si la escala interna sigue siendo la del GLB. Los desplazamientos deben tener pequeñas diferencias de amplitud y velocidad; no implementar una cascada rígida de seis escalones idénticos. Evitar que la extracción parezca desarmar la carpeta. Usar las rotaciones solo de forma complementaria; primero probar la variante sin rotación añadida. Comprobar colisiones visuales, bordes y clipping. No modificar las mallas ni simular flexión con geometría que no la soporta.

Probar primero la cubierta cerrada con las hojas deslizándose, compararla con apertura sutil de 5–10° y elegir la que mejor encaje con el hover actual. La apertura completa se reserva a selección/clic solo si es coherente con el flujo actual de vista previa y lectura. No convertir hover en navegación ni sustituir la transición de lectura existente arbitrariamente. Tilt y elevación opcionales, no obligatorios: límites iniciales ±6° horizontal, ±3° vertical, +3–6 mm de altura y escala máxima 1,02. Evitar alterar el encuadre y la jerarquía de la galería. Mantener el efecto sobrio.

Motion: entrada ~250–400 ms, regreso ~350–550 ms (valores de prueba). Usar amortiguación dependiente de delta (`MathUtils.damp`, `1-exp(-lambda*dt)` o GSAP con overwrite) y diferentes respuestas leves por hoja. Revertir desde el estado instantáneo al entrar/salir rápidamente; nunca reiniciar desde cero de forma abrupta. Mantener los parámetros reunidos en una configuración tipada, no repartidos como magic numbers. Separar hover, foco, selección/preview y salida de la ruta. Si GSAP ya orquesta la navegación, integrarse con ese timeline en lugar de competir con él. No incorporar Rapier.

Hit testing: usar el sistema actual si es fiable; de lo contrario una zona estable asociada al folder cerrado (DOM o proxy/raycast) que no se mueva con el papel. Evitar hover flicker al pasar por las hojas, el recorte o los bordes. Desactivar la interacción al desmontar, actualizar el puntero según el rectángulo del canvas/área y respetar los eventos de scroll. En touch no exigir hover: conservar una vista previa por toque o la interacción actual, sin bloquear navegación. Soportar teclado, foco y prefers-reduced-motion. El cursor y hit area deben coincidir con la presentación. No renderizar frames continuamente en reposo si puede utilizarse invalidación bajo demanda; si se usa frameloop='demand', invalidar al cambiar estado y mientras las interpolaciones o sombras dinámicas estén activas.

## 7. Iluminación y sombras: requisito visual prioritario

No alcanza con que el modelo sea visible y animado. Debe percibirse la sombra de `Cover_Front` proyectada **sobre la superficie de Document_01**, especialmente junto al lateral derecho, esquinas y hendidura. Las hojas también deben oscurecer las que están detrás. Al extraerlas, la sombra debe permanecer asociada a la posición de la cubierta y de las hojas que ocluyen, no deslizarse como parte de una imagen impresa. La sombra debe separar las capas y transmitir el grosor real sin oscurecer todo el contenido. La referencia web puede utilizar distintas técnicas; no asumir que utiliza un algoritmo concreto.

Distinguir tres cosas: (1) cast shadow de cubierta a documentos; (2) sombra de contacto/oclusión local entre capas casi adyacentes; (3) sombra del conjunto sobre el entorno, opcional y no sustituto de (1) y (2). El modelo no contiene AO maps ni luces exportadas. Un normal map no proyecta sombras por sí mismo. No hornear la silueta de la tapa en el PNG de la hoja, no usar CSS drop-shadow como solución principal y no confiar únicamente en `<ContactShadows>` sobre el suelo. No utilizar luz de área como único caster si el renderer no soporta sus sombras.

### Primera implementación: sombras dinámicas reales

Conservar un renderer/canvas compartido si ya existe. Si se utiliza WebGLRenderer de Three.js o R3F, activar shadow maps en el renderer/Canvas; configurar una DirectionalLight o SpotLight con `castShadow`. Luz principal frontal superior izquierda (dirección local de referencia -X,+Y,+Z), con una iluminación de relleno/environment moderada que no lave las sombras. En una galería ubicar la luz respecto al mundo y al encuadre de todos los folders, no asumir que cada objeto permanece en el origen. Recorrer **cada Mesh descendiente** de los nodos para configurar `castShadow` y `receiveShadow`; no basta con marcar el Group. Asegurarse de que los morph targets afecten a la profundidad de sombra del lomo, especialmente si hay customDepthMaterial. Usar materiales PBR y calibrar tone mapping/exposición con el diseño existente; conservar blancos claros y grises con detalle. No aplicar sombras dos veces si el pipeline anterior ya contiene iluminación simulada en las texturas.

Valores orientativos para prueba aislada de un folder a escala de metros, no receta universal:

- DirectionalLight en (-0,35, 0,40, 0,45), apuntando al centro; intensidad de partida 2–2,5, reducir/aumentar según tone mapping y luz ambiente existente.
- Shadow map 2048×2048, PCF si está disponible y soportado en el renderer/version instalada; 4096 solo si se justifica tras medir.
- Frustum ortográfico inicial de 0,4–0,6 m de ancho/alto para una carpeta, ajustado a la caja de toda la geometría que proyecta/recibe sombra y a su movimiento. Para varias carpetas, calcular el volumen relevante y medir calidad en las capas finas.
- `near` y `far` lo más ajustados posible al volumen en espacio de luz; actualizar la cámara de sombras y el target si hace falta. Valores iniciales 0,01 y 2 m pueden servir para diagnóstico, no como ajuste final.
- `bias` cerca de cero (p. ej. -0,00001 a -0,00005) y `normalBias` inicialmente 0 o del orden de 0,00002–0,00005 m en escala original. Ajustar iterativamente para evitar acne, bandas y peter-panning. Bias es un offset de profundidad, normalBias es un desplazamiento geométrico; no trasladar valores entre escalas sin analizar. Verificar double-sided y shadowSide si se pierde la sombra de piezas delgadas.

Los espacios de 0,2 mm entre papeles son menores que muchos texels de mapas de sombra globales. Ejemplo: 0,6 m / 2048 ≈ 0,293 mm por texel (espacial, no precisión de profundidad). Por tanto ampliar el frustum a toda la galería puede impedir el efecto buscado, aunque se utilice 2048. Usar un CameraHelper/debug temporal, inspeccionar los frusta, normales y planos receptores. No usar una shadow light independiente por cada folder como primera solución. Si el renderer existente es WebGPU, adaptar a sus APIs y no copiar propiedades exclusivas de WebGL sin comprobar compatibilidad.

### Segunda implementación, solo si las sombras reales no resuelven el contacto

Evaluar una aproximación local y dinámica de oclusión de capas: proyectar la silueta de Cover_Front al plano del documento, con borde difuminado controlado en unidades locales, teniendo en cuenta sus transforms actuales, dirección de luz y la apertura; o una solución equivalente de contact shadow específica de la geometría. Puede utilizarse una máscara compartida de la silueta real de la cubierta (incluida la hendidura) o cálculo procedural, actualizando su transformación relativa a cada documento, modulación por apertura/separación y evitando que se vea sobre el fondo. Integrarla como multiplicación de iluminación/atenuación en la superficie receptora, no como un plano negro que tape texto o bordes. Evitar z-fighting, transparencias mal ordenadas y doble oscurecimiento con shadow maps reales. Si se usa `onBeforeCompile`, respetar renderer, uniforms y `customProgramCacheKey`; no romper PBR ni normal map. No agregar SSAO/GTAO global ni postprocesado pesado por defecto; evaluarlos solo si demuestran mejora y coste aceptable. Mantener la solución local como un fallback configurable si el mapa dinámico no da precisión suficiente en móviles.

Criterios visuales de aceptación: borde de la sombra claramente legible junto a la tapa; transición suave de unos pocos milímetros como máximo en cerrado; sombras no negras ni borrosas en exceso; documentos distinguidos por profundidad, no por líneas artificiales gruesas; sombra cambia con la extracción y la apertura; sin acne, parpadeos ni bandas al mover el cursor. La sombra del entorno no debe ser más protagonista que la carpeta.

## 8. Rendimiento, ciclo de vida y arquitectura

El GLB es ligero geométricamente pero 18 primitivas pueden implicar unas 18 draw calls base por instancia, más pasadas de sombra, según renderer y material. No interpretar 9 nodos como 9 draw calls. La memoria de las cuatro imágenes decodificadas RGBA es aproximadamente 23,8 MiB sin mipmaps, ~31,7 MiB con cadena completa; el peso de descarga comprimido no refleja GPU. Los mapas editoriales son los recursos variables más grandes. Una textura de portada y documento a resolución completa por cada artículo multiplicará el consumo: compartir recursos comunes, cachear y liberar por propiedad/refs. Si hay muchas instancias, usar lazy loading y variantes de resolución (p. ej. mitad para tarjetas lejanas). Considerar WebP para descarga externa y KTX2 solo tras medir memoria, compatibilidad y calidad. No introducir un decodificador nuevo sin necesidad. No crear un canvas WebGL por artículo ni reconstruir geometría/materiales cada frame. Mantener un canvas compartido o reutilizar el renderer actual. Limitar DPR según dispositivo y perfil. Renderizar únicamente cuando necesario y reducir costes fuera del viewport y en tab oculto. Evitar asignar objetos Vector3/Quaternion/arrays cada frame; precalcularlos o reutilizarlos.

Separar responsabilidades en las unidades que encajen con el repositorio: carga/cache del asset, creación de instancias y materiales, configuración de artículos, controlador de hover/apertura, iluminación/sombras, integración UI/route. No imponer nombres ni sobrearquitectura si existen módulos adecuados. Tipar el contrato de nodos/materiales y validar en desarrollo que todos existen. Mantener una referencia a cada una de las seis hojas y un mixer independiente por instancia. Compartir la geometría estática, el clip, normal map y mapa de bordes; las instancias deben conservar transformaciones y morphTargetInfluences independientes. No disponer recursos cacheados compartidos al desmontar una instancia. Liberar materiales clonados, texturas propias, acciones/mixers, listeners, RAF/tweens y recursos de sombra de propiedad del componente; invalidar correctamente en navegación Astro o remontaje React. Manejar errores de carga con un fallback HTML estático accesible y sin referencias al arte de prueba. Respetar fallback mobile, reduced-motion, navegación y los enlaces reales incluso sin WebGL.

## 9. Plan de ejecución y pruebas

1. Auditar el código real de Writing y su interacción actual; registrar archivos, dependencias y mecanismo de texturas/navegación. Localizar el GLB suministrado en el workspace (si no está, informar la ruta requerida en vez de inventarla). Colocarlo según la convención de assets existente; usar una URL compatible con base path y evitar duplicados/caché obsoleto. Si hay una versión más nueva del usuario, verificar contrato y utilizarla.
2. Cargar primero una instancia en la escena existente; encuadrar con la caja real en reposo, sin modificar pivotes ni rotar los ejes otra vez. Validar jerarquía, materiales, UV1, clip y morph targets. Probar la animación de apertura y cierre aislada.
3. Adaptar el pipeline editorial de Writing para aplicar la portada y documentos correctos, sincronizar colores y conservar el normal map. Verificar la portada original de la página, no el arte azul de prueba. Si hay contenido impreso en otras hojas, aplicar la solución de slots/UV correspondiente.
4. Integrar el controlador de hover y su retorno exacto a reposo, sin interferencia con navegación, selección, transición o demás instancias. Probar entradas/salidas rápidas, click durante hover y resize/scroll. Afinar la composición comparando con el sitio existente y la referencia visual.
5. Implementar sombras dinámicas y calibrar su contacto entre cubierta/documentos. Probar con diferentes ángulos de cámara, apertura 0/5/10/60/120° según uso y múltiples folders. Evaluar fallback local si es necesario.
6. Retirar la representación anterior solo después de validar la nueva. Eliminar código o assets obsoletos únicamente si no tienen consumidores ni son necesarios como fallback.
7. Ejecutar `npm run verify` y las pruebas Playwright relevantes según el repo; agregar pruebas enfocadas de Writing si no existen. Verificar desktop Chromium/Firefox/WebKit cuando estén disponibles, mobile/touch y prefers-reduced-motion. Revisar consola, carga de red, screenshots de reposo/hover/preview y métricas de renderer (`renderer.info` si corresponde) y FPS en hardware razonable. No declarar pruebas visuales o métricas que no fueron ejecutadas. Si el entorno no permite navegador real/GPU, explicitarlo y dejar instrucciones reproducibles.

### Definición de terminado

- Writing utiliza efectivamente EditorialFolder_6docs.glb y no la geometría anterior superpuesta.
- El diseño gráfico visible, la navegación y los contenidos actuales se conservan; sin portada azul de prueba.
- La jerarquía de nueve mallas se mantiene; seis documentos se mueven independientemente y no se pierden al exportar/cargar.
- El desorden inicial de Blender permanece; al entrar/salir del hover las hojas se deslizan de forma gradual y vuelven a los transforms iniciales sin drift, sin invertir capas y sin saltos.
- La cubierta y el lomo se abren/cierra sincronizados con `Folder_Open` cuando se requiere; ninguna acción de hover sobrescribe las pistas del clip.
- La sombra proyectada por la tapa y la separación entre documentos son visibles y se actualizan al moverse. No queda una sombra fija impresa sobre las hojas. Sin z-fighting, sombras flotantes ni flicker evidente.
- Se mantienen materialidad mate, textura de papel, legibilidad, colores y dos UV; cada artículo puede personalizarse sin afectar otros.
- No se degrada la funcionalidad existente en desktop/mobile; navegación por teclado, reduced-motion, carga/error y cleanup funcionan. No hay errores de consola, fugas evidentes ni recursos duplicados sin necesidad.
- `npm run verify` y pruebas relevantes ejecutadas con resultados reportados, o limitaciones justificadas.

## 10. Entrega esperada

Al terminar, explicar brevemente qué componentes existentes se adaptaron, qué archivos se crearon/modificaron/eliminaron, dónde se ubicó el GLB, cómo se aplican las portadas y textos, cómo se controla la animación, qué técnica de sombras se eligió y por qué, parámetros que puedo ajustar posteriormente, resultados de pruebas y limitaciones. Documentar el procedimiento de añadir un artículo (datos + textura o generador) sin reexportar Blender, salvo cambios geométricos o necesidad de slots nuevos. No afirmar que el resultado reproduce exactamente la web de Carter; reportar diferencias observadas. Dejar una implementación mantenible y no una demo desconectada de Writing.

## Referencias técnicas

- Repositorio y convenciones: https://github.com/IvanSarapura/personalpage ; https://github.com/IvanSarapura/personalpage/blob/main/AGENTS.md ; https://github.com/IvanSarapura/personalpage/blob/main/package.json
- Three.js: https://threejs.org/docs/ (GLTFLoader, AnimationMixer, AnimationAction, LightShadow, Texture, MeshPhysicalMaterial).
- Sombras: https://threejs.org/manual/en/shadows.html
- Validación glTF: https://github.khronos.org/glTF-Validator/
- Los números de geometría, nombres, UV, animación, imágenes y transforms aquí descritos proceden del GLB adjunto y su auditoría. Los parámetros de hover/iluminación son propuestas que requieren ajuste visual en el proyecto real.
