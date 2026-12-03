# Fase I1 · Ramas estacionales

Abrí [la hoja comparativa](comparison.html) en un navegador para ver los veinte WebP
sobre el papel del Hero. Las columnas están ordenadas de Primavera a Invierno, y cada fila
conserva escala, encuadre y registro entre estaciones.

Las maquetas de [Perfil](mockup-perfil.webp) y [Proyectos](mockup-proyectos.webp) muestran las
cuatro estaciones, de arriba abajo, a 1440 px. Usan Manrope, el contenido real y el navbar del
portfolio. El papel de la banda es una propuesta que se probó encima del build en el navegador.
La banda mide 330 px y la rama 560 px a 1440 px. A 1152 px pasan a 300 px y 448 px.

## Generación

Desde la raíz del portfolio, con las dependencias del proyecto instaladas mediante Bun y Python
con Pillow disponible:

```powershell
python design/seasonal-branches/generate.py
```

La generación de referencia usa Python 3.13.14, Pillow 11.2.1, libwebp 1.5.0, Bun 1.4.2 y
Prettier 3.9.5. Para reproducir los bytes y SHA-256 conviene usar las mismas versiones.

La entrada es `tree-base.webp` y los cuatro follajes aprobados en `src/data/watercolor.ts`.
Sus transformaciones de origen son identidad. El script comprueba esos recursos, las
transformaciones y los anclajes antes de extraer. Las coordenadas de
[extractions.json](extractions.json) se miden sobre el lienzo de 1536 × 1024 px. El recorte
`[x0, y0, x1, y1]` excluye sus bordes derecho e inferior. Los polígonos distinguen la silueta
de madera del follaje para respetar la textura de ambos. Las elipses de `debris` retiran
pétalos y hojas aisladas en los casos indicados.

La extracción compone el follaje sobre la misma madera y espeja horizontalmente las cinco
ramas. Perfil y Experiencia entran desde la izquierda. Proyectos, Stack y Contacto entran
desde la derecha. El tallo llega al borde del WebP para que pueda nacer en el margen de la
maqueta. El encuadre se fija una vez por sección y se aplica a las cuatro estaciones sin
reescalar la madera.

El [manifiesto](manifest.json) registra las fuentes, las máscaras y sus hashes, el centro y el
tramo visible de entrada de la madera, el encuadre fijo y el peso y SHA-256 de cada WebP sin pérdida.

| Sección     | Dimensiones |
| ----------- | ----------- |
| Perfil      | 598 × 362   |
| Experiencia | 620 × 272   |
| Proyectos   | 710 × 420   |
| Stack       | 732 × 290   |
| Contacto    | 580 × 222   |

| Estación  | Bytes     |
| --------- | --------- |
| Primavera | 944 164   |
| Verano    | 879 518   |
| Otoño     | 804 892   |
| Invierno  | 551 948   |
| Total     | 3 180 522 |

## Revisión pendiente

En Primavera, Verano y Otoño se conservan algunos lavados suaves cerca de la entrada de la
rama. Son pigmento de las capas originales, donde los follajes se tocan con la copa central.
En Invierno la madera queda más expuesta. Conviene evaluar a escala de maqueta si ese contraste
funciona y cuánto protagonismo debe tener el arte junto a cada encabezado.

Los candidatos y las maquetas están fuera de `src/` y `public/`. I2 comienza después de la
aprobación artística de los recursos y el encuadre.
