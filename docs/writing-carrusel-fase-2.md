# Carrusel de Writing: prototipo estático de fase 2

## Alcance y uso

La vista optativa de desarrollo muestra `folder_00` y dos copias estáticas, `folder_01` y `folder_02`, dentro del mismo canvas. Las copias no tienen enlaces ni se presentan como contenido real. La vista normal y la compilación de producción conservan una sola carpeta; el parámetro no activa el prototipo en producción.

Para probarlo, iniciar Astro en segundo plano desde la raíz del proyecto:

```sh
npm run astro -- dev --background
```

Abrir `/writing/?folder-preview=1` en la dirección indicada por Astro. Consultar el servidor con `npm run astro -- dev status` y detenerlo con `npm run astro -- dev stop`.

## Arquitectura y propiedad

- La escena carga y parsea el GLB una sola vez. La instancia central es propietaria de las geometrías, texturas y datos de animación usados por el prototipo.
- Cada copia tiene un grafo de nodos, mixer, acción y materiales propios. Las geometrías y texturas son compartidas y no se liberan al eliminar una copia. Las copias se eliminan antes de liberar la instancia central.
- Los mapas de páginas se comparten; al cambiar el tema se actualizan también los colores de papel de los materiales de las copias.
- Las copias no reciben controladores de interacción en esta fase. Sus acciones de animación son independientes y pueden comprobarse mediante la prueba de diagnóstico.
- Las posiciones, ángulos y profundidad iniciales se encuentran en `src/scripts/writing-folder-preview.ts`. Las copias conservan el color de la portada original y el lomo mantiene su color base al girar.

## Composición y sombras

Las primeras capturas están en [reposo](./writing-carrusel-fase-2/desktop.png), [vista previa abierta](./writing-carrusel-fase-2/desktop-open.png), [tema oscuro](./writing-carrusel-fase-2/desktop-dark.png) y [viewport móvil](./writing-carrusel-fase-2/mobile.png). Son capturas de Chromium de desarrollo, no imágenes finales. La vista móvil registrada es solo un viewport estrecho; las copias laterales quedan fuera de pantalla y la adaptación móvil se resolverá al implementar la navegación.

La composición inicial utiliza desplazamientos horizontales de ±0,29 m, profundidad de -0,04 m y rotaciones verticales de 70° y 55°. Son valores de calibración en el espacio del modelo, no medidas de la referencia. Las carpetas laterales aparecen más oscuras por su orientación respecto de la luz y requieren ajuste visual posterior.

En el prototipo se amplió el frustum horizontal de la sombra de 0,5 m a 1,1 m, manteniendo el mapa de 2048 píxeles. Esto reduce la resolución espacial horizontal aproximada de 0,24 a 0,54 mm por texel. La hoja central sigue recibiendo sombra en la captura, pero la precisión de contacto y el coste en GPU real no están validados para una galería. La iluminación y el frustum originales permanecen en la vista normal. Antes de aumentar la cantidad de carpetas o cambiar la resolución hay que medir y evaluar las sombras en hardware representativo.

## Verificación y reproducción

La prueba de diagnóstico usa un servidor Astro ya iniciado. Definir la dirección comunicada por `astro dev`:

```sh
WRITING_PREVIEW_BASE_URL=http://localhost:4322 npx playwright test --config diagnostics/writing-preview.config.ts
```

Sustituir el puerto por el del servidor activo; sin variable, la configuración utiliza `http://localhost:4321`. La prueba comprueba un canvas y una solicitud del GLB en la vista, geometría compartida, materiales y pesos del lomo independientes, presencia de ambas caras impresas, independencia de la animación y que liberar una copia no libere la geometría compartida. Las capturas nuevas se generan en `test-results/writing-preview/`.

Se ejecutaron la prueba de diagnóstico en Chromium y cuatro pruebas de producción para recuperación ante fallo de texturas, aislamiento del parámetro de desarrollo, apertura del artículo y cambio de tema. También pasaron la compilación, ESLint y Astro Check. La prueba de aislamiento compara una región lateral de la compilación de producción con y sin el parámetro.

La prueba conocida de posición en WebKit y las mediciones de rendimiento con GPU física siguen pendientes según la [fase 0](./writing-carrusel-fase-0.md). Esta fase no implementa desplazamiento, selección de copias ni artículos adicionales.
