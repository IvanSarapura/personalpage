# Carrusel de Writing: apertura y navegación de fase 4

## Alcance

El prototipo de desarrollo (`/writing/?folder-preview=1`) asigna el hover y la vista previa a la carpeta centrada una vez que termina el desplazamiento. Las carpetas de ejemplo pueden mostrar su animación, pero no abren artículos; `folder_00` sigue siendo la única instancia asociada al artículo existente. La compilación de producción mantiene la vista de una sola carpeta.

Cada instancia conserva sus nodos, mixer y estado de interacción. Un único ciclo de renderizado actualiza los controladores y la escena compartida. Durante el movimiento entre posiciones, ninguna instancia recibe hover o selección.

## Selección y lectura

- El contenedor declara la identidad `folder_00`. El controlador de lectura emite un evento cancelable `writing:select` con esa identidad y la URL del artículo antes de iniciar la transición; comprueba que ambos sigan siendo los mismos antes de navegar.
- El carrusel rechaza la selección si la carpeta real no está centrada, si la galería se está desplazando o si hay una lectura activa. Los ejemplos no tienen URL editorial.
- La selección aceptada bloquea los controles y el desplazamiento hasta terminar la lectura y la animación de retorno. El diálogo conserva su propio scroll y el fondo permanece inerte.
- Al volver se mantiene el índice de la instancia real, se restablece la pose y se restaura el foco. El desbloqueo se produce al completar el retorno; con movimiento reducido se realiza al restaurar la pose.
- Si la selección se cancela antes de navegar, o si Astro aborta la preparación de la navegación desde Writing, se inicia la restauración en lugar de dejar el carrusel bloqueado.
- En una restauración de página con `pageshow.persisted`, el carrusel mantiene su estado en memoria mientras se restablece el controlador del artículo. La prueba disponible simula este evento; no sustituye una prueba real de BFCache en todos los navegadores.

La relación entre otras identidades de carpeta, rutas y datos editoriales todavía no existe: debe incorporarse con contenido real en la fase 5. No se generan artículos ni rutas ficticias.

## Verificación

El diagnóstico de desarrollo se ejecuta con el servidor Astro en segundo plano y la URL correspondiente:

```sh
WRITING_PREVIEW_BASE_URL=http://localhost:4322 npx playwright test --config diagnostics/writing-preview.config.ts
```

La prueba de interacción recorre las carpetas, comprueba la animación de una copia activa y el rechazo de apertura de ejemplos, abre el artículo real, comprueba el bloqueo durante la lectura y verifica el retorno, el foco y el desbloqueo. Otra prueba cubre la cancelación rápida de la selección; la prueba táctil comprueba movimiento reducido y una restauración `pageshow` simulada.

Las pruebas de producción mantienen la cobertura de apertura, cierre, foco y retorno de la hoja. Una ejecución completa de Chromium bajo carga simultánea produjo un fallo en la muestra visual del retorno; la misma prueba pasó al repetirse de forma aislada. La incidencia de WebKit, el rendimiento con GPU física y la validación táctil en un dispositivo real siguen pendientes como se documenta en la fase 0.
