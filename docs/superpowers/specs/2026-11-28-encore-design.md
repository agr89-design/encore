# Encore — documento de diseño

Fecha: 28-11-2026 · Estado: borrador para revisión de Ale

## 1. Qué es y por qué

Encore es el **archivo personal de conciertos de Ale**: cada concierto y cada festival al que ha ido desde 2008 (unos 128), con valoración, nota personal, setlist y con quién fue, más los próximos conciertos y estadísticas de toda esa historia.

Hoy esa historia vive en **una nota de Google** con una línea por concierto: *nombre del concierto, fecha y con quién*. No tiene sala, ciudad, setlist ni valoración. Encore convierte esa lista en un archivo rico y agradable de recorrer, y se convierte en el sitio donde apuntar los siguientes.

- **Para quién:** solo Ale. Uso personal.
- **Plataforma:** Android (y la versión web, que sirve para iterar).
- **Comercialización:** ninguna por ahora.

## 2. Objetivos, no-objetivos y anti-objetivos

**Objetivos (v1)**
1. Importar la nota de Google completa, entendiendo conciertos, festivales y próximos, y enseñando lo que no se ha entendido antes de guardar.
2. Completar cada concierto con sala, ciudad y setlist desde setlist.fm.
3. Que los festivales sean entidades propias que contienen los conciertos vistos en ellos.
4. Valorar, escribir una nota, marcar favoritos (concierto y canciones) y anotar con quién fuiste.
5. Estadísticas de toda la historia.
6. Añadir un concierto nuevo en segundos.
7. Que los datos no se pierdan: en la nube y exportables.

**No-objetivos (v1)**
- Multiusuario, red social, compartir o seguir a otros.
- Géneros musicales (setlist.fm no los da; necesitaría otra fuente).
- Venta de entradas, descubrimiento de conciertos o avisos de giras.
- Sincronizar con la nota de Google de forma continua: la importación es puntual.

**Anti-objetivos** (cosas que harían fracasar Encore aunque funcione)
- Importar mal en silencio: guardar conciertos con fechas o artistas equivocados sin avisar.
- Que añadir un concierto cueste más que apuntarlo en la nota.
- Perder datos o depender de algo que pueda desaparecer sin exportación.

## 3. Restricciones

Las mismas que Butaca (ver `C:\Users\ale7j\Documents\Proyectos\Butaca\CLAUDE.md`):

- **Ninguna clave secreta en el cliente.** La API key de setlist.fm y la de Anthropic viven solo como secretos en Supabase Edge Functions.
- **Supabase con RLS** en todas las tablas; cada fila pertenece a `auth.uid()`. Registro cerrado.
- **Acceso por código de 6 dígitos al email.** Sesión del móvil en SecureStore.
- **Entrada no confiable:** el texto de la nota y las búsquedas tienen límites de tamaño, líneas y longitud. Al modelo de IA solo le llega ese texto, y su salida se valida con un esquema fijo.
- **setlist.fm:** uso no comercial, con atribución visible («Setlists de setlist.fm») y respetando su límite de peticiones.
- Dependencias con versión fijada y sin vulnerabilidades moderadas o superiores; gitleaks antes de cada commit.
- Referencias: OWASP ASVS nivel 1 y MASVS.
- **No asumir infraestructura:** repositorio, alojamiento y servicios nuevos los decide Ale.

## 4. Enfoques considerados

| Enfoque | A favor | En contra |
| --- | --- | --- |
| **A · Igual que Butaca: Expo (web y Android) + Supabase + Edge Functions** ✅ | Se itera en el navegador. Reutiliza todo lo aprendido y montado en Butaca (acceso, RLS, proxies, IA, EAS). Los datos están a salvo en la nube. | Depende de Supabase (mitigado con la exportación). |
| B · App nativa Kotlin | Sensación 100 % Android. | Sin prueba en navegador; empezar de cero; nada reutilizable de Butaca. |
| C · Expo con datos solo en el móvil | Sin backend. | La clave de setlist.fm acabaría en el cliente. Si pierdes el móvil, pierdes el archivo. |

**Elegido: A**, por indicación de Ale («la misma lógica que en Butaca»).

## 5. Modelo de datos (decidido con Ale)

