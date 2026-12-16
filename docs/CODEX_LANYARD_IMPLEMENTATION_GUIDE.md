# Guía de contexto e implementación para Codex — Lanyard 3D interactivo

> **Instrucción de trabajo:** utilizá este documento como contexto técnico y especificación del proyecto. Antes de escribir código, inspeccioná el repositorio y los assets disponibles. No asumas que los nombres, rutas, versiones, escalas o transformaciones coinciden con un ejemplo externo. Implementá en etapas verificables, conservando el trabajo existente. El objetivo es una cinta textil flexible, no una cuerda tubular con una textura aplicada.

## 1. Objetivo del proyecto

Estamos desarrollando una credencial 3D interactiva para una página personal/portfolio, inspirada en la credencial interactiva de Vercel Ship y en componentes como React Bits Lanyard. La implementación debe ser propia y aprovechar el modelo de Blender que ya construimos y texturizamos.

Buscamos un resultado visual profesional: una credencial suspendida que el usuario pueda agarrar, desplazar y soltar con el cursor (y, cuando corresponda, con interacción táctil). La credencial debe reaccionar con peso, gravedad, inercia, oscilación, amortiguación y movimiento natural de sus componentes. La cinta debe doblarse y retorcerse como una banda de tela plana, conservando su ancho, su espesor aparente, su estampado y la continuidad con la pieza textil que rodea el anillo metálico.

El propósito no es reproducir una animación fija de Blender ni mostrar un GLB rígido. Queremos una simulación interactiva en tiempo real, con geometría deformable mediante `THREE.BufferGeometry`, materiales PBR y un sistema físico adecuado para web.

### Qué distingue esta implementación

- La cinta tiene ancho, dos caras exteriores, bordes longitudinales y un pequeño espesor. No debe verse como un cilindro, una línea, una cuerda redonda ni una superficie que siempre mire a la cámara.
- Existe una pequeña pieza textil denominada `Strap_End`, plegada alrededor del anillo metálico. La cinta principal debe continuar desde sus dos extremos, sin aparecer desconectada.
- La credencial, el gancho y los anillos fueron separados y disponen de pivotes y jerarquías. No deben convertirse indiscriminadamente en una única malla rígida.
- La tela tiene fibras entrelazadas, color negro profundo, microrrelieve, terminaciones longitudinales, costuras y estampado personalizable.
- La apariencia debe mantenerse durante la deformación y no solamente en reposo.
- La implementación debe ser mantenible, modular y eficiente. Evitar una demo monolítica, hacks dependientes de un ángulo de cámara y abstracciones que no sean necesarias.

## 2. Estado del trabajo y límites de la información

El modelado, las pruebas de deformación y el texturizado se hicieron en Blender mediante scripts de Python y comprobaciones visuales. El proyecto se preparó para exportación GLB. Las versiones recientes del `.blend`, los GLB exportados y los PNG definitivos deben inspeccionarse en el repositorio o ser proporcionados por el usuario: este documento no contiene sus bytes ni certifica que la última exportación haya sido ejecutada exitosamente.

Datos confirmados en el tutorial por resultados de consola y comprobaciones del usuario:

- `Strap_Main_Reference`: 885 vértices y 704 caras en la malla base; dimensiones reportadas `(0.1040000021, 1.4046003819, 0.3132000268)` en Blender; modificador `Fabric Thickness` de tipo `SOLIDIFY`; UV `FabricUV`; posteriormente se creó `FabricMetricUV`.
- Los centros y los cinco vértices de cada extremo de la malla base de `Strap_Main_Reference` coincidían con los anclajes y los bordes de `Strap_End`. La prueba de distancias dio `[[0.0, 0.0026], [0.0026, 0.0]]` (las coincidencias están en la diagonal).
- Las pruebas de Shape Keys de flexión y torsión funcionaron visualmente en una copia experimental. **No eran simulaciones físicas ni demostraciones de conservación exacta de longitud.**
- Desactivar `use_rim` en Solidify de ambas piezas eliminó una línea de separación visible. Se generaron después bordes laterales selectivos y el usuario confirmó que quedaron bien.
- El usuario validó las costuras y comprobó que el estampado se repetía correctamente; también resolvió la recarga del PNG al sustituirlo.

Otros valores y nombres que siguen a continuación proceden del análisis previo del `.blend` y de los scripts del tutorial. Verificarlos contra los assets finales; pueden haber cambiado durante el trabajo local. No tomar una dimensión de bounding box como longitud de tela desplegada. No inferir el estado del GLB de la mera existencia de un script de exportación.

## 3. Stack y restricciones de integración

Stack objetivo: TypeScript, Three.js, Rapier 3D. El portfolio se viene desarrollando con interés en Astro y tecnologías frontend modernas, pero **el framework concreto del repositorio, sus dependencias y su arquitectura se deben detectar primero**.

- Si el repositorio utiliza Astro + React, considerar un componente cliente aislado con React Three Fiber (`@react-three/fiber`), Drei y `@react-three/rapier`, si encajan con las versiones instaladas. Si utiliza Three.js directo, mantener esa arquitectura y utilizar Rapier directamente. No migrar el sitio ni introducir React solamente por preferencia personal.
- Verificar `package.json`, lockfile, scripts, gestor de paquetes, convenciones, TypeScript, lint y pruebas. Consultar tipos y documentación de las versiones realmente instaladas antes de elegir APIs.
- Mantener SSR seguro: WebGL, WASM, `window`, `document` y canvas deben inicializarse en cliente. En Astro, elegir la directiva de hidratación según la estructura real y el comportamiento requerido.
- No agregar dependencias innecesarias, no modificar páginas ajenas, no reemplazar assets originales y no instalar librerías sin justificarlo.
- Priorizar una escena aislada y reproducible que permita depurar el componente antes de integrarlo al portfolio.

