# Plan de implementación: carrusel horizontal de folders en Writing

Estado: propuesta inicial para implementar e iterar por fases.  
Referencia visual: [captura proporcionada](./Captura%20de%20pantalla%202026-12-14%20123543.png) y [Writing de Carter Ogunsola](https://carterogunsola.com/writing).

## 1. Objetivo y alcance

Evolucionar la carpeta 3D existente de `/writing/` hacia un carrusel horizontal con una carpeta activa y carpetas laterales en perspectiva. La primera iteración utilizará tres instancias del mismo modelo: `folder_00` será la carpeta actual; `folder_01` y `folder_02` serán copias visuales de prueba. El desplazamiento deberá ser suave y permitir avanzar y retroceder con rueda, trackpad, teclado y controles accesibles; en dispositivos táctiles también deberá permitir el gesto horizontal.

El primer objetivo es establecer una base estable para iterar la composición y el movimiento. Los títulos, colores, contenidos y animaciones particulares de futuros artículos se integrarán después. Las copias de prueba no deberán presentarse como artículos reales ni generar enlaces ficticios.

La referencia guía la composición y la sensación de profundidad. No se pretende reproducir sus recursos gráficos ni atribuirle una implementación o valores numéricos que no se hayan medido.

## 2. Estado actual verificado

- `src/components/WritingBackground.astro` crea una sola instancia visual y selecciona una única entrada mediante `.at(0)`. Incluye el fallback HTML, un toggle, una zona de interacción y un enlace al artículo. El contenedor persistente se utiliza durante las transiciones de Astro.
- `src/scripts/writing-folder.ts` carga el GLB, crea un renderer, una escena, una cámara y un mixer, configura materiales y sombras, y controla las animaciones y la interacción de una sola carpeta. La cámara se alinea con el rectángulo del contenedor; el canvas ocupa el viewport.
- `src/scripts/writing-model-cache.ts` obtiene y cachea los bytes del GLB con una versión derivada de su contenido. El recurso puede reutilizarse sin volver a descargarlo por instancia.
- `public/models/EditorialFolder_6docs.glb` contiene una carpeta con seis hojas independientes y el clip `Folder_Open`. El orden de profundidad documentado es `01 → 04 → 03 → 06 → 02 → 05`; no equivale al orden numérico.
- La impresión de la página 1 se aplica a `Document_01`; la página 2 se aplica a la cara frontal de `Document_04`. La separación de esa cara se realiza sobre una copia de la geometría durante la carga.
- `src/scripts/writing-overlay.ts` coordina la salida de la hoja, la navegación, el diálogo de lectura, el retorno y la restauración del foco. Su lógica actual presupone una única carpeta.
- `src/content.config.ts` define la colección editorial. En el momento de este plan existe una sola entrada en `src/content/writing/`, con estado `example`; la portada y el color actuales se configuran en `src/config/writing-cover.mjs`.
- Las pruebas de `tests/folder-model.spec.ts` cubren carga, caché, fallback, navegación, transición, foco, temas, táctil y movimiento reducido. `tests/folder-position.spec.ts` verifica la posición visual y el área interactiva del modelo actual.

### Comportamientos que se deben conservar

La apariencia y posición vertical de `folder_00`, los colores y texturas, la apertura de cubierta y lomo, el movimiento y retorno de las hojas, las sombras, el acceso al artículo real, el fallback, los temas, el foco y la navegación hacia y desde el diálogo de lectura deben seguir funcionando durante la transición al carrusel. No se modificará el GLB para resolver la distribución de la galería.

## 3. Análisis de la referencia y composición inicial

La captura muestra una carpeta destacada casi frontal, con la portada legible, y carpetas más estrechas a los lados. Las laterales se perciben giradas sobre el eje vertical y más alejadas; algunas quedan parcialmente fuera de la pantalla. Las carpetas conservan una alineación vertical semejante y una separación visible entre ellas.

Una captura fija no permite medir de forma fiable el ángulo real, la posición de la cámara, la profundidad ni la animación. La inspección disponible de la página de referencia no permite confirmar su comportamiento interactivo ni sus parámetros internos. Los siguientes valores son **hipótesis de arranque**, sujetos a comprobación visual:

| Elemento            | Punto de partida para el prototipo                                                                        |
| ------------------- | --------------------------------------------------------------------------------------------------------- |
| Carpeta activa      | Vista aproximadamente frontal, cercana a 0° en el eje vertical.                                           |
| Carpetas laterales  | Probar rotaciones de 45° a 65°; determinar el signo y la vista de cada lado en la escena real.            |
| Profundidad         | Mantener la activa algo más cerca que las laterales, con diferencias moderadas.                           |
| Tamaño y separación | Ajustar con la cámara, la profundidad y la anchura del viewport; evitar depender únicamente de la escala. |
| Posición vertical   | Partir de la composición actual y verificar espacio con la navegación y el borde inferior.                |

Definir los ángulos, separación, profundidad y límites en una configuración centralizada. Medir en capturas consistentes y registrar los valores elegidos y el viewport utilizado. No deducir un ángulo exacto a partir de la anchura aparente: también intervienen perspectiva, tamaño y profundidad.

## 4. Decisiones iniciales de interacción

1. Al entrar, `folder_00` queda activo. Los otros dos modelos se muestran como copias visuales de prueba, sujetos al espacio disponible.
2. El carrusel es finito en la primera versión. En los extremos no aparecen posiciones adicionales ni se genera un bucle artificial.
3. Rueda hacia abajo avanza al siguiente elemento: la composición se desplaza visualmente hacia la izquierda. Rueda hacia arriba vuelve al anterior. El desplazamiento horizontal del trackpad debe seguir una convención coherente que se validará en dispositivos reales.
4. Mientras se desplaza la galería, cada carpeta interpola posición y orientación según su distancia al centro. Al terminar la interacción se ajusta suavemente al elemento más cercano. La sensibilidad, el tiempo de asentamiento y el umbral de ajuste son parámetros a calibrar, no valores definitivos.
5. Solo la carpeta activa permite la apertura y transición de lectura. Un control explícito puede seleccionar una carpeta lateral antes de activar su contenido.
6. Con el artículo abierto o durante su transición de entrada y salida, la rueda y los gestos pertenecen a la lectura; el carrusel no debe responder. Al volver se conserva la carpeta activa y se restaura el foco cuando corresponda.
7. Con `prefers-reduced-motion: reduce`, los cambios se realizan sin interpolaciones prolongadas y la navegación mantiene la misma funcionalidad.

Estas decisiones constituyen una primera propuesta para probar. La dirección, el ajuste final, los ángulos y la interacción podrán revisarse tras evaluar el prototipo.

## 5. Arquitectura prevista

### 5.1 Escena y recursos

Mantener un solo canvas, `WebGLRenderer`, escena y cámara para la galería. Cargar y parsear el GLB una vez por montaje y crear una jerarquía independiente por instancia. Cada carpeta tendrá sus propios nodos, transformaciones, mixer, referencias a sus hojas y estado de interacción. Geometrías y texturas inmutables podrán compartirse; los materiales y texturas que varíen por artículo o tema deberán gestionarse según su propiedad real.

Separar el grupo exterior, responsable de la posición y orientación de la carpeta en la galería, de la jerarquía interior del GLB, responsable de apertura, lomo y hojas:

```text
Escena compartida
└── Carrusel
    ├── folder_00: transformaciones del carrusel
    │   └── GLB: cubierta, lomo y hojas
    ├── folder_01: transformaciones del carrusel
    │   └── clon independiente del GLB
    └── folder_02: transformaciones del carrusel
        └── clon independiente del GLB
```

No aplicar desplazamientos acumulativos sobre los nodos del GLB. Conservar sus transforms de reposo y calcular cada pose a partir de esos valores. Mantener el lomo y la cubierta asociados al clip original, y preservar sus morph targets y UV.

La función de creación de instancias deberá dejar claro qué recursos posee cada instancia y cuáles pertenecen a la escena. Al desmontar se liberarán mixers, geometrías clonadas, materiales y texturas propios; los recursos compartidos se liberarán una sola vez cuando ya no tengan consumidores. Revisar también cancelaciones durante cargas incompletas y pérdida o restauración del contexto WebGL.

### 5.2 Estado y renderizado

Definir un estado único de carrusel que incluya como mínimo posición actual, posición objetivo, índice activo, estado de entrada y estado de transición de lectura. El controlador de cada carpeta mantendrá por separado apertura, hover, preview y retorno. El cálculo del carrusel no escribirá sobre los transforms internos animados de las hojas.

Utilizar un único ciclo de actualización basado en tiempo transcurrido. Reutilizar la amortiguación existente cuando resulte adecuada, mantener el movimiento estable ante cambios de dirección y detener los frames cuando no haya animaciones pendientes o el documento esté oculto. No crear un bucle o renderer por carpeta.

### 5.3 Datos y contenido

Separar la identidad de instancia (`folder_00`) de la identidad editorial y de los nombres de malla (`Document_01`, `Document_04`). La colección real seguirá siendo la fuente de datos de artículos. Las copias de demostración no deben añadir entradas publicadas ni crear rutas falsas.

Cuando se integren más artículos, ampliar el esquema con los campos necesarios para portada, color y páginas impresas, con valores opcionales o compatibles con la entrada existente. Acordar una convención para rutas y versiones de assets y mantener HTML accesible con títulos y enlaces reales. Verificar la integración con las [colecciones de contenido de Astro](https://docs.astro.build/en/guides/content-collections/).

## 6. Plan por fases

### Fase 0. Línea de base

Resultado de la primera ejecución: [línea de base y evidencias](./writing-carrusel-fase-0.md). Se registraron capturas y pruebas; quedan pendientes las mediciones en GPU física, memoria y coste aislado de sombras. El fallo de la prueba de posición observado en WebKit se investigó y corrigió durante la fase 5.

1. Registrar viewport, tema, estado del repositorio y capturas de `folder_00` en reposo, hover, preview y transición hacia lectura; incluir una vista móvil y una de poca altura.
2. Ejecutar las verificaciones existentes pertinentes y anotar fallos anteriores al cambio, versiones de navegador y disponibilidad de WebGL.
3. Registrar una medición inicial reproducible de llamadas de dibujo, FPS o tiempo de frame, memoria cuando la herramienta lo permita y coste de sombras. Indicar dispositivo, resolución y DPR; no fijar presupuestos arbitrarios sin estos datos.
4. Confirmar los puntos de montaje, persistencia y limpieza en navegación directa, transiciones de Astro y retorno desde lectura.

**Aceptación:** existe una referencia visual y funcional reproducible y quedan documentadas las limitaciones del entorno.

### Fase 1. Extraer una instancia sin cambiar el resultado

Implementación realizada: la escena se mantiene en `writing-folder.ts`; la preparación de la instancia y su controlador se separaron en `writing-folder-instance.ts` y `writing-folder-controller.ts`. `folder_00` sigue siendo la única instancia. La instancia actual posee el GLB parseado y sus recursos; antes de compartir geometrías o texturas entre clones en la fase 2 habrá que introducir una propiedad compartida explícita, ya que no es seguro disponer recursos compartidos desde cada instancia.

Validación de la primera entrega: compilación, ESLint y Astro Check aprobados; 26 pruebas de Chromium aprobadas, con una comprobación adicional de recuperación tras un error de preparación de texturas. Tras un ajuste final limitado al registro de recursos para limpieza, se repitieron la compilación y la prueba de recuperación. En el diagnóstico final, las capturas de reposo y hover coincidieron exactamente con la referencia de fase 0; la vista previa se revisó visualmente y puede variar entre capturas por el momento de la animación. La limitación de WebKit y las mediciones en GPU física registradas en fase 0 siguen pendientes.

1. Separar la creación/configuración de una carpeta y su controlador del código de escena global, manteniendo el renderer y el canvas existentes.
2. Identificar materiales y geometrías clonados, mapas compartidos, mixer, listeners y recursos de sombra; definir su propiedad y limpieza.
3. Mantener `folder_00` como única instancia y conservar su apariencia, posición y comportamiento actuales.
4. Comprobar que hover, extracción, navegación, retorno, foco, temas, fallback y movimiento reducido siguen funcionando.

**Aceptación:** las pruebas relevantes pasan y la comparación visual no muestra cambios no intencionados. No se agregan todavía controles o contenido ficticio al usuario.

### Fase 2. Tres carpetas en una composición estática

Implementación inicial disponible únicamente en desarrollo con `?folder-preview=1`. La instancia central conserva la interacción existente; las dos copias de prueba son estáticas y no representan artículos. Véanse [la composición y sus verificaciones](./writing-carrusel-fase-2.md). Los ángulos, el espaciado, la iluminación lateral y el encuadre móvil siguen siendo parámetros de iteración.

1. Crear `folder_00`, `folder_01` y `folder_02` a partir del mismo modelo cargado, con grupos y mixers independientes.
2. Mantener las copias de prueba visualmente identificables durante desarrollo, pero sin rutas editoriales falsas. Definir cómo se habilita este prototipo y cómo se evita presentar copias como artículos reales en producción.
3. Aplicar las transformaciones exteriores iniciales desde una configuración compartida; comparar frontal, laterales, perspectiva, separación y recorte con la referencia.
4. Verificar que la animación de una instancia no altera las demás y que las texturas de ambas páginas aparecen en las caras previstas.
5. Ajustar cámara e iluminación para toda el área visible y evaluar si las sombras mantienen suficiente precisión.

**Aceptación:** hay tres instancias independientes en un único canvas, sin deformación del GLB, errores visibles, pérdida de contenido ni duplicación innecesaria de recursos.

### Fase 3. Desplazamiento y selección

Implementación inicial disponible en el prototipo de desarrollo. El movimiento, los controles y las verificaciones están descritos en [la entrega de fase 3](./writing-carrusel-fase-3.md); la integración editorial de las copias sigue correspondiendo a fases posteriores.

1. Implementar posición continua, objetivo e índice activo, con límites finitos y cálculo de transformaciones a partir de la distancia al centro.
2. Añadir rueda y trackpad, normalizando `deltaMode`, gestionando cambios rápidos de dirección y definiendo cuándo se captura el evento. No bloquear zoom del navegador ni el scroll de zonas que deban desplazarse verticalmente.
3. Ajustar suavizado y asentamiento; garantizar que el resultado no dependa de la frecuencia de frames y que no haya saltos al hacer resize o al volver a una pestaña oculta.
4. Incorporar controles de anterior/siguiente, teclado y gesto táctil horizontal. Preservar el scroll vertical y las acciones nativas cuando corresponda.
5. Respetar movimiento reducido y mantener los controles funcionales si no existe interacción por hover.

**Aceptación:** es posible recorrer los tres elementos en ambas direcciones, detenerse en cada uno, invertir el movimiento y alcanzar ambos extremos sin saltos, bloqueo de página ni reproducción continua de frames en reposo.

### Fase 4. Apertura y navegación coordinadas

Implementación inicial completada en el prototipo: la carpeta centrada controla su propio hover; solo `folder_00` tiene identidad editorial y puede abrir el artículo. El estado de selección, bloqueo, retorno y sus límites están descritos en [la entrega de fase 4](./writing-carrusel-fase-4.md). La conexión de más carpetas con artículos reales permanece en la fase 5.

1. Asociar el estado de hover, preview y selección a la instancia activa; desactivar interacciones superpuestas mientras la galería se desplaza o se abre un artículo.
2. Adaptar `writing-overlay.ts` para recibir la identidad del elemento seleccionado y coordinar la transición con el controlador correspondiente.
3. Asegurar que `folder_00` sigue navegando a su artículo real; las copias no llevan a URLs ficticias.
4. Suspender la interacción del carrusel durante el diálogo de lectura y sus transiciones. Restaurar índice, pose y foco al regresar, incluidos navegación atrás, recarga y BFCache cuando correspondan.

**Aceptación:** abrir y cerrar el artículo real preserva el comportamiento actual y no mueve ni activa carpetas involuntariamente.

### Fase 5. Contenido real y validación final

Avance: la entrada existente declara su portada y páginas en el contenido, y el esquema valida las rutas y los recursos requeridos para publicaciones. La prueba de posición de WebKit se corrigió y volvió a pasar. La integración de múltiples artículos reales en el carrusel de producción sigue pendiente: actualmente solo hay una entrada de ejemplo y Writing selecciona una sola entrada. Véase [el estado de fase 5](./writing-carrusel-fase-5.md).

1. Incorporar entradas, portadas y páginas reales cuando estén disponibles, con identidad estable y validación de datos. Retirar o desactivar las copias de prueba cuando ya no sean necesarias.
2. Validar escritorio, móvil, distintos tamaños y alturas, temas claro/oscuro, teclado, táctil, movimiento reducido y fallos de carga o WebGL.
3. Medir los costes frente a la línea de base y ajustar visibilidad, DPR, texturas o sombras únicamente cuando las mediciones lo justifiquen.
4. Revisar ciclo de vida, errores de consola, navegación repetida, consumo de recursos y compatibilidad con Chromium, Firefox y WebKit disponibles.
5. Ejecutar `npm run verify` y las pruebas Playwright relevantes. Si una comprobación falla por causas previas o por limitaciones del entorno, registrar el comando, el resultado y su alcance sin presentarlo como aprobado.

**Aceptación:** cada carpeta publicada corresponde a contenido real; la galería conserva acceso, rendimiento y comportamiento compatibles con los criterios anteriores.

## 7. Estrategia de verificación

Las pruebas deben comprobar comportamiento observable y riesgos reales, sin duplicar los detalles de implementación:

- **Regresión del modelo:** conservar la cobertura existente de materiales, carga, sombras visibles cuando sea verificable, hojas, apertura, retorno y cambios de tema.
- **Independencia:** al interactuar con una carpeta, verificar que las demás conservan sus poses y materiales esperados.
- **Entrada:** probar rueda en ambas direcciones, cambio rápido de sentido, trackpad cuando el entorno lo permita, teclado, botones, táctil y límites.
- **Coordinación con lectura:** comprobar que el carrusel no captura la rueda del artículo y que se restauran índice y foco al volver.
- **Responsividad:** comparar capturas de reposo y posiciones intermedias en escritorio, móvil y viewport bajo; verificar que la navegación no tape el modelo ni sus controles.
- **Accesibilidad y fallback:** comprobar nombres, foco visible, orden de teclado, movimiento reducido, enlaces reales y uso sin WebGL.
- **Ciclo de vida:** repetir montaje, desmontaje y navegación; revisar listeners y liberación de recursos compartidos y propios.
- **Rendimiento:** comparar mediciones con la fase 0, indicando hardware, navegador, DPR, número de carpetas visibles y configuración de sombras.

Las pruebas visuales deben usar tolerancias y condiciones controladas cuando sea necesario; evitar aserciones dependientes de un color concreto de portada si el objetivo es comprobar posición o interacción. Actualizar las pruebas actuales cuando cambien sus supuestos de una sola carpeta, sin eliminar cobertura funcional equivalente.

## 8. Decisiones pendientes para iterar

- Ángulos definitivos y si las carpetas a ambos lados miran en direcciones simétricas.
- Separación y profundidad según ancho y altura disponibles; número de carpetas visibles en móvil.
- Sensibilidad, inercia, umbral de selección y duración del ajuste final para mouse y trackpad.
- Forma exacta de seleccionar una carpeta lateral y cuándo habilitar su animación de apertura.
- Necesidad futura de un carrusel circular, filtros, indicadores o paginación.
- Diseño y datos reales de `folder_01` y `folder_02`; estrategia para portadas y documentos adicionales.
- Presupuesto de rendimiento y técnica de sombras, una vez medidas las condiciones de referencia.

Estas decisiones se resolverán con el prototipo y las mediciones, sin bloquear la extracción de una instancia ni fijar como definitivos los valores estimados de la captura.

## 9. Definición de terminado

- Una única escena muestra las carpetas previstas, con jerarquías y animaciones independientes.
- La carpeta activa se distingue visualmente y el desplazamiento permite recorrer la galería de forma suave y predecible.
- La interacción con rueda, trackpad, teclado y táctil convive con el scroll normal, la lectura y el movimiento reducido.
- El artículo existente mantiene su contenido, navegación, animaciones, foco, temas y fallback; no se publican enlaces ni artículos ficticios.
- El modelo conserva sus materiales, mallas, UV, animación y sombras dentro de los límites verificados; no hay errores ni fugas evidentes al navegar.
- La composición se verifica en los tamaños y navegadores disponibles, y los resultados, métricas y limitaciones quedan documentados.
- Las pruebas pertinentes pasan o se informan claramente los fallos y limitaciones preexistentes.
