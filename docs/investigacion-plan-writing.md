# Investigación y plan: lectura de artículos desde Writing

Fecha de la investigación: 29 de noviembre de 2026. Estado: estructura de lectura y navegación implementadas; contenido editorial definitivo pendiente.

## Estado de implementación

- La tapa de `/writing` activa la vista previa con clic, toque o teclado y, tras la apertura, navega automáticamente al artículo. Sin JavaScript, aparece un enlace independiente para leerlo; en escritorio se conservan las aperturas al pasar sobre el folder y la hoja.
- `src/content.config.ts` define la colección de artículos y `src/pages/writing/[id].astro` genera sus páginas de lectura. La portada muestra primero un artículo publicado, con orden por fecha, y utiliza el ejemplo como alternativa; las entradas `draft` no generan página.
- La página de ejemplo `/writing/the-culture-of-technology-events/` es **pública y accesible por URL**, está señalada como vista previa editorial y usa `noindex`. `noindex` solicita que los buscadores no la indexen; no restringe su acceso. No se ha incorporado un artículo definitivo ni una fecha inventada.
- La navegación reconoce las rutas hijas de Writing y la página de lectura usa los encabezados del Markdown para su índice. No se añadió una transición global de página.
- Las fases siguientes conservan el plan y el diagnóstico de partida como registro histórico. Su texto describe lo que se proyectó, no una lista de cambios todavía por hacer.
- Pendiente: contenido real, fecha, título y datos editoriales definitivos, así como cualquier decisión futura de publicación. La comparación visual precisa con la referencia externa sigue sin estar confirmada.

## Objetivo y alcance