## 4. Assets de Blender y de exportación

Se propuso guardar la versión editable final como `VercelLanyardV8-Final.blend`. El nombre real puede variar. La estructura esperada es:

```text
Lanyard/
├── VercelLanyardV8-Final.blend
├── strap_print.png
├── textures/
│   ├── fabric_basecolor.png
│   ├── fabric_normal.png
│   ├── fabric_final.png
│   ├── fabric_printed_front.png
│   ├── fabric_printed_back.png
│   └── fabric_texture_config.json
└── export/
    ├── Lanyard_Reference.glb
    └── Lanyard_Dynamic.glb
```

Los nombres y rutas son el contrato previsto, no una garantía de presencia. Adaptar los paths al sistema de assets del repositorio. Si faltan archivos, reportar cuáles; no fabricar sustitutos que aparenten ser los originales. Se permite un modo de depuración procedural claramente identificado para avanzar con las físicas si faltan texturas, sin dar por validada la estética final.

### 4.1. Diferencia entre los GLB

- `Lanyard_Reference.glb`: modelo completo, con cinta principal estática. Es el patrón visual y geométrico. Sirve para recuperar la trayectoria inicial, ancho, espesor, orientación, materiales y fase UV, y comparar resultados.
- `Lanyard_Dynamic.glb`: modelo sin `Strap_Main_Reference` ni sus bordes laterales. Conserva la credencial, componentes metálicos, `Strap_End`, costuras, bordes y anclajes. Es la base de la escena interactiva. La cinta principal se genera en runtime.
- Si solo existe el GLB completo, se puede ocultar la cinta y sus bordes originales al cargarlo y construir el reemplazo, sin eliminar los assets. Preferir el GLB dinámico si está validado.
- Los objetos `Strap_End_OLD` y `Strap_Main_Deformation_Test` son respaldos/pruebas y no deben aparecer en la escena final.

La exportación fue planteada con modificadores evaluados, UVs, normales, tangentes, materiales, eje Y hacia arriba, sin animaciones, sin Shape Keys y sin Draco inicialmente. Las costuras eran curvas editables en Blender; verificar que la exportación las haya convertido efectivamente en geometría. Inspeccionar el GLB real: no asumir que se conservaron todos los nodos ni que sus nombres son idénticos.

### 4.2. Nodos esperados y responsabilidades

| Nodo                                | Responsabilidad                                       |
| ----------------------------------- | ----------------------------------------------------- |
| `Hook_Mount`                        | Raíz/punto de montaje del conjunto exportado          |
| `Hook_Root`                         | Pivote del gancho                                     |
| `SM_Core.001`                       | Componente metálico central                           |
| `SM_Ring.002`                       | Anillo metálico                                       |
| `SM_LowerHook.002`                  | Gancho inferior                                       |
| `SM_UpperRing.003`                  | Anillo superior alrededor del cual pasa la tela       |
| `Card_Pivot`                        | Pivote de la credencial                               |
| `SM_Card`                           | Malla de la tarjeta y su diseño                       |
| `Strap_Anchor`                      | Referencia de anclaje de la cinta                     |
| `Strap_End`                         | Pieza textil corta y plegada alrededor del anillo     |
| `Strap_Join`                        | Referencia central entre los dos extremos de la cinta |
| `Strap_Join_Front`                  | Centro de un extremo de la cinta principal            |
| `Strap_Join_Back`                   | Centro del otro extremo                               |
| `Strap_End_Stitching`               | Costuras tridimensionales, hijas del Strap_End        |
| `Strap_End_LateralEdges`            | Cierre de los bordes longitudinales del Strap_End     |
| `Strap_Main_Reference`              | Cinta principal estática de referencia                |
| `Strap_Main_Reference_LateralEdges` | Cierre lateral de la cinta de referencia              |

Jerarquía de referencia del proyecto de Blender (verificar la exportada):

```text
Hook_Mount
└── Hook_Root
    ├── SM_Core.001
    ├── SM_LowerHook.002
    │   └── Card_Pivot
    │       └── SM_Card
    ├── SM_Ring.002
    └── SM_UpperRing.003
        ├── Strap_Anchor
        └── Strap_End
            ├── Strap_Join
            ├── Strap_Join_Front
            ├── Strap_Join_Back
            ├── Strap_End_Stitching
            └── Strap_End_LateralEdges
```

La cinta principal y su borde lateral se exportan únicamente en la versión de referencia. Su ubicación exacta en el árbol debe inspeccionarse. `Hook_Mount` **no es necesariamente el anclaje fijo superior de la cinta en el espacio de la escena**; es un nodo del conjunto metálico. Crear un anclaje de simulación independiente si corresponde.

### 4.3. Dimensiones, sistemas de coordenadas y topología

| Parámetro                                    |                    Valor de referencia en Blender |
| -------------------------------------------- | ------------------------------------------------: |
| Ancho de ambas piezas                        |                                             0.104 |
| Espesor de tela                              |                                            0.0012 |
| Solidify offset                              |                                                 0 |
| Separación entre centros Front/Back          |                                            0.0026 |
| Strap_End, malla base                        | 555 vértices / 440 quads (111 filas × 5 vértices) |
| Strap_Main_Reference, malla base             | 885 vértices / 704 quads (177 filas × 5 vértices) |
| Longitud desplegada aproximada del Strap_End |                                          0.182406 |
| Altura recta propuesta de cinta principal    |                                             1.248 |
| Radio propuesto de retorno superior          |                                             0.156 |

En el sistema local original de `Strap_End`, los Empties se definieron como:

