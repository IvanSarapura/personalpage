# Plan de implementación: Lab interactivo con GSAP

Estado: propuesta técnica; no se ha implementado ni se ha confirmado todavía la fidelidad visual de los estados interactivos de la referencia.

## Objetivo y alcance

Crear `/lab/` como catálogo de experimentos de C-Writing con las vistas Wheel, List y Grid, inspirado en [Lab de Carter Ogunsola](https://carterogunsola.com/lab). Debe funcionar en móvil y escritorio, con ratón, táctil y teclado; respetar movimiento reducido; y conservar una presentación legible sin JavaScript. El contenido, los vídeos, las imágenes y las URLs deben ser propios o estar autorizados: la licencia de GSAP no concede derechos sobre los recursos de la referencia.

### Lo que se ha comprobado

- El HTML público de la referencia contiene once experimentos distintos y repite sus enlaces seis veces. Tiene un grupo de tres botones para «List», «Wheel» y «Grid», tarjetas y una vista previa con imagen y vídeo. Eso no demuestra por sí solo cómo funciona la rueda ni cómo se ven los tres estados en cada dispositivo.
- [Rotating Gallery](https://carterogunsola.com/lab/rotating-gallery) es un experimento individual, no la documentación de la rueda del índice. No extrapolar sus parámetros.
- Actualmente el proyecto usa Astro estático, TypeScript estricto, `ClientRouter`, una ruta genérica `src/pages/[section].astro` y no tiene GSAP ni pruebas de navegador instalados. `/lab/` muestra contenido provisional. `npm run verify` ejecuta formato, lint, Astro check y build.
- Aún no hay un catálogo ni medios de Lab definidos. Se utilizarán datos de ejemplo claramente identificados durante el desarrollo; no inventar enlaces o proyectos reales.

## Fase 0 — Documentación y referencia visual

1. Antes de programar, examinar la página real en escritorio y móvil: estado inicial; interacción con rueda, arrastre y pulsación; límites y repetición; vistas List y Grid; orden y tamaño de las tarjetas; paneles de información; animaciones; controles y estados de foco. Registrar capturas y vídeos de cada estado, dimensiones de viewport, esquema de color y fecha.
2. Confirmar visualmente qué presentación corresponde a cada uno de los tres botones «List», «Wheel» y «Grid» y registrar exactamente cómo se activa.
3. Registrar valores observables: número de tarjetas visibles, trayectoria, posición del proyecto activo, comportamiento de las miniaturas, textos, jerarquía, tiempos aproximados y cambios durante el desplazamiento. No deducir mediciones ni físicas exactas a partir de HTML sin estilos.
4. Contrastar [Astro routing](https://docs.astro.build/en/guides/routing/), [componentes](https://docs.astro.build/en/basics/astro-components/), [estilos](https://docs.astro.build/en/guides/styling/) y [ciclo de vida del ClientRouter](https://docs.astro.build/en/guides/view-transitions/).
5. Revisar la [instalación de GSAP](https://gsap.com/docs/v3/Installation/), [Core](https://gsap.com/docs/v3/GSAP/), [Flip](https://gsap.com/docs/v3/Plugins/Flip/), [Observer](https://gsap.com/docs/v3/Plugins/Observer/), [ticker](https://gsap.com/docs/v3/GSAP/gsap.ticker/), [context](https://gsap.com/docs/v3/GSAP/gsap.context%28%29/) y [matchMedia](https://gsap.com/docs/v3/GSAP/gsap.matchMedia%28%29/). Confirmar importaciones con la versión instalada y registrar plugins explícitamente.

**APIs candidatas permitidas:** `gsap.set`, `gsap.to`, `gsap.timeline`, `gsap.matchMedia`, `gsap.ticker.add/remove`; `Flip.getState`/`Flip.from` para cambios de distribución si la medición lo justifica; `Observer.create`/`kill` o eventos nativos para entrada gestual. Son opciones, no dependencias obligatorias. Usar `Draggable` e `InertiaPlugin` solo si la observación demuestra que aportan una interacción necesaria.

**Verificación:** matriz documentada de observaciones y dudas; fuentes disponibles; diferencia explícita entre comportamiento observado e hipótesis. **Evitar:** copiar valores del experimento Rotating Gallery o afirmar fidelidad exacta antes de comparar las capturas.

## Fase 1 — Modelo de proyectos y ruta

1. Crear una fuente de datos tipada, por ejemplo `src/data/lab.ts`, con identificador estable, título, categoría, descripción, recursos, texto alternativo y destino opcional. Validar IDs únicos y rutas; distinguir ejemplos de contenido real. Si un elemento no tiene destino real, presentarlo como contenido, no como enlace ficticio.
2. Crear una ruta específica `src/pages/lab.astro` y retirar `lab` de `getStaticPaths()` en `src/pages/[section].astro`, evitando rutas duplicadas. Conservar `Layout`, el título, el idioma, el menú y el modo de tema.
3. Crear un componente Astro para renderizar una lista semántica de proyectos desde una sola fuente. HTML y lista legibles antes de cargar JavaScript; medios con dimensiones conocidas y texto alternativo apropiado.
4. Instalar GSAP desde npm solo durante la implementación, con lockfile y versión registrada. No añadir React ni una dependencia de física sin necesidad.

**Referencias:** [Astro routing](https://docs.astro.build/en/guides/routing/), [componentes](https://docs.astro.build/en/basics/astro-components/), [instalación GSAP](https://gsap.com/docs/v3/Installation/).

**Verificación:** build produce una sola ruta `/lab/`; lista visible con JavaScript bloqueado; HTML no contiene enlaces falsos; lint y Astro check sin errores. **Evitar:** reutilizar textos, imágenes, nombres o enlaces de terceros como contenido de C-Writing; duplicar tarjetas interactivas para simular infinitud.

## Fase 2 — Layout y estados

1. Implementar componentes y estilos propios de Lab, aislados de la cabecera. Empezar por móvil y adaptar después a escritorio y a pantallas de baja altura, zoom y tamaños intermedios.
2. Definir un único estado explícito: `{ view: 'wheel' | 'list' | 'grid', activeId, isDragging, isTransitioning }`. Los datos, el orden lógico y el proyecto activo son compartidos por las tres vistas.
3. Dibujar Wheel, List y Grid con los mismos elementos o una sola representación semántica; si hay una capa visual duplicada, mantenerla fuera del árbol accesible y sin elementos interactivos duplicados.
4. Usar un grupo de botones con nombre y estado accesible para cambiar de vista; conservar el proyecto activo y el foco. Permitir volver a cambiar rápidamente de vista durante una transición.
5. Cargar medios progresivamente: prioridad solo para la imagen inicial visible; dimensiones reservadas; imágenes adaptativas, lazy loading para el resto y vídeo pausado o reemplazado por imagen cuando no se esté mostrando.

**Referencias:** [Astro styling](https://docs.astro.build/en/guides/styling/), [imágenes en Astro](https://docs.astro.build/en/guides/images/), [Flip](https://gsap.com/docs/v3/Plugins/Flip/).

**Verificación:** las tres vistas contienen los mismos IDs y orden; no hay saltos de layout ni contenido oculto accesible accidentalmente; ajuste correcto a 320, 375, 768, 1024 y 1440 CSS px. **Evitar:** usar `aria-hidden` sobre elementos que contienen el foco, bloquear el contenido por esperar imágenes o crear tres fuentes de datos separadas.

## Fase 3 — Rueda e interacción

1. Tras la observación, elegir entre scroll nativo con snap y una rueda geométrica controlada por GSAP. Para una geometría que no pueda expresarse fielmente con scroll nativo, usar un ángulo continuo y convertirlo en posiciones de tarjetas con medidas obtenidas del contenedor; calibrar radio, perspectiva, escala, profundidad, límites e inercia con capturas de referencia, no con valores supuestos.
2. Mantener separado el índice lógico de la posición animada; usar módulo seguro para N elementos. Definir y probar N = 0, 1, 2 y conjuntos grandes. Si hay looping visual, no duplicar IDs ni tabulaciones.
3. Actualizar únicamente `transform` y, si corresponde, `opacity` en frames; medir geometría en inicialización y con `ResizeObserver`, no en cada frame. Si se usa `gsap.ticker`, aplicar `deltaTime` para mantener velocidad independiente de los FPS y retirar el callback cuando no haga falta.
4. Dar soporte a arrastre, tacto, rueda y trackpad sin capturar el scroll global. Ajustar `touch-action`, umbral de arrastre, clic frente a gesto, gestos cancelados y componentes interactivos. Si se usa Observer, limitarlo al escenario y liberarlo con `kill()`.
5. Proporcionar controles anterior/siguiente visibles y operables por teclado y pulsación; mostrar el proyecto seleccionado y anunciar los cambios deliberados sin generar anuncios continuos. No interceptar teclas de enlaces y controles anidados. No imponer autoplay; si la referencia lo usa, incluir pausa y respetar movimiento reducido.

**Referencias:** [GSAP ticker](https://gsap.com/docs/v3/GSAP/gsap.ticker/), [Observer](https://gsap.com/docs/v3/Plugins/Observer/), [matchMedia](https://gsap.com/docs/v3/GSAP/gsap.matchMedia%28%29/), [APG Carousel](https://www.w3.org/WAI/ARIA/apg/patterns/carousel/).

**Verificación:** ratón, touch, trackpad, teclado, 60/120 Hz, cambio de tamaño, dirección, extremos y gestos cancelados; la página sigue desplazándose y ningún enlace se activa por error al arrastrar. **Evitar:** `preventDefault` global, eventos duplicados y animación permanente fuera de pantalla.

## Fase 4 — Transiciones entre vistas

1. Capturar la posición inicial con `Flip.getState`, cambiar la disposición y ejecutar `Flip.from`, si las pruebas muestran que Flip reproduce bien la transición. Mantener foco y proyecto seleccionado; usar propiedades y opciones verificadas en la documentación.
2. Definir comportamiento para interrupciones rápidas. `Flip.getState()` por defecto puede completar Flips en curso; evaluar `{ kill: false }` junto con `Flip.killFlipsOf` y probar continuidad desde la posición visual antes de decidir.
3. Separar los nodos transformados por la rueda de los nodos animados por Flip para evitar que dos sistemas escriban simultáneamente el mismo `transform`. Interrumpir o pausar la rueda antes de medir y reanudarla solo al concluir la transición.
4. Con movimiento reducido, aplicar el cambio de distribución directamente y mantener controles, estado activo y foco. Sin soporte de animación, mostrar siempre el layout final.

**Referencias:** [Flip](https://gsap.com/docs/v3/Plugins/Flip/), [Flip.getState](https://gsap.com/docs/v3/Plugins/Flip/static.getState%28%29/), [Flip.from](https://gsap.com/docs/v3/Plugins/Flip/static.from%28%29/).

**Verificación:** alternancias repetidas y rápidas entre los tres modos; resize durante transición; selección estable; foco conservado; sin saltos ni duplicados. **Evitar:** aplicar `simple: true` sin confirmar que los ancestros no tengan transformaciones incompatibles; ocultar contenido hasta el final de una animación.

## Fase 5 — Ciclo de vida, accesibilidad y rendimiento

1. Inicializar una única instancia cuando exista Lab en `astro:page-load`; liberar `ticker`, Observer, listeners, observers de resize, timers y animaciones al salir en `astro:before-swap`. Usar `gsap.matchMedia` o `gsap.context` con `revert()`, sin olvidar que listeners y callbacks propios requieren limpieza explícita.
2. Cambiar a una presentación estática, lista o cuadrícula plenamente utilizable para `prefers-reduced-motion`, sin animaciones automáticas. Detener trabajo en pestaña oculta o si el componente sale de pantalla.
3. Probar semántica, foco visible, contrastes, controles y estados con teclado y lector de pantalla; objetivo táctil adecuado; no depender de drag, hover, color o movimiento para descubrir contenido. Comprobar flujo en móviles y no interferir con el menú existente.
4. Medir peso del bundle, LCP, CLS, INP y rendimiento de animación con medios reales, CPU y red limitadas, en un móvil representativo. Comparar antes/después; evitar `will-change` indiscriminado, filtros costosos y lecturas/escrituras de layout alternadas.

**Referencias:** [Astro lifecycle](https://docs.astro.build/en/guides/view-transitions/), [gsap.context](https://gsap.com/docs/v3/GSAP/gsap.context%28%29/), [gsap.matchMedia](https://gsap.com/docs/v3/GSAP/gsap.matchMedia%28%29/), [Web Vitals](https://web.dev/articles/vitals/).

**Verificación:** navegar Lab → otra página → Lab repetidamente sin listeners ni tickers acumulados; probar JS desactivado, fallo de medios, movimiento reducido y tema claro/oscuro. **Evitar:** ejecutar animaciones después de desmontar, persistir nodos de Lab accidentalmente o dar por válida una auditoría de accesibilidad solo automática.

## Fase 6 — Pruebas y aceptación

- Añadir pruebas de navegador enfocadas en el comportamiento: modos, proyecto activo, flechas, navegación por teclado, arrastre frente a clic, cancelación de gestos, resize, movimiento reducido, rutas y limpieza del ciclo de vida. Cubrir Chromium, Firefox y WebKit cuando estén disponibles; validar además en iOS/Android reales si es posible.
- Comprobar estados de 0, 1, 2 y muchos proyectos; recursos ausentes; conexiones lentas; volver atrás y adelante; carga directa y navegación desde el menú; cambio rápido de modo; JS desactivado.
- Comparar capturas y grabaciones con la referencia en los viewports de fase 0 y revisar proporciones, ritmo y geometría con contenido propio. La fidelidad se aprueba por comparación, no por intuición.
- Ejecutar `npm run verify`, pruebas funcionales, revisión manual de teclado y lector de pantalla y mediciones de rendimiento. Documentar navegadores, dispositivos, resultados y limitaciones.

## Decisiones pendientes

1. Proyectos reales, categorías, textos, enlaces y medios autorizados.
2. Observación visual de los tres modos y de su comportamiento móvil; hasta entonces no hay parámetros exactos fiables.
3. Si cada experimento tendrá ruta propia y dónde se alojarán sus recursos.
4. Política de navegadores, objetivos medibles de rendimiento y grado de similitud aceptado.

## Licencia

[GSAP se distribuye desde npm y sus plugins están disponibles públicamente](https://gsap.com/docs/v3/Installation/). La [licencia estándar](https://gsap.com/community/standard-license/) permite usos en sitios e interfaces, sujeta a sus condiciones y restricciones; revisarla para el uso concreto. Es independiente de los derechos sobre código, identidad y recursos de la página de referencia.