- **Concierto:** artista, fecha, sala, ciudad, país, setlist (canciones ordenadas, con la sección «Encore» separada), acompañantes, valoración (1–5, opcional), nota (texto, opcional), favorito, foto propia (opcional), estado del emparejamiento con setlist.fm. Opcionalmente pertenece a un festival.
- **Festival:** nombre, edición (año), días (inicio y fin), ciudad, acompañantes, valoración y nota. **Contiene conciertos.**
  - Los conciertos de un festival cuentan como conciertos en todas las estadísticas.
  - *Mi propuesta:* los acompañantes se heredan del festival y se pueden cambiar en cada concierto.
- **Próximo:** un concierto o festival con fecha futura. Al pasar la fecha se convierte en parte de la historia.
- **Acompañante:** persona con nombre (sin cuenta ni datos de contacto), reutilizable entre conciertos.
- **Canción favorita:** marca sobre una canción de un setlist concreto.

## 6. Importar la nota de Google

1. Ale copia el texto de la nota y lo pega en «Importar tu nota». No hace falta exportar de Google ni conectar su cuenta.
2. Una Edge Function con IA (Claude Haiku 5.5, como en Butaca) convierte cada línea en un objeto validado con esquema fijo: `{tipo: concierto|festival, nombre, fecha, acompañantes[], dudas?}`. Las fechas futuras se marcan como próximos.
3. Para cada concierto se busca en setlist.fm por artista y fecha: si aparece, se rellenan la sala, la ciudad y el setlist.
4. Antes de guardar, Ale ve un resumen: cuántos conciertos, festivales y próximos ha encontrado, cuántas líneas quedan por revisar, y un detalle línea a línea.
5. Lo que no se entiende o no se empareja se guarda como «sin emparejar» y aparece como aviso en Inicio hasta que se resuelve a mano.
6. **Sin IA** (clave quitada o límite agotado): un analizador por reglas que entiende el formato real de la nota (abajo); lo que no encaje, a revisar.

**Formato real de la nota (visto el 05-12-2026):**

```
2026
✅ Artista 09/01 (Persona1/Persona2/Persona3)
✅ Artista 27/03 (Persona1, Persona2, Persona3)
✅ Artista 16/05 (Persona1/Persona2) - Entradas Persona1 Wallet
```

- Una línea con solo el año (`2026`) abre el bloque; las fechas de debajo son `DD/MM` sin año, así que el año sale de esa cabecera.
- `✅` al principio marca que ya fuiste.
- Acompañantes entre paréntesis, separados por `/` o por `,` (a veces mezclado, con o sin espacios).
- Tras ` - ` puede venir un comentario libre (p. ej. quién tiene las entradas): va a la nota del concierto, no al nombre.
- **Sin `✅` y con fecha futura:** próximo (p. ej. `Artista 08/01 (Persona1/Persona2) - Entradas Fever Persona3` bajo `2027`).
- **Sin `✅` y con fecha ya pasada:** concierto al que no fuiste (cancelado o vendido). No entra en tu historia; el resumen lo lista aparte para que Ale confirme.
- **Festivales:** en la nota solo está el nombre; los conciertos que viste dentro se añaden después a mano (encaja con «los festivales se importan vacíos», sección 10). Sin IA, el analizador por reglas no distingue un festival de un artista: si setlist.fm no lo resuelve, queda «a revisar».
- El nombre puede ser una abreviatura o ir junto (`HDLR`, `BarryB`): la búsqueda en setlist.fm puede no encontrarlo y entonces queda «a revisar» para que Ale elija el artista.

Importar dos veces no debe duplicar: un concierto con el mismo artista y fecha se considera el mismo.

## 7. Festivales: elegir qué viste

Al abrir un festival, la app busca en setlist.fm los setlists de ese festival en esas fechas y los agrupa por día. Ale marca los que vio, y cada uno se convierte en un concierto dentro del festival, con su setlist. «Añadir uno que no aparece» sirve para los que setlist.fm no tiene.

## 8. Pantallas

Lienzo: https://claude.ai/artifact/FkkZYED8NZdLrPGZFEg8P4

