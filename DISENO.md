# Encore — Diseño

Lienzo con las pantallas: https://claude.ai/artifact/FkkZYED8NZdLrPGZFEg8P4
(página «Pantallas · estética A»; las alternativas descartadas y las propuestas de icono están en «Estéticas e icono»).

Parte de los bocetos de `Encore_mockups_originales.zip`. El 05-12-2026 se cambia la dirección serif por la **estética A · Cartel de gira**.

## Estética A · Cartel de gira

Letra condensada en mayúsculas, como en los carteles de los conciertos. Negro, blanco roto y un solo naranja eléctrico. Mucho contraste y nada de adornos: esquinas casi rectas, líneas gruesas de separación y números grandes.

## Paleta

| Uso | Color |
| --- | --- |
| Fondo | `#0D0D0D` |
| Superficie (barra, cajas) | `#161514` |
| Líneas finas / bordes | `#2B2927` / `#3A3734` |
| Texto / secundario | `#F5F1E8` / `#A39E95` |
| Naranja (acción, favoritos, estrellas, fechas, avisos) | `#FF5A3C`, con texto negro `#0D0D0D` encima |
| Papel de la entrada | `#F5F1E8` con texto negro |

Solo hay un color de acento. El modo claro queda para más adelante.

## Tipografía

- Títulos, artistas y números: **Big Shoulders Display** (800–900), siempre en mayúsculas.
- Texto, etiquetas y botones: **Archivo** (400–700). Las etiquetas van en mayúsculas con espaciado ancho.
- Ambas empaquetadas con `@expo-google-fonts`.

## Botones y controles

- **Principal:** fondo naranja, texto negro en mayúsculas, esquinas de 2 px, 48–54 px de alto.
- **Secundario:** borde de 2 px en blanco roto y fondo transparente.
- **Chips:** rectangulares; el seleccionado va en blanco roto con texto negro.
- **Botón + flotante:** cuadrado naranja de 60 px.
- **Interruptores y casillas:** naranja.
- **Barra inferior:** la sección activa se marca con una raya naranja arriba, no con una píldora.
- **Separación de secciones:** raya de 2 px en blanco roto encima de cada título.

## Icono de la app

**«Apilado»:** EN / CO / RE en tres líneas de Big Shoulders Display, con RE en naranja, sobre fondo negro y máscara circular de Android. El RE en naranja sugiere el «otra vez» del bis.

## Estructura

- Barra inferior de Android: **Inicio · Estadísticas · Perfil**.
- Botón **+** flotante en Inicio para añadir un concierto o un festival.
- Buscar, arriba a la derecha en Inicio.
- Volver con la flecha arriba a la izquierda.

## La entrada de papel

Es la firma visual de cada concierto. Desde el 05-12-2026 la acompaña la **foto del artista** (Wikimedia Commons, fase 3.5, con autor y licencia; Deezer se descartó por sus condiciones del 27-10-2026): en la ficha, encima de la entrada, y en las filas como miniatura cuadrada. Sin foto, un cuadrado con las iniciales en Big Shoulders. Papel blanco roto con muescas, el artista en letra de cartel, la fecha, la sala y el **número del concierto en tu historia**. En las listas, cada fila lleva la fecha en naranja a la izquierda. Bajo la foto de la ficha va el crédito «Foto: autor · licencia · Wikimedia Commons». La pantalla **Créditos** (`/creditos`), enlazada desde Inicio y desde el festival con «Fotos de Wikimedia Commons · Créditos», lista las fotos con su autor y licencia. La foto propia llegará en una fase posterior. «Próximo» no es un estado guardado: se calcula por la fecha (hora local). Un festival puede no tener días: solo el año es obligatorio.

## Pantallas

1. **Inicio:** «Encore» en grande con el total, raya naranja, chips Mi historia · Próximos, aviso de líneas sin emparejar, el próximo concierto en un bloque naranja e historia por años (los festivales con la etiqueta FESTIVAL).
2. **Ficha de concierto:** entrada, valoración, favorito, nota, con quién fui y setlist, con atribución a setlist.fm.
3. **Festival:** etiqueta FESTIVAL, nombre en grande, días y acompañantes, tres cifras, «Los que viste» y «¿A quién más viste?» con pestañas por día y casillas.
4. **Importar tu nota:** texto pegado, «128 de 130 entendidas», resumen en cuatro cajas, detalle por línea y botón «Guardar».
5. **Estadísticas («Todo»):** cifras, gráfica por año, racha en un bloque destacado, con quién más, artistas más vistos, ciudades que más pisas (barras), tu festival favorito (bloque de papel) y canciones más oídas en directo.
5b. **Tu año en directo («Por año»):** selector de año; «TU 2025» en grande; cifras del año; tu mes (gráfica por meses); el primero y el último; el mejor del año con tu nota; con quién; y las primeras veces (artistas vistos por primera vez).
7. **Tu 2026 en directo** (página «Tu 2026 en directo» del lienzo): el resumen del año como historias que se pasan tocando la pantalla, con barra de progreso arriba y botón de cerrar.
   - **Aviso:** notificación local el 15 de diciembre («Tu 2026 en directo ya está aquí») y un bloque naranja en Inicio hasta el 31. Si vas a más conciertos antes de fin de año, se actualiza.
   - **Historias (7):** 1 portada · 2 tus cifras (conciertos, festivales, ciudades, canciones y racha) · 3 artista del año (fondo de papel, como una entrada) · 4 tus festivales · 5 la canción que más has oído en directo · 6 tu compañía del año · 7 tu cartel.
   - **Tus festivales:** cuántos, días de pulsera y conciertos dentro. Cada festival es una pulsera (borde troquelado) con mes, ciudad, días, con quién, cuántos viste, el mejor y qué edición era para ti («7ª vez», «1ª vez»).
   - **El cartel final:** «Encore Fest 2026», con tus artistas en tamaño según cuántas veces los viste y una línea de «Escenarios» (tus festivales y el número de salas). Se puede guardar como imagen.
   - Los fondos alternan naranja, negro y papel para dar ritmo. Sobre el naranja, el texto siempre va en negro.
   - Sin la palabra «Wrapped», que es de Spotify.
6. **Perfil y ajustes:** importar, exportar copia, aviso de próximos, email y sobre Encore.

## Accesibilidad

- Contraste AA en todo el texto (el secundario `#A39E95` sobre `#0D0D0D` cumple de sobra).
- El naranja se usa con texto negro encima, nunca con texto blanco.
- Zonas táctiles de al menos 44 px.
- Márgenes laterales de 24 px en todas las pantallas; nada interactivo pegado al borde.
- Iconos con etiqueta accesible.
- Las estrellas también se anuncian como texto («4 de 5»).

## Cambios respecto a los bocetos

- Fuera la dirección verde con crema y la serif.
- Fuera la barra de navegación de iPhone y el botón + central. Las fotos de artistas vuelven el 05-12-2026, desde Wikimedia Commons (fase 3.5; Deezer se descartó).
- Fuera los géneros en Estadísticas (setlist.fm no los da).
- Entran «Con quién más», el aviso de «sin emparejar» y la pantalla de importar.
- Corregidos los datos que no cuadraban: «Yellow» en el setlist de Limp Bizkit, la numeración del setlist, la racha y los años, y la valoración de Fontaines D.C.
