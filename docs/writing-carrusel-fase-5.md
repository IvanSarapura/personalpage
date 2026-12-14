# Carrusel de Writing: avance de fase 5

## Estado

La fase está **parcialmente implementada**. El proyecto contiene una sola entrada en `src/content/writing/`, marcada como `example`, y sus recursos existentes. No se añadieron artículos, portadas ni rutas ficticias. El carrusel de tres copias continúa limitado al prototipo de desarrollo; la vista de producción todavía selecciona una única entrada mediante `.at(0)` y **no muestra automáticamente varias carpetas reales**.

Se vinculó la portada, el color y las dos imágenes impresas de la entrada existente a sus datos editoriales. Las imágenes se sirven con versiones derivadas de su contenido y el modelo utiliza las URLs de la entrada seleccionada. El esquema restringe las rutas a imágenes locales bajo `public/models` y exige los tres recursos de arte y el color para entradas con `status: published`; los ejemplos anteriores pueden seguir usando los valores predeterminados.

```yaml
artwork:
  cover: models/folder_cover_editorial.png
  color: '#173b53'
  pages:
    - models/folder_document_01.png
    - models/folder_document_02.png
```

Los archivos deben existir durante la compilación. Estos campos permiten configurar la entrada seleccionada; **no completan por sí solos la integración de varios artículos en el carrusel**. Para hacerlo aún hay que asociar cada entrada a su propia instancia, materiales, controles y navegación accesible, verificar la propiedad de recursos compartidos y probar el conjunto con contenidos y portadas reales. No se debe presentar la galería como terminada hasta completar ese trabajo.

## Verificación

La incidencia de `tests/folder-position.spec.ts` en WebKit se reprodujo y se corrigió solicitando capturas a escala CSS. La prueba buscaba coordenadas CSS en una imagen capturada a escala de dispositivo; tras el ajuste pasó en Chromium, Firefox y WebKit. Esto verifica esa prueba en el entorno automatizado, no sustituye una revisión de Safari en un dispositivo físico.

Tras el cambio se ejecutó la batería de `folder-model` y `folder-position` en los tres motores: **54 aprobadas y 30 omitidas**. La prueba añadida en Chromium cambia la URL de una página en los datos de la entrada y comprueba que el modelo solicita esa imagen. También se verificó, con una entrada temporal fuera del proyecto, que una publicación sin arte es rechazada por el esquema y que una entrada con el formato completo supera Astro Check.

Siguen pendientes la integración y las pruebas con múltiples artículos reales, una validación táctil en dispositivo físico y las mediciones de GPU, memoria y coste de sombras. Las omisiones de la batería automatizada no deben interpretarse como pruebas aprobadas.