Conservar `/writing` como entrada visual con el folder existente y permitir que, al activar su tapa, se abra un artículo en una URL propia. La página de lectura tomará como guía la estructura editorial de [The personal starter](https://carterogunsola.com/writing/the-personal-starter), adaptada a la identidad y los temas de este proyecto.

La referencia expone en su contenido navegación general, índice enlazado a secciones, número, fecha, título, resumen y cuerpo dividido en apartados. No se inspeccionó visualmente su página renderizada ni se verificaron sus animaciones o comportamiento móvil; no se deben presentar esas características como comprobadas. La dirección visual específica se validará en navegador antes de dar por finalizada la implementación. No copiar el texto de la referencia.

## Diagnóstico inicial del proyecto

- `src/pages/writing.astro` contiene la portada, las tres hojas, sombras y animaciones. La tapa está cubierta por un checkbox transparente que activa la vista previa; no navega a un artículo. La hoja contiene texto demostrativo y está marcada como decorativa.
- En escritorio hay una apertura al pasar sobre el folder y otra al pasar sobre la primera hoja. En móvil, el checkbox se activa mediante toque. Cambiarlo por navegación modifica intencionalmente ese comportamiento táctil y debe quedar reflejado en las pruebas.
- `src/layouts/Layout.astro` incorpora el encabezado, temas y `ClientRouter`; el documento usa `transition:animate="none"`. No asumir que ya existe una transición visual para abrir el artículo.
- `src/components/SiteHeader.astro` persiste entre rutas y determina el enlace actual mediante comparaciones exactas tanto en el render inicial como en sus manejadores de `astro:after-swap`. Una ruta como `/writing/slug/` requiere revisar ambos caminos y ambas navegaciones, escritorio y móvil.
- `src/styles/global.css` define el fondo, los temas y las variables compartidas. Los estilos de la nueva página deben quedar acotados al componente para no afectar `/lab` ni el resto del sitio.
- `tests/writing.spec.ts` prueba colores, hover, sombras, teclado sin JavaScript y toque sin desbordamiento. Las pruebas actuales del checkbox deberán adaptarse al nuevo contrato; conservar las comprobaciones que siguen siendo válidas.
- El proyecto es Astro estático (`astro.config.mjs`) y no posee aún colección de artículos. La tapa dice «The Culture of Technologie Events» y la hoja de muestra usa «Technology»: son datos inconsistentes que deben unificarse con el título definitivo. La fecha y el cuerpo de prueba no deben presentarse como contenido real sin confirmación.

## Viabilidad y decisión recomendada

La solución es factible sin incorporar un framework cliente, base de datos ni dependencias de animación adicionales. Una ruta estática `/writing/[slug]/` permite enlaces compartibles, recarga directa, historial del navegador y HTML de lectura. Astro soporta [rutas dinámicas prerenderizadas](https://docs.astro.build/en/guides/routing/#static-ssg-mode) y [colecciones de contenido](https://docs.astro.build/en/guides/content-collections/).

Se recomienda Markdown en una colección de contenido con esquema validado, una plantilla editorial compartida y metadatos únicos usados por portada y artículo. Un `<a href>` real debe activar la navegación: funciona con teclado, permite abrir en otra pestaña y sigue operando sin JavaScript. Las animaciones de hover existentes se conservan como presentación, sin depender de ellas para leer el artículo.

**Decisión de interacción propuesta:** clic o Enter en la tapa abre el artículo; en móvil, un toque navega directamente. Si se desea conservar un control táctil separado para abrir la vista previa antes de navegar, deberá diseñarse expresamente con nombre y objetivo propios. No superponer controles interactivos ni requerir doble toque sin una indicación comprensible.

## Diseño editorial propuesto

- Mantener el encabezado global y agregar una forma visible de volver a Writing.
- Presentar categoría o número, fecha, título y una introducción breve; luego el cuerpo con títulos, párrafos, enlaces y listas.
- Limitar el ancho de línea, dar espacio entre párrafos y mantener contraste y foco visible en ambos temas.
- Si el artículo tiene suficientes secciones, generar un índice de encabezados reales con enlaces de fragmento. En escritorio, explorar una columna lateral; en móvil, ubicarlo antes del texto o en un control accesible. Verificar visualmente la referencia antes de decidir la posición definitiva.
- Evitar que el encabezado fijo tape los títulos de destino; contemplar `scroll-margin` y movimiento reducido.
- El documento debe tener un único `h1`, `<main>`, `<article>`, encabezados ordenados y enlaces nativos. El idioma de cada artículo debe declararse correctamente cuando difiera del idioma de la interfaz.

## Fuentes y APIs a verificar antes de implementar — fase 0

Consultar la documentación correspondiente a la versión instalada de Astro; adaptar los ejemplos oficiales al repositorio:

- [Rutas y `getStaticPaths`](https://docs.astro.build/en/guides/routing/#dynamic-routes): comprobar generación de rutas en modo estático y manejo de rutas inexistentes.
- [Colecciones de contenido](https://docs.astro.build/en/guides/content-collections/): `defineCollection`, `glob`, esquema, `getCollection` y `render` según la versión instalada.
- [Markdown en Astro](https://docs.astro.build/en/guides/markdown-content/): encabezados y contenido renderizado; confirmar de qué API salen los encabezados y sus identificadores para construir el índice.
- [Transiciones de Astro](https://docs.astro.build/en/guides/view-transitions/): `ClientRouter`, elementos persistentes, navegación e inicio de scripts. No introducir una animación de ruta global sin comprobar el comportamiento actual.
- [Estilos de Astro](https://docs.astro.build/en/guides/styling/): alcance de CSS y tratamiento de contenido Markdown renderizado.
- Patrones locales: `src/layouts/Layout.astro`, `src/pages/writing.astro`, `src/components/SiteHeader.astro`, `tests/writing.spec.ts` y `tests/lab.spec.ts`.

No asumir APIs o parámetros sin contrastarlos con la versión instalada; no crear manualmente identificadores de encabezado con un algoritmo diferente al que usa el renderizador.

**APIs confirmadas para Astro 7.4.13:** `defineCollection` y `getCollection` de `astro:content`; `glob` de `astro/loaders`; `z` de `astro/zod`; `render(entry)` de `astro:content`, que devuelve `Content` y `headings` para entradas Markdown. La configuración vive en `src/content.config.ts`. Para el primer nivel de artículos puede usarse `src/pages/writing/[id].astro`, con `getStaticPaths()` y `params: { id: entry.id }`; si se admiten identificadores con `/`, revisar la ruta de tipo rest. Copiar los patrones de [esquema de colección](https://docs.astro.build/en/guides/content-collections/#defining-a-collection-schema), [generación estática](https://docs.astro.build/en/guides/content-collections/#building-for-static-output) y [`render`](https://docs.astro.build/en/reference/modules/astro-content/#render). Filtrar borradores y ordenar explícitamente cuando corresponda; no usar el patrón antiguo `entry.render()` ni suponer que `entry.slug` está disponible.

## Plan de implementación

### Fase 1 — Datos y rutas

**Trabajo.** Definir una colección local con campos mínimos: título, descripción, fecha real, idioma, número de portada y estado de publicación; establecer un identificador de URL estable. Crear una ruta estática `src/pages/writing/[id].astro` y leer sus entradas desde la colección. Utilizar una sola entrada como fuente para la portada y la página. Si aún no hay artículo definitivo, mantenerlo claramente como borrador y no publicarlo como contenido final; no inventar fecha ni autoría.

**Referencias.** Guías oficiales de rutas, colecciones y Markdown de la fase 0. Respetar la convención de rutas y barra final del proyecto.

**Verificación.** Build genera la ruta publicada; acceso directo y recarga funcionan; slug inexistente no representa otro artículo; metadatos y fecha coinciden entre portada y artículo; borradores no aparecen como publicados.

**Evitar.** Duplicar título o fecha, crear URLs falsas, asumir que el texto decorativo es el artículo real o añadir dependencias sin necesidad.

### Fase 2 — Página de lectura

**Trabajo.** Crear el diseño editorial adaptable con encabezado de artículo, cuerpo Markdown y enlace de retorno. Construir índice desde encabezados reales cuando corresponda, con identificadores únicos y destinos visibles bajo el encabezado persistente. Aplicar los temas claro y oscuro existentes y `lang` correcto.

**Referencias.** Guías de Markdown, estilos y colecciones; `src/layouts/Layout.astro`, `src/styles/global.css` y estructura comprobada de la referencia.

**Verificación.** Revisar en pantallas estrechas y amplias, ambos temas, zoom de texto, títulos largos, enlaces y listas; probar anclas e historial. Comprobar que el contenido y las anclas funcionan con JavaScript desactivado.

**Evitar.** Índices escritos a mano que se desincronicen, columnas con desplazamiento horizontal, animaciones que oculten contenido o estilos globales que alteren otras páginas.

### Fase 3 — Apertura desde el folder y navegación

**Trabajo.** Sustituir o reorganizar el checkbox superpuesto para que la tapa sea un enlace real al artículo, con nombre accesible y foco visible. Conservar las dos aperturas por hover y la geometría, capas y sombras. Definir explícitamente el comportamiento táctil como navegación directa. Actualizar en `SiteHeader.astro` el estado de sección activa para las rutas hijas de Writing tanto en el HTML inicial como tras `astro:after-swap`, incluyendo la navegación móvil y el indicador visual.

**Referencias.** `src/pages/writing.astro`, `src/components/SiteHeader.astro`, `tests/writing.spec.ts` y documentación de transiciones Astro de la fase 0.

**Verificación.** Clic, Enter y toque navegan; se puede abrir el enlace en otra pestaña; hover sobre tapa y hoja sigue funcionando; volver y avanzar conserva una navegación coherente; Writing aparece activo al acceder directamente y mediante navegación cliente. Confirmar también que no aparecen rutas activas incorrectas en otras secciones.

**Evitar.** Checkbox invisible sobre el enlace, controles anidados, clics basados exclusivamente en JavaScript, romper los eventos del encabezado persistente o alterar `/lab`.

### Fase 4 — Movimiento y pulido

**Trabajo.** Validar primero la navegación sin una transición adicional. Solo si mejora la experiencia, diseñar una transición discreta entre portada y artículo compatible con la configuración actual de Astro y con `prefers-reduced-motion`. Comprobar que la lectura nunca depende de que una animación termine.

**Referencias.** Guía de transiciones de Astro; estilos de movimiento existentes en `src/pages/writing.astro`.

**Verificación.** Entrada, salida, Atrás, recarga, movimiento reducido y JavaScript desactivado; observar que no haya destellos, contenido invisible ni saltos de layout.

**Evitar.** Animación compartida global no solicitada, demoras que bloqueen navegación y cambios en la animación del folder por razones puramente técnicas.

### Fase 5 — Verificación final

**Trabajo.** Actualizar pruebas existentes y añadir pruebas de comportamiento que cubran la nueva navegación y el índice. Ejecutar `npm run verify` y las pruebas Playwright relevantes; verificar en Chromium, Firefox y WebKit disponibles, con móvil y escritorio. Revisar visualmente claro y oscuro y comparar con la intención de la referencia sin atribuirle características no verificadas.

**Verificación.** Acceso directo, recarga, historial, enlace sin JavaScript, teclado, foco, anclas, ambos temas, movimiento reducido, 320 px, ausencia de desbordamiento y regresiones en `/lab` y navegación global. Registrar omisiones o fallos reales.

**Evitar.** Reemplazar pruebas útiles por aserciones que solo copien la implementación; publicar contenido provisional como definitivo; considerar una compilación exitosa como prueba visual.

## Decisiones editoriales pendientes

- Título, texto, fecha, idioma y número definitivos del primer artículo.
- Si la vista previa táctil debe seguir existiendo como control independiente o si el toque navega directamente, como propone este plan.
- El aspecto preciso del índice y cualquier transición de página, sujetos a una revisión visual de la referencia y de una implementación local.

La interacción se ajustó posteriormente a pedido del usuario: un toque abre la vista previa y, al terminar la animación, navega al artículo. Sin JavaScript, el enlace «Leer artículo» permite continuar. Los datos editoriales pendientes deben resolverse antes de presentar el contenido de ejemplo como un artículo definitivo; el ejemplo permanece accesible e identificado como vista previa, con `noindex`.
