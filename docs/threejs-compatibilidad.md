# Three.js: compatibilidad y pruebas

## Contexto

Studio usa Three.js con React Three Fiber, Drei, Rapier y MeshLine. La escena se monta en `src/pages/studio.astro` mediante una isla React; su implementación está en `src/components/StudioLanyard.jsx`. Las pautas siguientes sirven para mantenerla y evaluar futuras escenas, sin exigir que todas usen las mismas bibliotecas.

## Dependencias y despliegue

- El `package-lock.json` registra las versiones resueltas y sus integridades. Conservarlo junto con `package.json` y usar `npm ci` para obtener una instalación reproducible. En el lockfile actual MeshLine está resuelto a `3.3.1`.
- El rango `^3.3.1` en `package.json` permite actualizaciones compatibles cuando se modifica o regenera el lockfile. Revisar el cambio de versiones y compatibilidad entre React, Fiber, Drei, Rapier y Three.js antes de actualizar; no interpretar el rango como una versión fijada permanentemente.
- El flujo `.github/workflows/ci.yml` ya ejecuta `npm ci` y `npm run verify` (formato, lint, Astro check y build). **Actualmente no ejecuta las pruebas de Playwright.** Comprobar también el comando de instalación del entorno de despliegue concreto; el CI de GitHub no garantiza por sí solo su configuración.

## Integración actual de Studio

Studio usa `public/studio/MyVercelLanyard.glb` y conserva la jerarquía y los materiales del archivo. La posición del nodo `Strap_Anchor`, transformada a las coordenadas del cuerpo físico, determina la unión con la cinta. El modelo usa `EXT_texture_webp`; comprobar compatibilidad y carga de texturas en los navegadores objetivo.

El giro por clic actúa sobre el nodo `SM_Core.001` del GLB, cuyo nombre se normaliza al cargarlo con Three.js. Su jerarquía incluye la tarjeta y el gancho inferior; el aro superior y el anclaje permanecen fuera de esa rotación. El giro visual usa una oscilación amortiguada independiente del cuerpo Rapier, con posición inmediata si se solicita movimiento reducido. Al sustituir el GLB, verificar el nombre, pivote y orientación local del core, además de conservar las pruebas de clic, arrastre y teclado.

La interacción toma como referencia la física del fork: cuerpos intermedios, tres uniones de cuerda y una unión esférica. La escena usa dos capas MeshLine alineadas para mejorar el extremo de la cinta. El material de `SM_Card` se adapta a los parámetros físicos de la versión anterior conservando la textura del nuevo GLB; las demás piezas conservan sus materiales. `tag.glb` e `id-transformed.glb` permanecen como recursos alternativos, pero no son el modelo cargado por Studio.

El fork declara MeshLine `3.2.0`; el proyecto resuelve `3.3.1`. `stabilizeRibbonEndpoints` adapta el shader para detectar extremos antes de la proyección. La prueba de Studio verifica que el shader modificado llegue a WebGL, pero no demuestra por sí sola que no haya titileo. Como el reemplazo depende del código de MeshLine, revisar la prueba al actualizar la biblioteca.

Las capas comparten los puntos físicos de la cinta y usan una separación de `0.8` unidades en profundidad. La capa posterior compensa la proyección y el ancho para mantener el contorno de la frontal. Este cálculo presupone una cámara en perspectiva alineada con Z y 33 puntos; cualquier cambio de cámara o geometría requiere revisarlo. Comprobar en reposo, arrastre y giro, incluidos dispositivos reales: las dos capas no constituyen un volumen físico de tela.

## Al actualizar o añadir una escena

1. Revisar los requisitos de compatibilidad de las bibliotecas y actualizar el lockfile de forma deliberada. Mantener las modificaciones a shaders de terceros localizadas y documentadas.
2. Ejecutar `npm ci`, `npm run verify` y, tras generar `dist`, `npx playwright test tests/studio.spec.ts --project=chromium --workers=1`. Si la prueba WebGL se omite, no contarla como aprobada; verificar el soporte gráfico del entorno.
3. **Pendiente:** incorporar Playwright al CI con un Chromium capaz de ejecutar WebGL 2 y hacer visible una prueba omitida por falta de WebGL. No está configurado actualmente.
4. Revisar en navegador real reposo, arrastre, giro y liberación, en escritorio y móvil, junto con movimiento reducido, ausencia o pérdida de WebGL y navegación de entrada y salida. Confirmar que no queden canvases o simulaciones activas al desmontar la escena.
5. Medir peso transferido, memoria y rendimiento en dispositivos reales antes de optimizar. Limitar trabajo en segundo plano y densidad de píxeles según las necesidades de cada escena; comprobar que cualquier pausa o renderizado bajo demanda no interrumpa la física.
6. Documentar la procedencia y condiciones de uso del código y los recursos 3D. Los derechos del modelo y la textura de Studio siguen pendientes de confirmación; consultar [la investigación de fase 0](investigacion-studio-lanyard-fase-0.md).