```text
Strap_Join       = (0, 0.055,  0)
Strap_Join_Front = (0, 0.055,  0.0013)
Strap_Join_Back  = (0, 0.055, -0.0013)
```

Estas coordenadas son informativas. **No copiar esos valores como posiciones globales en Three.js.** Blender usa Z-up, glTF utiliza Y-up y el exportador puede insertar transformaciones o reordenar vértices. Los nombres de nodos también pueden ser saneados por `GLTFLoader` (por ejemplo, puntos en los nombres). Inspeccionar `gltf.scene`, `gltf.parser.json` cuando sea necesario y las matrices efectivas.

Actualizar las matrices mundiales antes de leer los anclajes (`updateWorldMatrix`/`updateMatrixWorld`, según el caso). Transformar posiciones con `getWorldPosition` o `matrixWorld`, y direcciones usando la transformación apropiada. Calcular la posición de todos los puntos en un único espacio: mundo de simulación o local del grupo que contiene la cinta, nunca una mezcla. Si los buffers de la cinta son locales a un grupo, convertir las posiciones físicas mediante la inversa de la matriz mundial de dicho grupo. Mantener escala uniforme; detectar escalas no uniformes y resolverlas explícitamente. No convertir unidades de Blender a metros sin inspeccionar configuración, dimensiones reales y escala de importación.

El GLB triangula quads y puede duplicar vértices en UV seams, superficies de espesor o materiales. **No asumir que conserva 885 vértices ni el orden original de las filas.** Para recuperar una trayectoria exacta, preferir una exportación auxiliar de centros de filas, tangentes y UV desde el `.blend` original; alternativamente inspeccionar/reconstruir la trayectoria desde el GLB de referencia de manera robusta. No reconstruirla a partir de índices consecutivos sin comprobar su semántica.

## 5. Arquitectura propuesta

Separar claramente cuatro responsabilidades:

```text
Interacción (pointer / drag)
              ↓
Simulación física (posiciones, orientaciones, restricciones)
              ↓
Reconstrucción de la cinta (centros, frames, BufferGeometry)
              ↓
Materiales PBR, iluminación y render

GLB dinámico → jerarquía de la credencial, pivotes y anclajes
GLB referencia → trayectoria de reposo y comparación visual
```

La resolución de la simulación no tiene que coincidir con la resolución del render. Como punto de partida, probar alrededor de 24 segmentos físicos en el recorrido completo (ajustar a 32–48 si la curvatura o estabilidad lo requiere), y aproximadamente 128–176 segmentos visuales. Son presupuestos iniciales, no requisitos rígidos. La cantidad real debe decidirse mediante pruebas de estabilidad, apariencia y rendimiento.

### 5.1. Topología física de la cinta

El modelo de referencia tiene dos ramas que salen de `Strap_End` y se conectan por un retorno superior. La pieza `Strap_End` completa el pequeño tramo inferior alrededor del anillo. No modelar la cinta principal como una única rama sin explicar cómo se cierra el recorrido.

Recorrido conceptual:

```text
                Apoyo superior de la escena
                         ∩
                         │ │
                   Rama A│ │Rama B
                         │ │
          Strap_Join_Front   Strap_Join_Back
                        \___/
                       Strap_End
                      Anillo/gancho
                          |
                      Credencial
```

Para una credencial suspendida en pantalla, usar un soporte superior fijo o cinemático configurable. Definir si el retorno se fija mediante uno o dos puntos cercanos, o una guía; comenzar con una solución simple y estable que mantenga el lazo visible y no introduzca un vértice artificialmente agudo. Las dos ramas deben transmitir fuerzas al conjunto metálico y a la tarjeta. En reposo la longitud de la cinta puede generar holgura natural. No recalcular la longitud de reposo durante cada arrastre.

### 5.2. Física: alternativa inicial recomendada

Empezar con una solución basada en Rapier, utilizando cuerpos rígidos y restricciones a lo largo de la línea central de la cinta. Cada cuerpo representa una porción física, no una sección renderizada como un bloque visible.

- Soporte superior fijo o cinemático.
- Cadena(s) de cuerpos dinámicos ligeros, vinculados mediante juntas de longitud/distancia o juntas esféricas según las APIs y el comportamiento que se necesite. Verificar la semántica: una restricción de cuerda de distancia máxima permite holgura y no es equivalente a una restricción de longitud exacta; las juntas esféricas mantienen anclajes coincidentes, pero no imponen resistencia a torsión por sí solas.
- Uniones inferiores al conjunto de la credencial, en los anclajes físicos derivados de los nodos. Evitar colocar ambas uniones exactamente en el mismo punto si eso elimina la orientación o genera degeneración. Si la separación real de 0.0026 causa inestabilidad en la escala física, emplear una unión central robusta para el prototipo y controlar visualmente los dos extremos por separado; declarar esta aproximación y revisar después su acoplamiento.
- Cuerpos separados para la tarjeta y el gancho solamente si las articulaciones justifican ese grado de libertad. En un MVP, puede utilizarse un único cuerpo rígido para el conjunto completo; después añadir articulación de `Card_Pivot` y, si es necesario, del gancho/anillos. No simular cada malla metálica solo por existir.
- Usar colliders simples (cajas para la credencial, cápsulas/esferas pequeñas para segmentos). Evitar colliders trimesh dinámicos complejos. Configurar filtros de colisión para que segmentos adyacentes no se expulsen mutuamente.
- Masa relativa coherente: la credencial y metal pesan más que cada porción de tela. Ajustar dimensiones, densidades, gravedad, solver, damping y fricción en conjunto. No introducir cifras de masa como mediciones reales si no se conoce la escala física.
- Usar paso de tiempo fijo (por ejemplo 1/60 s) y subpasos limitados cuando sean necesarios; con R3F/Rapier respetar la API de step existente, sin ejecutar dos solvers por frame. Limitar acumulación de tiempo tras suspender la pestaña. No calcular integración física con un delta arbitrariamente grande.
- Activar CCD de forma selectiva si se detecta tunneling (por ejemplo en la tarjeta durante arrastres rápidos), no globalmente sin medir.

