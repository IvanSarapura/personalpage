# Carrusel de Writing: línea de base de la fase 0

Fecha: 14 de diciembre de 2026.  
Estado: línea de base funcional y visual registrada; mediciones de GPU física, memoria y coste aislado de sombras pendientes. No se ha modificado la implementación del producto.

Actualización posterior: la incidencia de la prueba de posición en WebKit fue investigada y corregida en la [fase 5](./writing-carrusel-fase-5.md). Los resultados históricos de esta línea de base se conservan a continuación.

## Alcance y estado de partida

- Revisión de Git: `cdfc4f8`. Al comenzar, el plan del carrusel y la captura de referencia estaban sin seguimiento; no había cambios rastreados en el código del producto.
- Se evaluó una sola carpeta, el contenido de ejemplo existente y la compilación estática local de `/writing/`.
- Entorno: Linux x86_64 en WSL2, AMD Ryzen 7 5825U, Node.js `v22.23.4`. Chromium de Playwright `159.0.8154.6`, modo headless, DPR 1 y viewport principal `1280 × 800`.
- El renderer WebGL comunicado fue ANGLE con Vulkan/SwiftShader, es decir, renderizado por software en esta ejecución. El `userAgent` comunicado por el navegador figura en [environment.json](./writing-carrusel-fase-0/environment.json); no debe confundirse con el sistema anfitrión.
- Modelo: `public/models/EditorialFolder_6docs.glb`, aproximadamente 936 KiB. Sus imágenes editoriales de las dos primeras páginas se cargan externamente. La captura principal usa tema claro; también se registró el oscuro.

## Referencia visual

Las siguientes capturas son artefactos de diagnóstico, no imágenes de comparación exacta entre GPUs o navegadores:

| Estado               | Captura                                                                    | Condiciones                                                                                                         |
| -------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Reposo               | [desktop-rest.png](./writing-carrusel-fase-0/desktop-rest.png)             | 1280 × 800, tema claro.                                                                                             |
| Hover                | [desktop-hover.png](./writing-carrusel-fase-0/desktop-hover.png)           | Puntero sobre la carpeta, después del asentamiento.                                                                 |
| Vista previa         | [desktop-preview.png](./writing-carrusel-fase-0/desktop-preview.png)       | Puntero sobre la zona lateral de la hoja.                                                                           |
| Salida hacia lectura | [desktop-transition.png](./writing-carrusel-fase-0/desktop-transition.png) | Captura solicitada aproximadamente 150 ms después de activar la hoja; la pose exacta depende del tiempo de captura. |
| Tema oscuro          | [desktop-dark.png](./writing-carrusel-fase-0/desktop-dark.png)             | 1280 × 800.                                                                                                         |
| Pantalla baja        | [desktop-short.png](./writing-carrusel-fase-0/desktop-short.png)           | 1280 × 600, tema claro.                                                                                             |
| Viewport móvil       | [mobile-viewport.png](./writing-carrusel-fase-0/mobile-viewport.png)       | 390 × 844, tema claro; viewport estrecho en Chromium de escritorio, no un dispositivo táctil real.                  |

En la vista previa se observan la cubierta abierta y las hojas desplazadas. En las capturas de 1280 × 600 y 390 × 844, el modelo visible no queda recortado. La prueba visual aislada en Chromium registró para `.writing__stack` el rectángulo `x=448`, `y=176`, `384 × 512` en el viewport principal. El rectángulo corresponde al área HTML, no a la caja exacta de píxeles de la malla.

## Verificaciones ejecutadas

