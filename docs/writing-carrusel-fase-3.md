# Carrusel de Writing: desplazamiento y selección de fase 3

## Alcance

El carrusel de `/writing/` permite recorrer las entradas de Writing con rueda, botones accesibles, flechas del teclado y gesto horizontal táctil. Cada carpeta abre su artículo. Las entradas `article-2` a `article-5` son artículos vacíos de ejemplo y reutilizan provisionalmente las imágenes existentes.

Los controles están ocultos en la vista habitual y aparecen al recibir foco de teclado. La posición actual se anuncia a lectores de pantalla sin mostrarse en la página. Están disponibles cuando se carga la escena y se eliminan al desmontarla.

## Comportamiento

- La posición de galería es continua y finita entre 0 y 4. Cada carpeta calcula posición, profundidad y giro desde su distancia al centro, sin alterar las transformaciones internas del GLB. La carpeta centrada permanece en su plano original y las laterales retroceden gradualmente hasta 0,30 unidades de la escena, con perspectiva y sin modificar su color.
- Las carpetas más allá de las inmediatas se acercan progresivamente para compensar el menor ancho aparente de las laterales. La compresión tiene un límite y las carpetas más lejanas giran gradualmente algo más sobre su eje vertical para reducir el solapamiento. La distribución se calcula de forma continua durante el desplazamiento y se calibra por lado para equilibrar la perspectiva.
- En pantallas de hasta 600 píxeles, el tamaño central y la separación horizontal se ajustan para conservar espacio entre carpetas y mostrar parte de las vecinas. En escritorio se mantiene la distribución habitual.
- Las carpetas laterales se orientan en la misma dirección; se ajusta el giro izquierdo según la perspectiva de la cámara para aproximar su apariencia a la del lado derecho. El giro pasa continuamente por cero al cruzar el centro. La iluminación puede producir diferencias visibles entre ambos lados.
- Al pasar el mouse sobre una carpeta lateral en reposo, esta se eleva suavemente y gira ligeramente sobre su eje vertical; vuelve a su posición al retirar el puntero o desplazar el carrusel. El efecto respeta la preferencia de movimiento reducido.
- Al pulsar una carpeta lateral visible, el carrusel se desplaza suavemente hasta ella; el clic no abre el artículo. El movimiento por clic utiliza una amortiguación más lenta y respeta movimiento reducido. La selección usa la geometría 3D más cercana y respeta el bloqueo durante la lectura y la supresión del clic tras un gesto táctil. Los controles anterior y siguiente siguen disponibles para teclado y lectores de pantalla.
- La rueda vertical hacia abajo o el desplazamiento horizontal positivo avanzan; el sentido contrario retrocede. Los eventos se normalizan según `deltaMode` y, tras una breve pausa, el objetivo se ajusta a la carpeta más cercana. En los límites no se cancela la rueda si ya no hay desplazamiento posible.
- El suavizado depende del tiempo transcurrido y utiliza el ciclo de renderizado existente; no se inicia un segundo bucle de animación. Con movimiento reducido se aplica la posición objetivo sin interpolación prolongada.
- Los botones anterior y siguiente y las flechas izquierda/derecha cuando el grupo de controles tiene foco usan el mismo estado. El estado comunica la carpeta activa mediante una región accesible.
- En móvil, una fila de puntos bajo la carpeta indica la posición más cercana al centro. Su cantidad se deriva de los artículos y el estado accesible sigue anunciándose en la región existente.
- El gesto horizontal mueve el carrusel; los gestos verticales y el zoom táctil permanecen disponibles. Se evita que una pasada horizontal active el artículo por accidente.
- Se preservan el zoom con Ctrl o Meta, los campos de entrada y los desplazamientos de regiones interiores que puedan consumirlos. Con el artículo abierto o en transición de apertura, el carrusel no captura la rueda. La carpeta original se deshabilita mientras está fuera del centro o desplazándose.

Los parámetros —separación, sensibilidad, amortiguación y demora de ajuste— se concentran en `src/scripts/writing-carousel-preview.ts` y deberán afinarse con dispositivos físicos. Los artículos vacíos pueden editarse en `src/content/writing/`.

## Ajuste de profundidad

El retroceso lateral máximo pasó de 0,04 a 0,12 unidades y posteriormente a 0,30 para hacer más perceptible el efecto; la carpeta centrada permanece en `z = 0`. La profundidad se calcula desde la posición continua del carrusel, también durante los cambios de dirección. El valor es provisional hasta revisar el resultado en una GPU física y dispositivos táctiles reales.

Con el valor 0,12, en Chromium con renderizado por software se revisaron capturas de 1280 × 800 y 390 × 844: la carpeta central conserva su encuadre y, en la vista móvil inicial, las laterales quedan fuera de pantalla. Con 0,30 se revisó la composición de escritorio en el mismo navegador y el diagnóstico de desarrollo volvió a pasar sus cuatro pruebas, incluidas navegación, lectura y movimiento reducido. Quedan pendientes la comparación controlada y la revisión en otros tamaños y navegadores.

## Verificación

Las pruebas del prototipo se ejecutan con un servidor Astro en segundo plano y la dirección correspondiente, por ejemplo:

```sh
WRITING_PREVIEW_BASE_URL=http://localhost:4322 npx playwright test --config diagnostics/writing-preview.config.ts
```

Las pruebas cubren la composición y propiedad de recursos de fase 2, el cambio visual y de estado mediante rueda, la inversión de dirección, los extremos, botones, flechas del teclado, bloqueo de ejemplos, acceso a lectura, rueda durante el diálogo y gesto táctil emulado con movimiento reducido. La comprobación táctil utiliza emulación Chromium, no un dispositivo físico. La sensibilidad de trackpads físicos y las mediciones de rendimiento con GPU real siguen pendientes.

La compilación de producción y las pruebas relevantes de la carpeta original se verifican por separado. Las limitaciones de sombras y la incidencia previa de WebKit documentadas en las fases 0 y 2 siguen abiertas.