Una cadena de juntas por sí sola simula principalmente una cuerda. Para que la apariencia de la banda sea creíble, incorporar explícitamente rigidez a flexión y control de torsión (sección 6). Si los grados de libertad de Rapier son insuficientes, evaluar una solución PBD/XPBD de cinta o un modelo de varilla orientada. No apilar dos simulaciones que compitan por las mismas posiciones.

### 5.3. Alternativa de mayor fidelidad: PBD/XPBD

Si la cadena rígida no consigue una flexión o torsión adecuada, considerar partículas con restricciones de distancia, flexión, orientación y, si se requiere, dos columnas de partículas (bordes izquierdo y derecho) conectadas transversal y diagonalmente. Esto permite simular explícitamente el ancho y la resistencia al cizallamiento. Una línea central con directores orientados también puede ser suficiente y más barata.

Rapier puede seguir gestionando tarjeta, metal, colisiones y arrastre. Si se utiliza un solver separado para la cinta, definir cómo se intercambian fuerzas/impulsos con los cuerpos rígidos y cómo se respetan anclajes en ambos sentidos. Una simulación visual que solo sigue al cuerpo no reproduce la tensión de la cinta sobre él; puede aceptarse en un prototipo, pero no describirla como acoplamiento físico completo. No introducir XPBD de entrada si la solución inicial satisface los requisitos.

## 6. Ribbon BufferGeometry: núcleo visual

### 6.1. Estructura de la malla

Construir una banda indexada con dos superficies, frontal y posterior, y dos paredes laterales longitudinales. Puede usarse una subdivisión transversal de 4 segmentos (5 vértices por fila) para seguir el modelo original, o una resolución menor si no hay flexión transversal y la apariencia se conserva.

- Centros de filas: `C_i` a lo largo de la curva.
- Tangente unitaria: `T_i`.
- Dirección transversal de ancho: `W_i`, perpendicular a `T_i`.
- Normal geométrica: `N_i`, perpendicular a ambas, con signo consistente con winding y material.
- Ancho `w`, espesor `h` derivados de la referencia/escala.

Representación conceptual:

```ts
// Coordenadas locales de la cinta. No es código completo.
const across = (j / widthSegments - 0.5) * width;
const front = center + across * widthAxis + (thickness / 2) * normal;
const back = center + across * widthAxis - (thickness / 2) * normal;
```

En código real, utilizar `Vector3` o arrays sin asignaciones innecesarias y operaciones vectoriales explícitas. Generar índices una sola vez; invertir el winding de la cara posterior. Asignar grupos/materiales distintos a frente, reverso y laterales; duplicar vértices en bordes donde sean necesarias normales, tangentes o UV distintas. Mantener las dos terminaciones transversales **sin tapas** porque conectan con `Strap_End` y ya se comprobó que las tapas producían una línea artificial.

No usar `TubeGeometry` para la cinta. `Line`, `MeshLine` o una tira orientada hacia la cámara pueden servir para depurar la trayectoria, no como representación final.

### 6.2. Trayectoria y orientación sin flips

Interpolar los puntos físicos para obtener una línea central suave (por ejemplo Catmull–Rom centrípeta o una spline controlada por tangentes). La interpolación debe preservar los extremos y evitar overshoot cerca de la unión. No permitir que una spline produzca una curvatura imposible, atraviese la tarjeta o aumente excesivamente la longitud visual.

Usar frames de transporte paralelo (rotation-minimizing frames) u orientaciones coherentes proporcionadas por la física. No construir cada frame con `cross(tangent, worldUp)` sin tratamiento de singularidades: produce flips cuando la tangente se alinea con el eje de referencia.

Procedimiento recomendado:

1. Obtener el frame inicial desde el borde real de `Strap_End` (o metadata exportada), incluyendo el signo y orden transversal.
2. Calcular tangentes a partir de diferencias centrales; tratar puntos coincidentes y tangentes degeneradas.
3. Transportar el eje de ancho con la mínima rotación entre tangentes consecutivas; reortogonalizar y normalizar.
4. Introducir torsión controlada mediante orientación física o un ángulo de roll interpolado y amortiguado alrededor de la tangente.
5. Corregir la orientación al llegar al otro extremo mediante una distribución suave del error de roll a lo largo de la cinta, sin un giro brusco de 180°. Considerar el recorrido completo, el orden de los extremos y el signo de los ejes.
6. Mantener continuidad temporal del frame entre actualizaciones; no reiniciar arbitrariamente sus signos. Tratar los casos de tangentes opuestas mediante un eje de rotación estable.

La cinta debe poder girar sobre su eje longitudinal cuando el usuario retuerce la credencial, pero no colapsar su ancho ni volverse una superficie de billboard. El transporte paralelo reduce torsión geométrica artificial; no constituye por sí mismo una simulación de resistencia a torsión. Incorporar restricciones o un modelo de roll cuando corresponda.

### 6.3. Unión exacta con Strap_End

Este es un requisito central. Los anclajes Front/Back son centros de los extremos, no describen por sí solos toda la sección transversal.

