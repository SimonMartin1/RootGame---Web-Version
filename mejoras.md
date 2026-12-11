Corregí estos 5 bugs visuales y de estado en la UI del Vagabundo (tanto en el tapete inferior `TabletopFactionMat` como en el modal `FactionBoardModal`):

1. Sincronización de objetos en Mochila y scrollbar:
   - En `MOCHILA`, alineá el contador con los ítems realmente visibles dentro de la mochila (`3 listos` si la Moneda inicial está en el track de Monedas, o renderizá inmediatamente la Moneda en el slot 1 del track `Monedas` para que se vean los 4 objetos).
   - Cambiá `overflow-y-scroll` por `overflow-y-auto` en el contenedor de la mochila para eliminar las flechas nativas de scrollbar del navegador.

2. Slot de Personaje en Preparación (tapete inferior):
   - Reemplazá el botón/caja azul `"Elegir"` por un slot de carta de pergamino con borde punteado (`border-dashed border-[#8c7355] bg-[#e8dcc4]/60 text-[#4a3520]`) con el ícono del Vagabundo y el texto `"Elegí un personaje arriba"`.

3. Tracks de Té/Bolsas/Monedas y matriz de Relaciones (tapete inferior):
   - En `TÉ · BOLSAS · MONEDAS`, renderizá 3 slots cuadrados físicos (`[ ] [ ] [ ]`) por cada fila en lugar de texto plano `0`, mostrando ahí los tokens adquiridos (como la Moneda inicial del Ladrón).
   - En `RELACIONES`, dividí la sección en una caja roja a la izquierda para `Hostil` y 4 columnas a la derecha (`Indiferente`, `+1`, `+2`, `Aliado`) donde se ubiquen los marcadores `MQ`, `ND` y `AL`.

4. Modal `Anverso - Tablero en vivo` del Vagabundo:
   - Reutilizá los mismos tokens cuadrados limpios de `Mochila` en lugar de las píldoras con el badge verde `L` superpuesto.
   - Completá el espacio vacío de la columna central debajo de `DAÑADOS (0)` renderizando ahí los tracks de `Té / Bolsas / Monedas` y la tabla completa de `Relaciones` (`Hostil` + `Indiferente / +1 / +2 / Aliado`).

5. Cartas de Misión (`Misiones Activas`):
   - Mostrá el palo completo con su ícono (`Claro de Zorro / Conejo / Ratón`) sin truncar con `...` y reemplazá el texto literal `"+PV / 2"` por los dos íconos claros de recompensa (`+1 PV` o `2 Cartas`).

   Implementá una vista de selección con cartas físicas en pantalla cuando esté activa la decisión de elegir Personaje del Vagabundo (y reutilizable para elegir Líder del Nido):

1. Despliegue de cartas sobre la mesa:
   - Cuando la decisión activa corresponda a la elección de personaje del Vagabundo (`Ladrón`, `Manitas`, `Montaraz`), renderizá un contenedor centrado sobre la mesa (por encima de `DecisionActionStrip`, con `z-40` y animación de entrada con Motion) que muestre las 3 cartas de personaje una al lado de la otra (`~190x270px` cada una) usando la estética de cartón/pergamino de `<RootCard />`.
   - Cada carta debe incluir:
     * Cabecera con nombre (`Ladrón`, `Manitas`, `Montaraz`) e ícono de Vagabundo.
     * Ilustración recortada del personaje (`artId` correspondiente).
     * Fila de **Objetos iniciales** con sus íconos:
       - Ladrón: Bota, Antorcha, Espada, Moneda.
       - Manitas: Bota, Antorcha, Bolsa, Martillo.
       - Montaraz: Bota, Antorcha, Ballesta, Espada.
     * Caja inferior con su **Acción especial (Antorcha)**:
       - Ladrón — *Hurto*: Agotá Antorcha para robar 1 carta al azar a un jugador en tu claro.
       - Manitas — *Jornal*: Agotá Antorcha para tomar del descarte 1 carta del palo de tu claro.
       - Montaraz — *Esconderse*: Agotá Antorcha para reparar hasta 3 objetos dañados y terminar Día.

2. Interacción y sincronización con el tapete inferior:
   - Eliminá por completo el rectángulo azul `"Elegir"` del slot `PERSONAJE` en `TabletopFactionMat` y reemplazalo por un hueco de pergamino con borde punteado (`border-dashed border-[#8c7355] bg-[#e8dcc4]/60`).
   - Al hacer `hover` sobre cualquiera de las 3 cartas (o sobre su botón en `DecisionActionStrip`), elevá la carta (`scale-105 -translate-y-2` con borde dorado) y previsualizala dentro del slot `PERSONAJE` del tapete inferior junto con sus objetos iniciales en `Mochila` / `Monedas` / `Bolsas`.
   - Al hacer clic en una carta, dispará la misma acción de selección de personaje que las píldoras de `DecisionActionStrip` y reproducí el sonido de carta/clic.

   Mové el contenedor físico de Mazo y Descarte (`Mazo` / `Descarte`) hacia la zona libre de la mesa a la izquierda del marco del tablero (alineado abajo, a la misma altura que los controles de zoom de la derecha), dejando únicamente el cajón desplegable de Registro/Chat y los controles de zoom sobre el lado derecho. Además, reemplazá el scrollbar blanco nativo dentro del panel `REGISTRO` por `overflow-y-auto` con scroll discreto acorde a la paleta pergamino/madera.Po