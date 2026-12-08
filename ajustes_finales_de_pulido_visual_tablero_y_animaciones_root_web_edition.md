# Ajustes Finales de Pulido Visual, Tablero y Animaciones — Root Web Edition

Implementá estos ajustes finales sobre la versión actual para resolver los solapamientos detectados, mejorar la presentación física del tablero y terminar de dar claridad visual a las jugadas:

## 1. Corregir solapamiento entre la Decisión Pendiente y la Mano de Cartas (Prioridad Alta)
* **Problema:** La tarjeta flotante de decisión inferior (ej. *"Deslizarse gratis a un claro o bosque adyacente"*) queda tapada en su fila inferior por el dock desplegable de `Mano (3)`, ocultando botones.
* **Solución:**
  * Agrupar ambos bloques en un único contenedor vertical anclado al borde inferior (`flex flex-col items-center gap-2 pointer-events-none`, reactivando `pointer-events-auto` en cada tarjeta) para que la barra de decisión siempre quede empujada por encima de la mano sin superponerse jamás.
  * Compactar el texto de los botones repetitivos cuando el título ya explica la acción (ej. usar `Claro 1`, `Claro 9`, `Bosque 1-5-2-10`, `Pasar` en lugar de repetir *"Deslizarse al..."* en cada botón) y permitir hacer clic directo en los claros/bosques iluminados del mapa.

## 2. Marco Físico de Tablero + Zoom y Paneo Interactivo
* **Marco de tablero de mesa:** Envolver el mapa dentro de un marco ilustrado/biselado estilo tablero físico plegable (borde grueso en madera oscura / cartón entelado `#2c1e14` con doble filete dorado/crema y sombra interior `inset`), manteniendo el corte central sutil de pliegue de tablero para reforzar la estética de juego de mesa.
* **Zoom y Paneo (`Pan & Zoom`):**
  * Habilitar zoom suave con la rueda del mouse (y gestos *pinch* en trackpad/táctil) centrado en el cursor, además de los botones `+`, `-` y `Ajustar` ya visibles arriba a la derecha.
  * Permitir arrastrar (*pan*) el tablero con clic sostenido cuando haya zoom aplicado, con límites suaves para que el tablero nunca se pierda fuera de pantalla y doble clic para resetear a `Ajustar`.

## 3. Consistencia Visual de Piezas e Íconos
* **Color del peón del Vagabundo (`VB`):** Cambiar el badge verde de `VB` sobre el mapa a gris carbón (`#374151`) o dorado oscuro para que coincida con su chip de la barra superior y no se confunda con el verde de la Alianza del Bosque.
* **Proporción de íconos (`aspect-ratio`):** Aplicar `object-contain` con dimensiones proporcionales a las siluetas de facciones en el encabezado del lobby y en los chips superiores (`MQ`, `AL`, `VB`, `ND`) para evitar que se vean achatadas horizontalmente.
* **Escala en los claros:** Aumentar entre un `20%` y `25%` el tamaño de los slots de edificios y de los contadores de guerreros (`1 🐱`, `6 🦅`) dentro de cada claro para que se lean con claridad sin necesidad de acercar la cámara.

## 4. Transiciones y Animaciones de Jugadas (Motion)
Terminar de conectar la reproducción visual de eventos con **`motion/react`** respetando el selector `1x / 2x / Saltar` (sin bloquear el input cuando haya una decisión pendiente):
* **Movimiento (`MOVE`):** Deslizar el meeple desde el claro origen al destino en `400 ms` dibujando una flecha luminosa temporal sobre el camino.
* **Combate (`BATTLE`):** Mostrar una tarjeta compacta junto al claro en conflicto con Emboscadas, tirada de 2d4 (indicando modificadores como *Guerra de Guerrillas*) y bajas retiradas.
* **Cartas y Puntos:** Animar el vuelo de cartas fabricadas/activadas (con vista ampliada breve si es una interrupción rival como *Indignación* o *Emboscada*) y mostrar deltas flotantes (`+1 PV`, `-2 🐱`, `+1 🪵`) junto con un halo sutil en el último claro modificado.