- Leer las posiciones mundiales de `Strap_Join_Front` y `Strap_Join_Back` en cada actualización física/renderizada coherente.
- Obtener también el eje transversal, tangente y normal reales del borde de `Strap_End`. Idealmente exportar los cinco vértices de cada fila extrema o metadata de su frame desde Blender. Como alternativa, derivarlos de la geometría evaluada y de los nodos, verificando signos y ejes con el GLB de referencia.
- Fijar las secciones extremas del ribbon a las posiciones de los bordes correspondientes, no únicamente a su centro. Reproducir el espesor evaluado y la orientación de las dos superficies. Evitar una separación o solapamiento perceptible.
- Alinear las primeras/últimas filas mediante una transición suave hacia la curva física. La tangente de salida y la normal deben coincidir con la pieza fija o aproximarse de manera controlada. Las costuras y bordes del Strap_End deben seguir su transformación.
- No añadir una segunda unión metálica ni reconstruir `Strap_End` innecesariamente.
- Si la cinta y `Strap_End` tienen UVs o materiales diferentes, conservar su densidad física y comparar la fase del tejido en reposo y durante el movimiento. No confundir un corte de normal/tangente con una abertura geométrica.

### 6.4. Actualización y rendimiento de BufferGeometry

Crear una sola vez los `BufferAttribute` (position, normal, uv, índices y, si se usan, tangentes), grupos y materiales. Actualizar las posiciones en buffers preasignados; marcar `needsUpdate` y usar `DynamicDrawUsage` cuando sea apropiado. Actualizar normales según los frames o `computeVertexNormals` como primera implementación. Si hay normal mapping, las tangentes deben seguir la deformación: calcularlas analíticamente con el frame y handedness de UV o utilizar un método compatible con el renderer que derive el espacio tangente de las derivadas. No dejar tangentes estáticas de una malla deformada sin comprobarlo.

Actualizar bounding sphere/box cuando sea necesario o desactivar frustum culling de la cinta de forma justificada si su bounding volume dinámico no es fiable. Evitar recrear geometrías, materials, texturas y objetos temporales en cada frame. En React no almacenar la simulación de cada frame en state; usar refs y bucles de actualización. Liberar recursos GPU y físicos al desmontar, sin destruir texturas compartidas por otros componentes.

## 7. Materiales, UVs y estampado

### 7.1. Aspecto original

El tejido se diseñó como poliéster negro con un patrón entrelazado simple. Se ajustó a fibras más grandes y a un color más oscuro. Valores de referencia finales del material procedural:

| Propiedad                                      |                   Valor |
| ---------------------------------------------- | ----------------------: |
| Densidad de entramado                          |     40 celdas por ancho |
| Color de fibra oscuro (RGB lineal Blender)     | `(0.001, 0.001, 0.001)` |
| Color de fibra claro (RGB lineal Blender)      | `(0.006, 0.006, 0.007)` |
| Metallic                                       |                       0 |
| Roughness                                      |                    0.64 |
| Sheen Weight                                   |                    0.08 |
| Specular IOR Level de Blender                  |                    0.30 |
| Bump Strength / Distance del material original |          0.40 / 0.00022 |
| Ancho / transición del borde textil            | 0.020 / 0.015 del ancho |
| Oscurecimiento del borde                       |                    30 % |
| Relieve relativo del borde                     |                    75 % |

Los colores lineales no son códigos hex sRGB. El mapa normal ya incorpora el baking del relieve, por lo que no hay que volver a multiplicarlo por el Bump Strength original. El material final de exportación usa fuerza normal uniforme (inicialmente 1), sin reducción localizada de relieve en el borde; esto fue una simplificación consciente. No trasladar `Specular IOR Level` literalmente a `specularIntensity` sin verificar la conversión. Preferir copiar los materiales ya interpretados por GLTFLoader.

### 7.2. Texturas y escalas

| Archivo                      | Uso                                                                                             |
| ---------------------------- | ----------------------------------------------------------------------------------------------- |
| `fabric_basecolor.png`       | Tile del tejido central, sin bordes ni estampado, 256 × 256 previstos, sRGB                     |
| `fabric_normal.png`          | Tile de microrrelieve, tangent-space +Y (OpenGL), 256 × 256 previstos, datos lineales           |
| `fabric_final.png`           | Composición del tejido negro y bordes oscuros, repetible en V                                   |
| `fabric_printed_front.png`   | Tejido, bordes y estampado delantero, repetible en V                                            |
| `fabric_printed_back.png`    | Composición posterior con orientación del estampado ya corregida                                |
| `strap_print.png`            | PNG transparente independiente, sin fondo ni fibras                                             |
| `fabric_texture_config.json` | Metadatos reales del baking: `width`, `height`, `repeat_length`, `uv_scale_v` por textura final |

Los mapas base y normal se generaron para un período completo de dos celdas del patrón checker. Para densidad 40, la repetición esperada es 20 en U y 20 por cada unidad métrica V. Verificar los valores reales en GLB y metadata. La rugosidad es constante y no requiere un mapa de imagen.

En Blender, `FabricUV` es el UV normalizado original. `FabricMetricUV` utiliza U de 0 a 1 sobre el ancho y V basado en la distancia acumulada sobre la tela dividida por su ancho. V puede superar 1 y ser negativo. Se ajustó la fase de la cinta principal para mantener continuidad con el Strap_End: el script de corrección utilizaba V negativo a lo largo de la cinta principal, y una pequeña corrección de longitud para cerrar el patrón con período `2 / DENSITY`. También podía invertir U según el orden del borde.

Por lo tanto:

