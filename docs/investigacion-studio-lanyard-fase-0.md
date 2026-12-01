# Studio: investigación del lanyard — fase 0

> Estado posterior: se incorporaron para desarrollo local los archivos del fork `tag.glb` y `band.jpg`. Sus condiciones de licencia siguen sin confirmarse; su incorporación no demuestra derechos de publicación o redistribución.

> Actualización: se inspeccionó el [fork proporcionado](https://github.com/IvanSarapura/LanyardVercel) en el commit `8ee58b7d9b3be9fe07e5e6d9444739e86e1576a1`. La sección «Análisis del fork» complementa los límites originales indicados a continuación: el fork aporta código y recursos verificables, aunque no demuestra por sí solo el estado exacto del sandbox original.

## Alcance y estado

Esta fase reúne evidencia para una implementación posterior. No incorpora el lanyard, dependencias ni recursos a la aplicación. Hay dos referencias distintas: el [sandbox solicitado, `2vsq8k`](https://codesandbox.io/p/sandbox/lanyard-rope-physics-2vsq8k?file=%2Fsrc%2FApp.js), y el prototipo publicado en el [artículo de Vercel](https://vercel.com/blog/building-an-interactive-3d-event-badge-with-react-three-fiber#finishing-touches). No se ha demostrado que sean idénticos.

La API pública del sandbox devolvió HTTP 403; el editor y la vista previa no fueron accesibles mediante la herramienta web. No fue posible inspeccionar su código o sus versiones, compararlo con el prototipo del artículo ni capturar imágenes o una grabación de su comportamiento. Sus licencias tampoco están confirmadas. Por ello, los parámetros siguientes describen únicamente el prototipo final incluido en el artículo; no acreditan una reproducción exacta de `2vsq8k`.

## Situación del proyecto

- `src/pages/[section].astro` genera estáticamente las rutas `about`, `studio` y `contact`. Actualmente Studio muestra el título dentro del `Layout` compartido.
- `astro.config.mjs` no declara integraciones y `package.json` no incluye React, React Three Fiber, Three.js, Rapier ni MeshLine. El proyecto usa Astro, GSAP y componentes Astro.
- Una implementación basada en el prototipo requeriría evaluar la [integración oficial de React en Astro](https://docs.astro.build/en/guides/integrations-guide/react/) y el límite de una isla interactiva. Esto es una propuesta para la siguiente etapa, no un cambio realizado ni una decisión sobre versiones.

## Prototipo final del artículo

El ejemplo usa React, Three.js, `@react-three/fiber`, `@react-three/drei`, `@react-three/rapier`, `meshline` y `leva` para el control de depuración. El artículo no establece las versiones exactas en el código visible. El ejemplo final emplea un modelo de Blender y una textura remotos, precargados con `useGLTF` y `useTexture`:

| Recurso                                                                                                                                          | Resultado observado                       | Uso en el ejemplo                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- | ------------------------------------- |
| [tag.glb](https://assets.vercel.com/image/upload/contentful/image/e5382hct74si/5huRVDzcoDwnbgrKUo1Lzs/53b6dd7d6b4ffcdbd338fa60265949e1/tag.glb)  | HTTP 200; 261.320 bytes                   | Modelo de tarjeta y piezas metálicas. |
| [band.jpg](https://assets.vercel.com/image/upload/contentful/image/e5382hct74si/SOT1hmCesOHxEYxL7vkoZ/c57b29c85912047c414311723320c16b/band.jpg) | HTTP 200; 9.138 bytes; 1024 × 248 píxeles | Textura repetida de la cinta.         |

La disponibilidad técnica no establece derechos de reutilización: no se identificó una licencia para estos recursos ni para el código del sandbox, y la licencia del código del artículo también está pendiente de confirmación. Las licencias de las bibliotecas no conceden por sí mismas derechos sobre el modelo, la textura ni el código del ejemplo. Antes de incorporarlos al proyecto hay que verificar los derechos aplicables o emplear recursos propios autorizados.

### Escena y apariencia

- Cámara en `[0, 0, 13]`, campo de visión de 25 grados y luz ambiental de intensidad π.
- Entorno negro con desenfoque `0.75` y cuatro `Lightformer` blancos: intensidades 2, 3, 3 y 10. Los tres primeros se ubican en `[0, -1, 5]`, `[-1, -1, 1]` y `[1, 1, 1]`, con escala `[100, 0.1, 1]` y rotación `[0, 0, π/3]`; el cuarto está en `[-10, 0, 14]`, con escala `[100, 10, 1]` y rotación `[0, π/2, π/3]`.
- El grupo visual de la tarjeta tiene escala `2.25` y posición `[0, -1.2, -0.05]`. El modelo aporta las geometrías `card`, `clip` y `clamp`. El material de la tarjeta usa la textura del GLB, anisotropía 16, `clearcoat` 1, rugosidad de capa 0.15, rugosidad 0.3 y metalicidad 0.5; el clip usa rugosidad 0.3.
- La cinta se dibuja con MeshLine, textura repetida `[-3, 1]`, anchura 1 y `depthTest` desactivado. Su resolución se actualiza con el tamaño de la escena. La curva Catmull–Rom es de tipo `chordal` y se muestrea con `getPoints(32)`.

### Física e interacción

- Rapier utiliza gravedad `[0, -40, 0]`, interpolación y paso fijo de `1/60` segundos. Los segmentos dinámicos tienen amortiguación lineal y angular de 2, pueden dormir y declaran sus propios colliders.
- Un grupo en `[0, 4, 0]` contiene un anclaje fijo, tres segmentos iniciales en `x = 0.5`, `1` y `1.5`, y la tarjeta en `x = 2`. Los segmentos usan colliders esféricos de radio 0.1 y la tarjeta un cuboide con semiextensiones `[0.8, 1.125, 0.01]`.
- Tres uniones de cuerda de longitud máxima 1 conectan el anclaje y los segmentos; una unión esférica conecta el último segmento a la tarjeta en `[0, 1.45, 0]`.
- El arrastre captura el puntero, conserva el desplazamiento desde el punto de agarre y proyecta sus coordenadas a la escena. Mientras se arrastra, la tarjeta es cinemática; al soltarla vuelve a ser dinámica. El ejemplo despierta los cuerpos durante el arrastre.
- Para reducir vibraciones, interpola dos puntos intermedios de la cuerda con velocidades 10 y 50 y distancia limitada entre 0.1 y 1. También corrige la velocidad angular en el eje Y para orientar gradualmente la tarjeta hacia la cámara.

## Próximos pasos y criterios de cierre

1. Conseguir acceso al sandbox solicitado y registrar su código, versiones, recursos y condiciones de uso. Comparar su escena y comportamiento con el ejemplo del artículo; obtener capturas y una grabación de referencia en escritorio y móvil. La igualdad entre referencias permanece sin verificar hasta completar esta comparación.
2. Resolver los derechos de código, modelo y textura antes de integrarlos. Si no se obtiene autorización suficiente, preparar recursos propios o con una licencia adecuada y documentar las diferencias visuales.
3. En una etapa posterior, evaluar las versiones compatibles de Astro, React y las bibliotecas 3D, así como el tamaño de descarga y la carga diferida de la isla. Consultar la [guía de componentes de frameworks de Astro](https://docs.astro.build/en/guides/framework-components/).
4. Definir y verificar comportamiento móvil, puntero y táctil, movimiento reducido, alternativa accesible, ausencia de WebGL, limpieza de recursos y rendimiento. Comparar el resultado con la referencia accesible en los tamaños acordados.

La investigación del artículo y del estado actual del proyecto queda registrada. La comparación exacta con `2vsq8k`, la evidencia visual y la confirmación de licencias siguen pendientes por los límites anteriores; no deben considerarse cerradas por este informe.

## Análisis del fork proporcionado

La revisión corresponde al [repositorio LanyardVercel](https://github.com/IvanSarapura/LanyardVercel), commit `8ee58b7d9b3be9fe07e5e6d9444739e86e1576a1`. El README indica que se creó con CodeSandbox. La procedencia declarada por el usuario lo vincula con la referencia solicitada, pero no se pudo comparar directamente con el sandbox `2vsq8k` ni verificar su historial anterior a este commit inicial.

### Estructura y ejecución

- `src/index.js` monta `App` con `createRoot`, importa el CSS y escribe la raíz en la consola. `public/index.html` contiene `#root`; declara un manifiesto e icono que no aparecen entre los archivos del repositorio.
- `src/App.js` contiene la escena y toda la interacción. `src/styles.css` aplica tamaño completo a `html`, `body` y `#root`, elimina márgenes y usa `#111` para el fondo del documento. El entorno 3D añade su propio fondo negro. Estas reglas globales pertenecen a una demo a pantalla completa y no se deben trasladar indiscriminadamente al sitio.
- `package.json` utiliza `react-scripts` con scripts `start`, `build`, `test` y `eject`. No hay lockfile, pruebas propias ni archivo de licencia en los archivos examinados. El repositorio incluye además `thumbnail.png`, `public/work_.png` e `id-transformed.glb`, que no se importan ni se usan en el código de la aplicación.
- `id-transformed.glb` contiene los nodos `SM_Card` y `SM_Metal`, materiales `M_Card` y `M_Metal`, y declara `KHR_draco_mesh_compression` y `EXT_texture_webp`. No es intercambiable directamente con `tag.glb`: este último expone `card`, `clip`, `clamp`, `base` y `metal`, que son los nombres que usa la aplicación.

### Dependencias declaradas

| Paquete                                  | Versión declarada                      |
| ---------------------------------------- | -------------------------------------- |
| `react`, `react-dom`, `react-reconciler` | `0.0.0-experimental-45804af1-20241021` |
| `@react-three/fiber`                     | `9.0.0-alpha.8`                        |
| `@react-three/drei`                      | `9.96.4`                               |
| `@react-three/rapier`                    | `1.3.0`                                |
| `three` / `@types/three`                 | `0.160.1` / `0.160.0`                  |
| `meshline`                               | `3.2.0`                                |
| `react-scripts`                          | `5.1.0-next.14`                        |

Son declaraciones exactas del manifiesto, no una instalación verificada: sin lockfile no se conocen con certeza todas las versiones transitivas originales. React, React Three Fiber y react-scripts son versiones experimentales o preliminares. Reproducirlas tal cual no garantiza compatibilidad con Astro ni es una decisión apropiada sin comprobar pares de dependencias, funcionamiento y mantenimiento. Tampoco es necesario incorporar `react-scripts` a Astro. El artículo incorpora `leva` para activar la depuración de física; el fork no lo declara ni lo usa.

### Comparación con el artículo y recursos

La escena, la física, los materiales, la geometría y el arrastre de `src/App.js` corresponden al prototipo final publicado en el artículo con los parámetros documentados arriba. Las diferencias visibles en código son principalmente las rutas locales `/tag.glb` y `/band.jpg` y la ausencia del control de depuración con `leva`. Esto no acredita una comparación en ejecución ni implica que el fork sea idéntico al sandbox remoto actual.

Se descargaron temporalmente los dos recursos enlazados por el artículo y se compararon sus hashes SHA-256 con los del fork. Ambas parejas son idénticas byte por byte:

| Archivo    | SHA-256                                                            |
| ---------- | ------------------------------------------------------------------ |
| `tag.glb`  | `0e98c648156a6c39b27327c640e47ba3235add87afa1c88e998c8fa6f80f208a` |
| `band.jpg` | `59489ab6905a11cdf98d7e569afa635b9a3ffa1b7ae7328f84f956ebbf48ec2f` |

El modelo empleado mide 261.320 bytes y lleva la imagen JPEG `VercelCard` integrada; la cinta mide 9.138 bytes. La coincidencia demuestra identidad de estos archivos concretos, no derechos de uso. El fork no incluye una licencia identificable para su código ni para los recursos; siguen pendientes las condiciones del código original y de los recursos visuales.

### Implicaciones para Studio

1. Integrar únicamente una isla React localizada en Studio y conservar el layout, tema, navegación y estilos globales de Astro. La integración oficial y la hidratación deberán seleccionarse y comprobarse en una fase posterior; `client:only` y `client:visible` tienen comportamientos SSR distintos.
2. Evaluar una combinación estable y compatible de React, Fiber, Drei, Rapier, Three y MeshLine mediante sus requisitos reales y una instalación reproducible; no presumir que las versiones experimentales del fork sean necesarias para obtener la misma apariencia.
3. Acordar los recursos y su licencia; después servirlos de forma coherente con la configuración de rutas y `base` de Astro. Si se sustituye la tarjeta, conservar o adaptar explícitamente los nombres de geometrías, materiales y su escala.
4. El canvas necesita dimensiones explícitas y adaptación a pantallas estrechas; el diseño full-screen del fork no resuelve por sí solo su encaje en la página. Comprobar encuadre, densidad de píxeles, interacción táctil y convivencia con el scroll en dispositivos reales.
5. El ejemplo cambia el cursor global del `body`, utiliza captura de puntero y crea vectores/curva durante su funcionamiento. Al adaptarlo hay que limitar los efectos al componente, restaurar estados al desmontar o cancelar el gesto y verificar limpieza y navegación mediante `ClientRouter`.
6. Prever carga diferida, estado de carga, fallo de recursos o WebGL, alternativa accesible y preferencia de movimiento reducido. Evaluar rendimiento y peso con mediciones reales antes de fijar umbrales; la demo no demuestra estas garantías.

No se instaló ni ejecutó el fork durante esta revisión. Quedan pendientes las capturas y pruebas de comportamiento en escritorio y móvil, la verificación de derechos y la comparación directa con el sandbox original si se obtiene acceso. No se han modificado código, dependencias ni recursos de la aplicación.
