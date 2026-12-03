# Auditoría del lanyard propio

## Estado y alcance

`/studio` presenta una integración provisional del modelo propio para poder evaluar el resultado en la página real. El visor aislado está en `/lanyard-audit/` y permite alternar los dos GLB, orbitar y mostrar anclajes y ejes. No modifica los modelos ni sus materiales.

El proyecto usa Astro 7, React 19, Three.js 0.187, React Three Fiber 9, Drei 10 y React Three Rapier 2; npm y Playwright ya están configurados. La escena actual de Studio utiliza tres segmentos Rapier con juntas de cuerda y una junta esférica, gravedad -40 y paso fijo 1/60. El arrastre cambia la tarjeta a cinemática; dos MeshLine orientadas a cámara representan las ramas. Su sensación de peso, oscilación, arrastre, liberación y giro es referencia funcional, pero su geometría, proyección y arrastre no constituyen el diseño físico final de la cinta propia.

## Inventario

- `public/lanyard/models/` contiene los dos GLB. El de referencia tiene 17 nodos y 10 meshes; el dinámico, 15 nodos y 8 meshes. El segundo omite únicamente la cinta principal y sus bordes.
- Ambos conservan `Hook_Mount`, `Hook_Root`, `SM_Core.001`, `SM_LowerHook.002`, `Card_Pivot`, `SM_Card`, `SM_Ring.002`, `SM_UpperRing.003`, `Strap_Anchor`, `Strap_End`, sus dos uniones, costuras y bordes. La cinta principal es hija de `Strap_End`; los bordes principales son hijos de la cinta. No aparecen nodos de respaldo o prueba. Las costuras exportadas son geometría.
- Están los siete PNG y el JSON de configuración. El PNG independiente mide 256 × 1024; los estampados compuestos, 512 × 2048; el color final, 512 × 512; los tiles de color y normal, 256 × 256. El `.blend` editable no está incluido.
- Las extensiones son `EXT_texture_webp`, `KHR_materials_specular`, `KHR_materials_sheen` y `KHR_texture_transform`. La tarjeta usa una imagen WebP embebida; las texturas de tela utilizadas también están embebidas.

## Geometría y materiales

En coordenadas del GLB, la cinta de referencia tiene dos primitivas de 885 vértices cada una, una por cara; `Strap_End` tiene 1110 vértices. Ambas piezas miden 0,104 de ancho. Los centros de Front y Back en espacio mundial del GLB son respectivamente `(-0.000156, 1.277950, 0.001665)` y `(-0.001056, 1.277950, -0.000774)`; están separados 0,002600. Los vértices más cercanos de las superficies están a 0,0006 de cada centro, coherente con el semiespesor. Los dos archivos coinciden en transformaciones y anclajes, con escala mundial aproximadamente uniforme 1. `Hook_Mount` está en `(0.000814, 1.403931, 0.003304)` y no es el soporte superior de la simulación.

Ambas mallas tienen `TEXCOORD_0`, `TEXCOORD_1` y tangentes. En la cinta principal, el segundo canal va de U 0–1 y V 1–30,4461; en `Strap_End`, V va aproximadamente de -0,7539 a 1. Los materiales de ambas caras usan el segundo canal; el color impreso lleva escala `(1, 0.25)` y desplazamiento `(0, 0.75)`, mientras que la normal lleva escala `(20, 20)` y desplazamiento `(0, -19)`. Las tangentes de las caras tienen handedness opuesta. El material de tela exportado usa roughness 0,64, metalness 0, sheen y specular; los bordes usan otro material (`M_Strap_Fabric.001`) y las costuras `M_Strap_Thread`. Conservar las propiedades y transformaciones importadas, sin asumir que todos los elementos comparten material.

## Trayectoria y uniones medidas

`node scripts/inspect-lanyard.mjs` vuelve a leer el GLB de referencia y reconstruye las secciones usando `TEXCOORD_1`: agrupa por V y ordena por U, comprueba las dos caras y cinco posiciones transversales de cada sección, aplica matrices mundiales y compara cada uno de los diez vértices de ambos extremos con los vértices exportados de `Strap_End`. El script verifica también los centros, la ortogonalidad de los frames, ancho y espesor, y falla si no se cumplen sus tolerancias. No presupone que los índices del GLB estén ordenados por filas.