- Definir UVs de la geometría dinámica a partir de las distancias **de reposo** (material coordinates), no de la longitud actual de la curva. Así el estampado acompaña la tela y no se desliza cuando se mueve. Una variación física pequeña de longitud estirará el dibujo con el material, como corresponde.
- Recuperar la fase, signo y orientación efectivos de la referencia o exportar metadata auxiliar. El GLB puede invertir V respecto a Blender; no aplicar otra inversión por costumbre. Si el material usa `TEXCOORD_1` u otro canal, generar el atributo correspondiente (`uv`, `uv1`, etc. según la versión de Three.js) o adaptar una copia de sus materiales/texture channels. No asumir que `FabricMetricUV` se exportó como TEXCOORD_0.
- Para las texturas finales, el Mapping original usaba escala U = 1 y escala V = `uv_scale_v` del JSON. El normal tiene una escala diferente: normalmente `(20,20)`. Conservar transformaciones por textura, no aplicar una única escala global a todo el material.
- No invertir U nuevamente en la cara posterior si se utiliza `fabric_printed_back.png`: la corrección del espejo ya está horneada. Validar ambas caras con un texto asimétrico. El signo de tangentes/normales debe seguir el winding y las UV de cada superficie.
- Texturas cargadas manualmente: baseColor/estampado en `SRGBColorSpace`; normal en `NoColorSpace` (o equivalente de la versión instalada); repetición en V, normal repetible también en U. Verificar orientación `flipY` frente a los assets glTF, no duplicar el flip del loader. Usar mipmaps y anisotropía razonable, medir aliasing/moiré en una cinta lejana.

### 7.3. Dos modos de material, en orden de implementación

**Modo A — reproducción fiel del GLB (primero):** extraer o clonar del GLB de referencia los materiales que utilizan los PNG compuestos y el normal map. Mantener `KHR_texture_transform`, canales UV, sampler, color space y propiedades PBR. Si se cargan archivos externos, reproducir esas configuraciones mediante el JSON y la inspección del GLB. Usar las tres variantes esperadas `M_Strap_EXPORT_Fabric`, `M_Strap_EXPORT_Front`, `M_Strap_EXPORT_Back`. Los laterales utilizan tejido negro. `Strap_End` puede tener estampado o no según el GLB final; respetar lo existente. Comparar con la referencia bajo la misma cámara e iluminación.

**Modo B — estampado intercambiable (después):** mantener el tile de tejido, normal y PNG transparente independientes. Componer baseColor con el estampado usando alfa, preservando las fibras y su microrrelieve. Alternativas: composición mediante canvas/offscreen canvas cuando cambia el diseño, generando un tile final; o integración controlada en el shader/material con `onBeforeCompile` u otra técnica compatible con el renderer instalado. Si se usa canvas, contemplar la composición en espacio de color correcto y la resolución; si se usa shader, combinar en espacio lineal y mantener las rutas PBR. No mezclar estas dos estrategias en la primera versión. El cambio del PNG no debe reconstruir la geometría ni el solver. Mantener una ruta sencilla para reemplazar recursos y gestionar su disposal.

El formato previsto del diseño en Figma es 256 × 1024 px (1:4), PNG transparente @2x = 512 × 2048. Margen lateral recomendado 24 px y longitudinal 64 px en el frame base; un logotipo longitudinal puede rotarse 90°. Parámetros de referencia: `REPEAT_LENGTH = 4.0`, `PRINT_OPACITY = 0.90` como recomendación estética (el valor real puede ser 1.0), `PRINT_OFFSET = 0`, `REVERSE_DIRECTION = False`. La relación de aspecto del PNG determina la longitud de repetición sin distorsión; considerar el pequeño ajuste métrico del UV. En el material de doble cara, el reverso se construyó con `U' = 1 - U` para corregir el espejo del estampado. Para composiciones nuevas, conservar el normal debajo de la tinta y no oscurecer la tela entera por una imagen con fondo negro.

### 7.4. Continuidad y limitaciones del baking

El período final de color impreso y el período de fibras pueden diferir. El JSON registra el período común que se utilizó para hornear. No recalcularlo arbitrariamente si existe metadata válida. El período de impresión no necesariamente cierra exactamente en ambas uniones del loop; preservar la configuración visual de referencia y, si se desea continuidad total, ajustar la fase/longitud del estampado o dejar un margen sin impresión cerca del Strap_End. La continuidad del entramado fue preparada; la del estampado completo no se certificó en ambas uniones durante movimiento.

## 8. Interacción y comportamiento dinámico

La interacción debe ser natural, no un seguimiento rígido del cursor.

- Raycast sobre la credencial o collider apropiado. Al presionar, guardar punto de agarre local y profundidad/plano de arrastre. Usar pointer capture cuando corresponda, y contemplar pointercancel, pérdida de foco y touch.
- Convertir el cursor a objetivo 3D mediante un plano de arrastre consistente con la cámara. Utilizar un cuerpo cinemático objetivo y una junta temporal, o un sistema de fuerzas/resorte amortiguado que lleve el punto de agarre al objetivo. No teletransportar un cuerpo dinámico en cada evento ni actualizar posiciones de render independientemente de la física.
- Limitar velocidad/fuerza, evitar impulsos extremos y conservar la inercia al soltar. Despertar cuerpos cuando sea necesario. La cinta debe limitar el desplazamiento por su longitud física.
- Definir libertad de rotación coherente: inicialmente oscilación del conjunto; en una segunda etapa, pivot de tarjeta y gancho con restricciones angulares y damping adecuados. Los nodos de Blender no son joints físicos: se deben crear en runtime. Evitar reparenting que cambie matrices mundiales sin intención.
- Colisiones con credencial/gancho y entre ramas: implementar filtros y colliders, y comprobar casos de arrastre cruzado. Si la autocolisión total no está implementada, documentarlo. No prometer ausencia absoluta de penetraciones con una simulación de línea central.
- Respetar el scroll y la navegación del portfolio. Activar `touch-action`/captura solamente donde resulte necesario. Ofrecer un estado inicial estable, restablecimiento tras errores numéricos y una alternativa estática o movimiento reducido para usuarios con `prefers-reduced-motion`.

## 9. Iluminación, cámara y acabado visual