| Comando                                                                                                    | Resultado                                                                                                                                        |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run verify`                                                                                           | Falló en `format:check`: Prettier señaló `docs/CODEX_WRITING_FOLDER_INTEGRATION.md`. La cadena se detuvo antes de ejecutar los pasos siguientes. |
| `npm run build`                                                                                            | Aprobado. Vite informó de un chunk superior a 500 kB tras minificar.                                                                             |
| `npm run lint`                                                                                             | Aprobado.                                                                                                                                        |
| `npm run check`                                                                                            | Aprobado: 0 errores, 0 advertencias y 0 hints.                                                                                                   |
| `npx playwright test tests/folder-model.spec.ts tests/folder-position.spec.ts --workers=2 --reporter=line` | 46 aprobadas, 28 omitidas y 1 fallo, sobre 75 casos configurados.                                                                                |
| `npx playwright test --config diagnostics/writing-baseline.config.ts`                                      | Aprobado en Chromium; generó capturas y datos del entorno.                                                                                       |

El fallo de Playwright corresponde a `tests/folder-position.spec.ts` en WebKit: el detector de píxeles de color devolvió `-1` y no pudo localizar la portada en la captura. La prueba depende de un rango de color concreto; el resultado por sí solo no demuestra si la causa es el test, el renderizado en este entorno o ambos. Debe investigarse antes de utilizar esa prueba como evidencia de posición en WebKit. Las 28 omisiones incluyen casos limitados expresamente a Chromium, pruebas que requieren WebGL o capacidades ausentes y restricciones de emulación móvil de Firefox; no deben interpretarse como aprobaciones.

El problema de formato del documento existente y el resultado de WebKit ya estaban presentes antes de cualquier implementación del carrusel. No se corrigieron en esta fase de observación.

## Medición inicial de actividad WebGL

La medición se realizó en una ejecución aislada, con una carpeta, sombras activas, Chromium headless, SwiftShader, viewport `1280 × 800` y DPR 1. El diagnóstico intercepta las llamadas WebGL de dibujo y observa los callbacks de `requestAnimationFrame` que emiten dibujos; la instrumentación introduce algo de sobrecarga.

- Tras esperar el asentamiento, se registraron **0 llamadas de dibujo durante un intervalo de 1 segundo** en reposo.
- Durante la activación del hover se observaron **10 callbacks con 38 llamadas de dibujo cada uno**, incluyendo la actividad de la escena con sombras. De ellos, el contador del intervalo de 1200 ms iniciado después de los movimientos del puntero registró 266 llamadas; algunos callbacks ya habían ocurrido al desplazar el puntero.
- El tiempo de ejecución JavaScript observado para esos callbacks estuvo entre **1,5 y 3,5 ms** en esta muestra. No es tiempo total de frame ni tiempo de GPU, y no equivale a FPS.
- La configuración actual activa shadow maps PCF, una luz direccional y un mapa de `2048 × 2048`. No se aisló el coste temporal de sombras ni se midió memoria de GPU; no hay una comparación con sombras desactivadas.

Los valores completos de esta ejecución están en [environment.json](./writing-carrusel-fase-0/environment.json). No constituyen un presupuesto de rendimiento ni predicen el comportamiento en hardware real. Antes de decidir cambios de calidad o límite de instancias, repetir mediciones comparables con GPU física, obtener tiempo de frame y coste de sombras con herramientas apropiadas, y medir memoria si el entorno lo permite.

## Ciclo de vida observado en código

- El montaje se inicia desde `astro:page-load`; `syncFolder()` reutiliza la instancia actual cuando el contenedor persiste y solicita su actualización.
- El fondo de Writing utiliza `transition:persist`. El controlador del artículo coordina la transición, el retorno y la restauración del foco mediante eventos y hooks de navegación de Astro.
- Se utiliza un contador de generación para descartar resultados de cargas que ya no corresponden al contenedor actual. Existe una ruta específica de limpieza si la carga termina después de que el contenedor deje de estar conectado.
- El desmontaje cancela listeners mediante `AbortController`, desconecta observadores, cancela frames, detiene y desvincula el mixer y libera geometrías, materiales, texturas, sombras y renderer.
- Al perder el contexto WebGL se muestra el fallback; al recuperarlo se vuelve a invalidar la escena. El código también contempla carga fallida y un fallback HTML.
- El `catch` general libera el renderer, pero no demuestra por sí solo que todos los recursos creados antes de una excepción tardía se liberen. Es un punto para analizar durante la extracción de la fase 1, no una fuga demostrada en esta ejecución.

## Reproducción

Desde la raíz del proyecto, con las dependencias y el navegador de Playwright ya instalados:

```sh
npm run build
npx playwright test --config diagnostics/writing-baseline.config.ts
```

El diagnóstico sirve `dist` mediante el servidor estático definido en su configuración, sin iniciar un servidor de desarrollo. Genera las capturas y `environment.json` en `test-results/writing-baseline/`; esa carpeta es temporal y puede eliminarse en ejecuciones posteriores de Playwright. Los archivos enlazados arriba son una copia fija de esta línea de base en `docs/writing-carrusel-fase-0/`. Para futuras comparaciones, conservar los nuevos resultados en otra ubicación y registrar revisión, hardware y configuración; no sobrescribir esta referencia sin documentarlo.

Para reproducir la batería funcional y la incidencia de WebKit:

```sh
npx playwright test tests/folder-model.spec.ts tests/folder-position.spec.ts --workers=2 --reporter=line
```

## Pendientes antes de establecer presupuestos

1. Investigar el fallo de la prueba de posición en WebKit con capturas y capacidades del navegador; separar un posible problema de prueba de uno de renderizado.
2. Obtener una línea de rendimiento en GPU física y, cuando sea posible, un perfil que separe el coste de sombras y mida memoria. No extrapolar los números de SwiftShader.
3. Validar el gesto y el rendimiento en al menos un dispositivo táctil real; la captura de viewport móvil no sustituye esa comprobación.
4. Al comenzar la fase 1, preservar esta referencia y revisar la propiedad y limpieza de recursos, especialmente ante errores de montaje y cancelaciones.
