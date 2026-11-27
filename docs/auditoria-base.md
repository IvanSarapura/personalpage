# Auditoría de la base técnica

Fecha: 27 de noviembre de 2026. Alcance: configuración, dependencias y controles del repositorio inicial; no es una auditoría del sitio terminado ni una certificación de cumplimiento.

## Conclusión

La base es adecuada para comenzar un portfolio estático con Astro: tiene configuración estricta de TypeScript, herramientas específicas para archivos Astro, instalación fijada por lockfile y un CI ligero. Todavía no demuestra preparación para publicar: el contenido sigue siendo el starter, no hay pruebas de comportamiento, dominio ni SEO final, y hay un aviso de seguridad en herramientas de desarrollo.

## Evidencia y decisiones

- **Arquitectura:** Astro genera actualmente una salida estática. Su [arquitectura de islas](https://docs.astro.build/en/concepts/islands/) permite agregar interactividad por componente cuando se necesite. No hay motivo para instalar un framework de UI o un servidor antes de definir un caso de uso.
- **Tipos:** la configuración extiende `astro/tsconfigs/strict`. `astro check` está incluido en `verify`: la [documentación de TypeScript de Astro](https://docs.astro.build/en/guides/typescript/) explica que `tsc` por sí solo ignora archivos `.astro` y recomienda `astro check` en CI.
- **Formato y lint:** Prettier usa su complemento de Astro; ESLint usa las configuraciones recomendadas de Astro, TypeScript y accesibilidad. La ejecución con `--debug` confirmó que `eslint .` analiza los tres archivos `.astro` existentes. Estas reglas no garantizan accesibilidad completa: [W3C indica](https://www.w3.org/WAI/test-evaluate/) que también es necesaria evaluación humana.
- **Entorno:** `.nvmrc` fija Node 22.23.4 y CI lo usa. La política de [Node.js](https://nodejs.org/en/about/previous-releases) recomienda versiones LTS para producción. El motor declarado acepta otras versiones, pero las dependencias individuales pueden tener requisitos más restrictivos; consultar sus avisos al cambiar de versión.
- **CI y reproducibilidad:** CI ejecuta `npm ci` y `npm run verify`, con permisos de lectura y cancelación de ejecuciones obsoletas. Según [npm](https://docs.npmjs.com/cli/npm-ci/), `npm ci` falla si el manifiesto y el lockfile no coinciden. La instalación limpia y la verificación pasaron localmente con Node 22.23.4; el CI aún no se ha observado en GitHub.
- **Dependencias:** `npm audit` detectó tres entradas moderadas asociadas a un único problema transitivo de `minimatch` en la cadena del complemento de accesibilidad de ESLint. Es una herramienta de desarrollo, no una dependencia usada por la página compilada. La [advertencia original](https://github.com/isaacs/minimatch/security/advisories/GHSA-g3hv-75wg-m249) describe una denegación de servicio mediante patrones controlados por un atacante. No se fuerza un cambio de versión mayor fuera del rango del paquete sin verificar compatibilidad; revisar actualizaciones upstream antes de publicar.
- **Pruebas:** no hay actualmente pruebas automáticas funcionales ni de navegador. La [guía de pruebas de Astro](https://docs.astro.build/en/guides/testing/) ofrece opciones como Playwright. Añadir pruebas de navegación, teclado e interacciones al implementar funcionalidades; no se requiere una matriz de capturas para que estas pruebas aporten valor.
- **SEO y despliegue:** aún no existe dominio definitivo ni contenido real. La [integración sitemap de Astro](https://docs.astro.build/en/guides/integrations-guide/sitemap/) requiere configurar la URL del sitio. Antes de publicar definir dominio, metadatos, canonical, sitemap, idioma y alojamiento; verificar la salida desplegada.
- **Rendimiento:** medir con contenido y dispositivos reales; los [Web Vitals](https://web.dev/articles/vitals/) ayudan a observar carga, respuesta y estabilidad visual. El resultado de una compilación correcta no mide por sí solo estas métricas.

## Criterios previos a la publicación

1. Crear contenido y diseño reales; verificar enlaces, títulos, idiomas y metadatos.
2. Probar funcionalidades, teclado, foco, contraste y presentación móvil; complementar automatización con revisión humana.
3. Validar build y pruebas en CI con Node compatible; comprobar la instalación limpia y el despliegue final.
4. Revisar dependencias y remediar o evaluar nuevamente los avisos vigentes; nunca incluir secretos en archivos de ejemplo.
5. Medir rendimiento con contenido real y decidir objetivos adecuados al sitio.