Conservar el diseño de la credencial y los materiales metálicos del GLB. No reemplazarlos por colores arbitrarios si ya existen. Usar iluminación ambiental/HDRI o entorno equivalente compatible con el portfolio, luces suaves y configuración de renderer/color management coherente. Comparar la apariencia bajo la misma iluminación y exposición: Blender y Three.js no necesariamente presentan el mismo tone mapping ni iluminación de entorno.

La cinta debe verse negra y ligeramente satinada, no gris brillante ni plástico. Evitar bloom exagerado, sombras duras sin justificación y una normal map excesiva. Comprobar el tamaño del texto a la distancia final de visualización. No incorporar elementos visuales ajenos al diseño de la página sin autorización. Mantener cámara/encuadre responsivos y presupuestos de DPR razonables.

## 10. Plan de ejecución por hitos

### Hito 0 — Auditoría y preparación

Inspeccionar el repositorio, assets, versiones, paths, escena de referencia y dinámica. Obtener un inventario de nodos, materiales, texturas, UV channels, dimensiones, matrices y extensiones glTF. Validar las rutas del JSON y PNG. Reportar qué se encontró y qué falta. Si es posible, usar un visor local o una escena de depuración para mostrar anclajes y ejes. Guardar un registro de las decisiones y riesgos. No pedir datos que pueden obtenerse del repositorio.

### Hito 1 — Render estático y contrato de anclajes

Cargar el GLB de referencia y el dinámico en una escena aislada. Mostrar uno a la vez y comparar. Dibujar marcadores depurables para Front/Back, ejes y pivotes. Recuperar la longitud de reposo y la orientación de cada extremo. Si no se pueden inferir con confianza, proponer un pequeño script de exportación de metadata de Blender (centros de filas, extremos, frames, UV y matriz), o pedir exclusivamente el asset faltante. No empezar físicas sobre ejes no verificados.

### Hito 2 — RibbonGeometry sin físicas

Construir la malla de cinta con una trayectoria fija de reposo equivalente a la referencia. Incorporar superficies, bordes, UV, normales y materiales. Conectar ambos extremos con `Strap_End`. Probar curvas y torsiones sintéticas sin interacción, incluyendo una torsión moderada similar a las pruebas previas de 35° de flexión y 45° de torsión. Confirmar que ancho y espesor se mantienen dentro de tolerancias, sin flips ni cortes. No avanzar hasta que la malla visual se comporte correctamente.

### Hito 3 — Simulación física inicial

Crear cuerpos, restricciones, apoyo superior y cuerpo de la credencial. Visualizar el esqueleto físico y sus anclajes. Iniciar desde una configuración cercana al reposo para evitar una explosión inicial. Actualizar el ribbon a partir de posiciones físicas interpoladas. Comprobar longitud, estabilidad, gravedad y oscilación antes del drag. Ajustar parámetros mediante configuración centralizada. Documentar si la rigidez/torsión es física, aproximada o visual.

### Hito 4 — Arrastre y articulaciones

Implementar pointer drag, liberación, inercia y damping. Incorporar el pivot de la tarjeta y el gancho si la solución inicial los trataba como una sola pieza. Probar distintos puntos de agarre y arrastres extremos. Verificar los dos extremos de la cinta durante el movimiento, no solamente en reposo.

### Hito 5 — Materiales definitivos y personalización

Conservar los PNG horneados inicialmente; integrar después el modo de estampado independiente. Verificar legibilidad de ambas caras, normal mapping con deformación, bordes, costuras, fase UV, cambios de textura y coherencia de iluminación. Evitar regenerar los assets de Blender a menos que un defecto concreto lo justifique.

### Hito 6 — Integración y optimización

Integrar en la página real del portfolio respetando su diseño y SSR. Evaluar rendimiento desktop/mobile, resize, DPR, scroll, montajes/desmontajes, fallback sin WebGL, touch y reducción de movimiento. Medir antes de optimizar; no introducir Draco, KTX2 o un sistema de LOD complejo sin necesidad demostrada. Preservar archivos fuente y una demo aislada de depuración.

## 11. Organización de código sugerida

Adaptar esta estructura a la del repositorio existente. Es una propuesta, no una orden de crear todos los archivos inmediatamente.

```text
src/.../lanyard/
├── LanyardScene.tsx           # composición de escena y lifecycle (si usa React)
├── LanyardModel.tsx           # GLB, jerarquía y asociación visual/física
├── RibbonMesh.tsx             # actualización visual / integración con renderer
├── ribbonGeometry.ts         # creación y actualización de BufferGeometry
├── ribbonFrames.ts           # tangentes, transporte paralelo, roll y frames
├── lanyardPhysics.ts         # cuerpos, constraints y parámetros del solver
├── lanyardAnchors.ts         # contrato de nodos, matrices y secciones de unión
├── lanyardMaterials.ts       # carga/copia PBR, UV transform y estampado
├── lanyardInteraction.ts     # arrastre y liberación
├── lanyardConfig.ts          # parámetros editables, sin magic numbers
└── tests/                    # pruebas de geometría, UV, frames y restricciones
```

Si la integración no usa React, utilizar clases o funciones TypeScript equivalentes. Separar funciones matemáticas puras de dependencias de escena para poder probarlas. Mantener nombres descriptivos, tipos explícitos y comentarios que expliquen decisiones no obvias. Incluir un modo debug desactivado por defecto (centros de filas, ejes, anclajes, colliders y estadísticas). No crear una interfaz visible de controles de laboratorio en el portfolio final salvo que se solicite.

## 12. Criterios de aceptación y pruebas

Los siguientes umbrales son objetivos iniciales propuestos, no mediciones previas ni garantías. Ajustarlos al tamaño real de escena y documentar la razón. Medir en el mismo espacio de coordenadas.