Resultado medido: 177 secciones, longitud de la poligonal central 3,06185248 unidades, ancho 0,10400000, espesor 0,00119999–0,00120130 y error máximo de unión 0,0000000522. La longitud es una aproximación poligonal sobre la malla evaluada, no una unidad física certificada ni una longitud inferida de la caja. En espacio mundial, ambos extremos salen hacia aproximadamente `(0, 1, 0)` y el eje transversal es aproximadamente `(0,9382, 0, -0,3461)`; la normal frontal es aproximadamente `(0,3461, 0, 0,9382)` en Front y cambia de signo en Back. Los centros corresponden a sus anclajes respectivos. Estas orientaciones se expresan con la tangente apuntando hacia el interior de la cinta en ambos extremos; al recorrerla de Front a Back, la tangente de llegada invierte ese signo.

## Pendiente de validación

El visor compara los dos modelos con la misma cámara y luces, pero aún hay que verificar visualmente ambas caras y las costuras. La comparación numérica verifica las secciones en reposo, no su apariencia bajo todos los ángulos ni durante movimiento. Tampoco se ha validado todavía la equivalencia visual con Blender ni la física.

Secuencia siguiente: completar la validación visual, mejorar el transporte de frames y validar las deformaciones; después integrar Rapier y tomar como referencia los movimientos de Studio; finalmente reemplazar la escena actual y probar accesibilidad, rendimiento y dispositivos.

## Prototipo de geometría deformable

El visor ofrece «Cinta deformable de prueba», con reposo, flexión, torsión de 45° y ambas combinadas. El prototipo clona las geometrías indexadas de las caras y los laterales del GLB de referencia y conserva sus materiales y UV; relaciona los vértices con secciones mediante el V métrico, sin depender del orden. Cada sección se transforma rígidamente, las uniones quedan fijas y las normales se recalculan. Se elimina el atributo de tangentes estáticas para que el renderer obtenga el espacio tangente a partir de las derivadas y del canal UV que selecciona cada material.

La prueba `node --test tests/ribbon-geometry.test.mjs` usa los atributos reales del GLB y verifica que en los cuatro estados las posiciones y normales sean finitas, los extremos permanezcan en reposo, el ancho y espesor conserven su valor y las UV no cambien. Playwright comprueba la carga y un cambio de imagen entre reposo y deformación en Chromium. Estas pruebas no certifican la fidelidad visual, ausencia de cortes bajo todos los ángulos, conservación de longitud o comportamiento físico. La flexión es una deformación sintética con extremos fijos, no un solver ni una flexión calibrada de 35°. La orientación actual alinea cada sección con su tangente local: todavía no implementa transporte paralelo ni continuidad temporal, necesarios antes de alimentar la malla con físicas. Falta evaluar visualmente los laterales, el mapa normal y el estampado, especialmente en torsión, antes de declarar terminado el hito 2.

## Integración y cadena física en Studio

Studio carga el GLB de referencia y deforma copias de su cinta; preserva las mallas y pivotes del modelo. Rapier simula el conjunto inferior y 16 segmentos, con juntas esféricas en sus extremos. Los dos segmentos centrales son fijos y conservan la curva de retorno superior, con 0,2057 unidades entre sus extremos exteriores, para mantener separadas las ramas en el soporte. Las dos ramas transmiten fuerzas a sus respectivos anclajes de la credencial. Cada segmento tiene un collider de cápsula y se aplican grupos que permiten contactos con la tarjeta pero desactivan los contactos entre segmentos. El arrastre aplica impulsos amortiguados en el punto de agarre, y el botón permite girar la tarjeta con teclado. Se mantiene una versión fija para movimiento reducido.

Las posiciones físicas se interpolan sobre las secciones de la malla conservando el detalle de reposo y los extremos visuales. En una prueba automatizada de 600 pasos a 1/60 s, con un impulso sobre la tarjeta, el error máximo del recorrido físico muestreado fue 0,442 % y el de la línea visual, muestreada una vez por segundo, 0,095 %. Una prueba aislada verificó contacto entre los grupos de tarjeta y segmento y el filtrado entre segmentos. Esto no demuestra ausencia de penetraciones durante arrastres extremos ni conservación de longitud en todos los casos.

Para la apariencia en Studio se clonan los materiales textiles y se reduce el sheen blanco exportado a 0,08; el material liso de los bordes se ajusta al negro del tejido. Las texturas y los materiales del GLB original no se modifican. La cámara usa un campo de visión de 27° para acercar el modelo.

Las juntas esféricas no proporcionan rigidez de flexión ni torsión: la orientación de cada sección sigue siendo una aproximación visual y no tiene transporte paralelo o continuidad temporal. No hay autocolisión de la cinta ni articulación física independiente de tarjeta y gancho; el giro de la tarjeta es visual. Los puntos de Rapier se leen en pasos discretos y pueden requerir interpolación temporal. El presupuesto de 24 iteraciones adicionales por segmento se eligió para esa prueba, no está medido en dispositivos reales. Siguen pendientes pruebas de interacción extrema, rendimiento, dispositivos y evaluación visual de costuras, texturas, uniones y movimientos. El componente anterior permanece en el repositorio para referencia y no está conectado a la página.

