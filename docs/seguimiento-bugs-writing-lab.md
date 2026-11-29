# Seguimiento de incidencias: Writing y Lab

Fecha de registro: 29 de noviembre de 2026. Estado: pendiente de confirmación en el entorno donde se observaron.

## Writing: aparece el estado vacío en vez del folder

### Síntoma informado

En `/writing` se mostró «Todavía no hay artículos disponibles» en lugar del folder, que debe seguir siendo la entrada visual para acceder al artículo.

### Hallazgos

- El mensaje correspondía a la rama de la portada que se renderizaba cuando la consulta a la colección de contenido no devolvía entradas visibles.
- En la investigación local, la entrada de ejemplo existía y la compilación generada incluía el folder. No se consiguió reproducir el estado vacío en esa compilación; tampoco había un servidor de desarrollo activo en esa sesión.
- **No se identificó por qué la colección se encontraba vacía en el entorno donde el usuario lo observó.** Una compilación o servidor desactualizados son posibilidades, no causas confirmadas.

### Medida aplicada y pendiente

Se ajustó la portada para conservar el folder incluso cuando no haya entradas disponibles; en ese caso debe mostrar un estado de «Próximamente» y no crear enlaces rotos. Cuando hay una entrada válida debe mostrar su contenido y permitir navegar al artículo. Esta medida protege la presentación, pero no demuestra ni corrige por sí sola la causa original de una colección inesperadamente vacía.

Queda pendiente comprobar en el entorno afectado la versión servida, si se trata de desarrollo o despliegue, los logs de sincronización de contenido de Astro y la presencia de la entrada en la compilación. Verificar también carga directa, recarga y navegación hacia `/writing` desde otra sección, sin registrar datos sensibles.

## Lab: prueba de arrastre intermitente

### Síntoma observado

En la suite de `tests/lab.spec.ts`, la prueba «dragging from a project link does not activate it; a click does» falló de forma intermitente: después de arrastrar, pasar a LIST y hacer clic en el enlace de prueba `/about/`, la URL permaneció en `/lab/`. En una ejecución falló en Chromium, Firefox y WebKit.

### Evidencia y diagnóstico provisional

- La prueba también falló en una compilación aislada de `HEAD` sin los cambios de Writing: cinco de cinco repeticiones en esa comparación. En el árbol de trabajo hubo tanto fallos como ejecuciones exitosas. Esto indica que la intermitencia ya existía antes de la implementación de Writing; no se ha demostrado una relación causal con ella.
- En una traza de `HEAD`, el `pointerdown` se produjo sobre el enlace, pero el `pointerup` y el `click` llegaron al contenedor en las mismas coordenadas. Esto es coherente con que el enlace se haya desplazado durante la interacción.
- Esperar a que desaparezca la clase `.is-transitioning` no resolvió el problema: cinco de cinco repeticiones siguieron fallando en la copia aislada de `HEAD`.
- La hipótesis a verificar es una carrera entre la transición hacia LIST, el repintado de la ruleta y el clic de la prueba. **Todavía no está determinado si afecta a usuarios reales, únicamente a las condiciones de la prueba o a ambos.**

### Próximos pasos

1. Reproducir el caso con trazas y vídeo en distintos tamaños, tiempos y navegadores; distinguir entrada real del usuario de las condiciones automatizadas.
2. Determinar si la vista LIST y su enlace están efectivamente estables antes del clic. Si solo falla la prueba, sincronizarla con un estado observable de finalización, evitando esperas fijas.
3. Si se confirma un defecto de interacción real, corregir la causa en Lab con pruebas de regresión para arrastre, clic y navegación; preservar las animaciones existentes.
4. Ejecutar de nuevo las suites de Writing y Lab en los navegadores configurados y registrar los resultados.

No se modificó Lab como parte del trabajo de Writing. El resultado de la ejecución que detectó la incidencia fue **85 aprobadas, 8 omitidas y 3 fallidas**; las tres fallas correspondieron a esta misma prueba en distintos navegadores.