| Área        | Criterio                                                                                                                                                                                |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Assets      | No faltan nodos funcionales, no aparecen copias experimentales; credencial y costuras visibles                                                                                          |
| Unión       | Error de coincidencia de cada borde extremo idealmente ≤ 1 % del ancho (objetivo más estricto: dentro del espesor o menor); sin abertura visible bajo los ángulos de cámara previstos   |
| Ancho       | Secciones mantienen aproximadamente el ancho de reposo (objetivo ≤ 1 % de error para ribbon geométrico sin flexión transversal)                                                         |
| Espesor     | Se mantiene el espesor de referencia; paredes laterales continuas y sin tapas en las uniones                                                                                            |
| Longitud    | No crece con el tiempo ni durante arrastres sostenidos; objetivo inicial de error relativo en recorrido físico ≤ 1–2 % en condiciones normales, medir también durante esfuerzos máximos |
| Orientación | Frames ortonormales, sin saltos injustificados de signo, NaN ni torsiones abruptas; transiciones suaves en ambos extremos                                                               |
| Textura     | Densidad de fibras estable, UV de material fijo, estampado legible en ambas caras, sin desplazamientos al deformarse                                                                    |
| Física      | Reposo estable, caída y oscilación amortiguada, arrastre limitado por la cinta, liberación con inercia y recuperación sin explosiones numéricas                                         |
| Colisiones  | No hay penetraciones visibles persistentes con la tarjeta/gancho en interacciones normales; limitaciones de autocolisión documentadas                                                   |
| Rendimiento | Objetivo de 60 FPS en desktop razonable y modo degradado fluido en móvil; medir en dispositivos reales antes de afirmar una cifra                                                       |
| Lifecycle   | No hay acumulación de listeners, cuerpos, texturas o geometrías al montar/desmontar o redimensionar                                                                                     |

Pruebas unitarias sugeridas: muestreo por distancia acumulada; posiciones de extremos; ancho de cada fila; winding y normales; frame con tangente vertical/opuesta; continuidad temporal; UV sin cambios tras deformación; transformación mundo/local con rotación de padres; detección de anclajes faltantes. Pruebas de integración: reposo prolongado, arrastre suave, arrastre rápido, liberación, cruce lateral, rotación, resize, touch, pérdida de foco, cambio de estampado y desmontaje. Utilizar las herramientas de prueba ya disponibles en el repositorio.

## 13. Qué evitar

- Sustituir el modelo por el GLB original de Vercel o React Bits, descartando el trabajo realizado en Blender.
- Usar `TubeGeometry`, `MeshLine` o un plano que sigue la cámara como resultado final.
- Fusionar de manera irreversible `Strap_End`, gancho y tarjeta o perder sus pivotes.
- Hacer coincidir únicamente los centros de anclaje y dejar los bordes abiertos o mal orientados.
- Confundir un GLB exportado con un rig físico. Las Shape Keys experimentales no se necesitan en runtime.
- Recalcular UV por longitud actual cada frame, dejar normales/tangentes obsoletas o invertir indiscriminadamente el normal map.
- Aplicar la gravedad al mesh visual y a Rapier al mismo tiempo, o mover el objeto físico directamente con el cursor sin restricciones.
- Implementar 177 cuerpos físicos porque la malla original tiene 177 filas.
- Introducir muchas dependencias, un shader complejo o un solver propio completo antes de validar un MVP.
- Afirmar que se preservó la apariencia, que las físicas son realistas o que se alcanzó una tasa de frames sin pruebas observables.

## 14. Instrucción final para Codex

Actuá como un ingeniero frontend/3D encargado de continuar un proyecto existente, no como un generador de una demo genérica.

Primero, inspeccioná los assets y el repositorio. Presentá un diagnóstico concreto: stack real, archivos encontrados, jerarquía GLB, anclajes, materiales, UVs, riesgos de integración y propuesta de implementación por etapas. Identificá cualquier discrepancia con esta guía y usá el asset real como fuente de verdad.

Después, **implementá el primer hito que aún no esté resuelto**, con el mínimo cambio necesario y una forma concreta de comprobarlo. Si los assets y la escena base están disponibles, priorizá una cinta plana `BufferGeometry` que coincida en ambos extremos con `Strap_End`, reproduzca los materiales de referencia y pueda deformarse de forma controlada antes de incorporar la física completa. No te limites a producir un plan si podés avanzar de manera segura con el código. Si un requisito depende de archivos ausentes, explicitá el bloqueo, no inventes datos y avanzá en las partes independientes que sí se pueden verificar.

Al terminar cada hito, indicá archivos modificados, decisiones técnicas, comandos ejecutados, resultados reales, pruebas manuales necesarias y próximos pasos. No declares completado un hito que solo se ha implementado pero no validado. Preservá el trabajo del usuario, evitá modificaciones destructivas y no hagas commits ni despliegues sin autorización explícita.

### Referencias técnicas para consultar según las versiones instaladas

- Three.js: https://threejs.org/docs/ (BufferGeometry, BufferAttribute, GLTFLoader, MeshStandardMaterial, MeshPhysicalMaterial, color management).
- Rapier JavaScript: https://rapier.rs/docs/user_guides/javascript/ (rigid bodies, joints, colliders, simulation step, collision groups).
- React Three Fiber: https://r3f.docs.pmnd.rs/ (si corresponde al repositorio).
- React Three Rapier: https://github.com/pmndrs/react-three-rapier (si corresponde al repositorio).
- Especificación glTF 2.0: https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html (materiales, UV, convenciones y extensiones).

Estas referencias son puntos de partida para verificar las APIs; no fijan versiones ni sustituyen la inspección del proyecto.