## Estabilidad del arrastre

Tras reiniciar los cambios de elasticidad, un ensayo de levantar la tarjeta y soltarla reprodujo una inestabilidad: el conjunto superó 12 unidades de desplazamiento. La cadena tiene segmentos ligeros, extremos próximos y poca resistencia a flexión; al levantar mucho la tarjeta pierde tensión y las restricciones y contactos pueden provocar un impulso numérico excesivo. El impulso del cursor se calculaba además en cada render, no en cada paso físico, y se aplicaba en el punto exacto de agarre con gran palanca.

El controlador de arrastre aplica ahora impulsos limitados antes de cada paso fijo, más cerca del centro de masa. El objetivo vertical se limita a 0,15 unidades por encima del punto de agarre en reposo para evitar la compresión excesiva de este modelo de cadena. La prueba con el controlador real cubre levantar y soltar, tirones laterales y recuperación; usa el GLB para reconstruir la geometría y comprueba estados finitos y continuidad angular básica. Este límite restringe deliberadamente cuánto puede levantarse la tarjeta y no sustituye un modelo de tela con rigidez de flexión y autocolisión completa.

### Tirones laterales extremos

Con un objetivo alternado a ±5 unidades, el modelo anterior superó 9 unidades de desplazamiento. Desactivar los contactos entre ramas no cambió ese resultado en el ensayo, lo que descarta esos contactos como causa suficiente para reproducirlo. Ambos tramos de salida estaban unidos a la tarjeta mediante juntas fijas separadas solo por 0,0026 unidades: son restricciones redundantes y sensibles numéricamente. Ahora esos dos tramos comparten directamente el cuerpo de la tarjeta mediante colliders de masa cero, conservando su pose y eliminando las dos juntas fijas. Los cuerpos y colliders añadidos se eliminan al desmontar.

Para evitar objetivos del cursor que la cadena no puede alcanzar, el desplazamiento horizontal objetivo se limita a un 26 % de la longitud total de reposo; el usuario puede continuar arrastrando el cursor, pero la fuerza no aumenta hacia un punto inalcanzable. Con este límite, un ensayo de tres segundos hacia cada extremo mantuvo un desplazamiento máximo de 0,765 unidades y una velocidad máxima de 1,997 unidades/s, y volvió a reposo. Esto es una estabilización del modelo actual, no una garantía de ausencia de cruces ni una simulación completa de tela. La prueba también comprueba la continuidad angular básica de la geometría y la limpieza de colliders y juntas.

### Entrada y rebote

La versión anterior de `main` comenzaba con los cuerpos descentrados y gravedad más intensa; su caída generaba una oscilación inicial. La entrada actual comienza con el conjunto inclinado y desplazado hacia arriba. El soporte desciende durante 1,35 segundos, sobrepasa ligeramente su posición final y vuelve a ella durante 0,65 segundos. La tarjeta y los segmentos móviles permanecen controlados por Rapier bajo gravedad; este movimiento del soporte transmite una recuperación vertical a través de las juntas. Se conserva la configuración de reposo de las juntas al inicio, sin impulsos programados. Con movimiento reducido se presenta directamente el modelo quieto.

En `main`, la tarjeta cuelga de tres cuerpos unidos por juntas de cuerda de longitud máxima, con una junta esférica hacia la tarjeta, gravedad -40 y una pose inicial descentrada. El movimiento surge de la gravedad y las restricciones, sin un resorte explícito; la cinta visible es una curva MeshLine suavizada. La implementación propia usa dos ramas con 16 segmentos y juntas esféricas, por lo que esos valores y el arrastre cinemático anterior no son directamente equivalentes.

Inspirándose en la oscilación de la referencia, la tarjeta conserva más movimiento durante la entrada mediante una reducción temporal de su amortiguación lineal y angular. Sus valores normales vuelven progresivamente entre los segundos 2 y 3, y también se restauran al desmontar. La trayectoria del soporte sigue controlada; el rebote no representa elasticidad física de la tela.

En el ensayo de entrada, la tarjeta pasó de X -1,239 a X -0,037, bajó hasta Y -0,149 y volvió a subir, con velocidad máxima de 3,872 unidades/s y amplitud lateral después de 1,5 segundos de 0,570 unidades, frente a 0,425 antes del ajuste. La variación del recorrido físico permaneció por debajo del 2 %. Las cifras describen ese caso concreto, no certifican el resultado visual o rendimiento en todos los dispositivos.