- **Inicio:** historia agrupada por año, con los festivales en filas propias; el próximo concierto, destacado; aviso de líneas sin emparejar; buscar arriba; botón + flotante.
- **Ficha de concierto:** entrada de papel (artista, fecha, sala y número del concierto en tu historia), foto propia opcional, valoración, favorito, nota, con quién fuiste y setlist con canciones favoritas.
- **Festival:** cabecera, resumen, los que viste y «¿A quién más viste?» por días.
- **Importar tu nota.**
- **Estadísticas:** totales, conciertos por año, racha, con quién más, artistas más vistos y canciones que más has oído en directo.
- **Tu año en directo:** vista «Por año» de Estadísticas y, cada diciembre, un resumen del año como historias (cifras, artista, canción, compañía y un cartel final guardable como imagen), anunciado con una notificación local el 15 de diciembre.
- **Perfil y ajustes:** importar, exportar copia, aviso de próximos, apariencia, email y sobre Encore.
- **Navegación:** barra inferior de Android con Inicio · Estadísticas · Perfil, y botón + flotante para añadir.

## 9. Dirección visual

**Estética A · Cartel de gira** (elegida el 05-12-2026, sustituye a la dirección serif). El detalle está en `DISENO.md`.

- Fondo `#0D0D0D`, superficie `#161514`, texto `#F5F1E8`, texto secundario `#A39E95`.
- Un solo acento, el naranja `#FF5A3C` (siempre con texto negro encima), para acción, favoritos, estrellas y fechas.
- Títulos en Big Shoulders Display, en mayúsculas; texto en Archivo.
- Botones casi rectos (2 px), en mayúsculas.
- Icono «apilado»: EN / CO / RE, con RE en naranja.
- **La entrada de papel es la firma visual de cada concierto**, acompañada de la foto del artista de la fase 3.5 (hasta entonces, sus iniciales).
- Contraste AA en todo el texto y zonas táctiles de al menos 44 px.

## 10. Decisiones de la revisión (mías, para que Ale las valide)

- **Duplicados:** un concierto es el mismo si coinciden el artista normalizado (sin mayúsculas, tildes ni «The») y la fecha. Si setlist.fm lo empareja, se guarda también su id de artista (mbid). También es duplicado el mismo `setlistfm_id`.
- **Fechas aproximadas** (solo mes o solo año): se guardan como «a revisar», no como concierto completo.
- **Artista ambiguo o no encontrado** en setlist.fm: «sin emparejar» automáticamente.
- **Festivales al importar:** se crean vacíos, sin conciertos dentro. Los días se intentan deducir de setlist.fm (setlists de ese año cuya sala o evento lleve el nombre del festival); si no aparecen, se ponen a mano. Los conciertos siempre los elige Ale después.
- **IA en la importación:** por tandas de unas 40 líneas, con un límite propio para importar, aparte del diario.
- **Aviso de próximos:** notificación local del móvil (sin servidor de push).
- **Distribución:** Expo Go para probar y APK con EAS para el día a día, como Butaca.
- **Tipografías:** empaquetadas con `@expo-google-fonts`, como Butaca, sin cargar de Google en tiempo de ejecución.
- **Fotos de artistas (05-12-2026):** Deezer se descarta por sus condiciones del 27-10-2026 (API solo para desarrolladores aprobados y sin copias locales). Las sustituye Wikidata y Wikimedia Commons a partir del mbid, con autor y licencia de cada foto, en la fase 3.5; la CSP de la web tendrá que permitir `upload.wikimedia.org` y `thumb.wikimedia.org` (las miniaturas de Commons se sirven desde `thumb`). Bajo la foto de la ficha va el crédito «Foto: autor · licencia · Wikimedia Commons», y una pantalla Créditos (`/creditos`), enlazada desde Inicio y desde el festival, lista las fotos. Sin foto, el hueco con las iniciales.
- **«Próximo» por la fecha:** el estado guardado es solo `asistido` o `no_asistido`; un concierto es próximo si su fecha es de hoy en adelante (hora local).
- **Festival sin días:** el año es obligatorio y `inicio`/`fin` son opcionales (ambas o ninguna, dentro de ese año).
- **Foto propia:** pasa a una fase posterior, porque necesita Supabase Storage. Hasta entonces no está en la v1.

## 11. Lo que queda a criterio de quien construye

- El esquema exacto de tablas y nombres, siempre que respete el modelo del punto 5.
- La librería de gráficas y el estado de la app (en Butaca, contexto propio sin librerías extra).
- El formato del archivo de exportación (propuesta: JSON completo y CSV sencillo).
- El caché de respuestas de setlist.fm y la gestión de su límite de peticiones.
- El formulario de «añadir concierto» (propuesta: buscar artista y fecha en setlist.fm, y si no aparece, a mano).
