# Base técnica del portfolio

## Evaluación de los proyectos anteriores

| Área            | V1                                                                           | Boilerplate                                                   | Decisión para Astro                                                                                                                |
| --------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Estructura      | Portfolio Next.js con datos separados de componentes y contenido localizado. | Capas reutilizables de configuración, UI y servicios Next.js. | Separar contenido de presentación cuando se defina; usar convenciones nativas de Astro.                                            |
| Calidad         | ESLint, Prettier, TypeScript, Vitest y CI.                                   | Los mismos controles más Stylelint y cobertura.               | Formato, lint específico de Astro, accesibilidad estática, `astro check` y build en CI. Añadir pruebas para comportamiento real.   |
| Navegador       | Pruebas funcionales y una extensa matriz de capturas.                        | Smoke, interacción, responsive y accesibilidad.               | Priorizar rutas, teclado e interacciones; capturas solo cuando una regresión concreta justifique su mantenimiento.                 |
| Contenido y SEO | Datos de perfil, proyectos y publicaciones localizados; sitemap y metadatos. | Utilidades de SEO y rutas por idioma.                         | Incorporar metadatos por página y datos estructurados con contenido y dominio reales. Evaluar colecciones e i18n nativos de Astro. |
| Interactividad  | React, hooks, tema y formularios.                                            | React, Storybook, formularios, cliente de API y mocks.        | HTML y Astro primero; incorporar JavaScript o islas para interacciones necesarias.                                                 |
| Operación       | CI único con navegadores y artefactos ante fallos.                           | CI con trabajos separados y controles amplios.                | CI corto con permisos de lectura y cancelación de ejecuciones obsoletas; ampliar conforme crezca el proyecto.                      |

Las herramientas de Next.js, React, Storybook, formularios, cobertura obligatoria y servicios externos no son requisitos de esta base. Instalarlas antes de tener funcionalidades que las necesiten aumentaría el mantenimiento.

## Convenciones

- `src/pages` define rutas; `src/layouts` contiene estructuras compartidas y `src/components` piezas reutilizables. Evitar capas vacías anticipadas.
- TypeScript usa la configuración estricta de Astro. `astro check` comprueba también archivos `.astro`; la compilación por sí sola no sustituye esa comprobación.
- Mantener contenido independiente de la presentación y validar colecciones cuando se incorporen proyectos o artículos.
- Priorizar HTML semántico, teclado, foco visible, movimiento reducido y rendimiento. Las comprobaciones automáticas de accesibilidad no sustituyen la revisión manual.
- No inventar URLs de producción ni datos personales. Canonical, sitemap y metadatos sociales se configuran con dominio y contenido reales.
- Mantener secretos en variables locales ignoradas; documentar solo nombres y ejemplos sin credenciales.
- Al agregar interacciones, probar resultados observables y accesibilidad; incorporar E2E sin capturas por defecto.

## Próximas decisiones

Definir identidad, contenido, idiomas, rutas, dominio y objetivos de rendimiento. Luego implementar diseño y metadatos, escoger colecciones e internacionalización, y añadir pruebas para las funcionalidades construidas. Un formulario requiere evaluar validación, protección contra abuso y proveedor.

Para cambios en escenas 3D, consultar [compatibilidad y pruebas de Three.js](threejs-compatibilidad.md).
