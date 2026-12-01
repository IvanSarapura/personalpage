# Three.js: compatibilidad y pruebas

## Contexto

Studio usa Three.js con React Three Fiber, Drei, Rapier y MeshLine. La escena se monta en `src/pages/studio.astro` mediante una isla React; su implementación está en `src/components/StudioLanyard.jsx`. Las pautas siguientes sirven para mantenerla y evaluar futuras escenas, sin exigir que todas usen las mismas bibliotecas.

## Dependencias y despliegue

- El `package-lock.json` registra las versiones resueltas y sus integridades. Conservarlo junto con `package.json` y usar `npm ci` para obtener una instalación reproducible. En el lockfile actual MeshLine está resuelto a `3.3.1`.
- El rango `^3.3.1` en `package.json` permite actualizaciones compatibles cuando se modifica o regenera el lockfile. Revisar el cambio de versiones y compatibilidad entre React, Fiber, Drei, Rapier y Three.js antes de actualizar; no interpretar el rango como una versión fijada permanentemente.
- El flujo `.github/workflows/ci.yml` ya ejecuta `npm ci` y `npm run verify` (formato, lint, Astro check y build). **Actualmente no ejecuta las pruebas de Playwright.** Comprobar también el comando de instalación del entorno de despliegue concreto; el CI de GitHub no garantiza por sí solo su configuración.

## Shader de la cinta de Studio

El fork de referencia declara MeshLine `3.2.0`; el proyecto usa `3.3.1`. La versión actual contiene comparaciones de coordenadas proyectadas para orientar los extremos de la cinta. Las diferencias de precisión durante la proyección son una causa posible del titileo observado, no una causa demostrada para todos los dispositivos.

`stabilizeRibbonEndpoints`, en `StudioLanyard.jsx`, modifica el shader de MeshLine antes de compilarlo para reconocer los extremos mediante las coordenadas originales de la geometría. El ajuste depende de fragmentos concretos del shader de la biblioteca: si una actualización cambia ese código, el reemplazo podría dejar de aplicarse. No copiar este ajuste a otras escenas sin comprobar que tienen el mismo problema y geometría.

La prueba `the ribbon shader detects its endpoints before projection` en `tests/studio.spec.ts` comprueba que el shader modificado llega a WebGL. Se verificó en Chromium, pero se **omite si WebGL 2 no está disponible**. La prueba detecta que se aplica el ajuste; por sí sola no demuestra que desaparezca todo titileo ni sustituye la revisión visual.

## Al actualizar o añadir una escena

1. Revisar los requisitos de compatibilidad de las bibliotecas y actualizar el lockfile de forma deliberada. Mantener las modificaciones a shaders de terceros localizadas y documentadas.
2. Ejecutar `npm ci`, `npm run verify` y, tras generar `dist`, `npx playwright test tests/studio.spec.ts --project=chromium --workers=1`. Si la prueba WebGL se omite, no contarla como aprobada; verificar el soporte gráfico del entorno.
3. **Pendiente:** incorporar Playwright al CI con un Chromium capaz de ejecutar WebGL 2 y hacer visible como fallo o comprobación pendiente una omisión de la prueba del shader. No está configurado actualmente.
4. Revisar en navegador real reposo, arrastre, giro y liberación, en escritorio y móvil, junto con movimiento reducido, ausencia o pérdida de WebGL y navegación de entrada y salida. Confirmar que no queden canvases o simulaciones activas al desmontar la escena.
5. Medir peso transferido, memoria y rendimiento en dispositivos reales antes de optimizar. Limitar trabajo en segundo plano y densidad de píxeles según las necesidades de cada escena; comprobar que cualquier pausa o renderizado bajo demanda no interrumpa la física.
6. Documentar la procedencia y condiciones de uso del código y los recursos 3D. Los derechos del modelo y la textura de Studio siguen pendientes de confirmación; consultar [la investigación de fase 0](investigacion-studio-lanyard-fase-0.md).
