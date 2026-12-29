# Carmen Sandiego: ¡Ladrona de ladrones!

Juego de fans, educativo y sin fines de lucro, para niñas y niños de 6 a 9 años.
Juegas como **Carmen Sandiego** (serie de Netflix) en un mundo 3D de bloques estilo Roblox,
sigues pistas geográficas como en el clásico de los 90 y usas sus gadgets: gancho, labial
hacker, planeador y más.

## Explora la ciudad como en Roblox

- **Calles**: Carmen camina por las calles (no solo por los techos) y sube a las azoteas
  con el gancho, también desde la calle.
- **Autos**: hay autos descapotables estacionados; con **E** (o el botón verde en el
  celular) te subes, manejas con las flechas y vuelves a apretar **E** para bajarte.
- **Casas y locales**: casas, cafés, museos, tiendas y bibliotecas con puerta. Adentro
  puede haber un testigo (el «!» sobre la puerta lo avisa) y una **lupa dorada** con una
  pista extra (una postal del ladrón que describe a dónde fue) o un dato curioso de la ciudad.
- **Aeropuerto**: al final de la calle del medio está el avión de Zack. Con todas las
  pistas, una luz amarilla lo marca; sube con **E**, elige tu vuelo en el tablero de
  **Salidas** y vuela al país que quieras. Si el ladrón no fue allá, la gente te lo dirá
  y puedes volver al avión para elegir otro destino (cada error cuesta una estrella).

## Aprende inglés jugando

Con la misma dinámica de [Aprender Jugando 3D](https://github.com/keepsync-hub/ks-apprender-3d),
cada testigo te pide una **palabra en inglés** antes de darte su pista, y el tesoro está en un
cofre cuya clave es una palabra que ya salió en el caso.

- **Palabras en la calle**: carteles con dibujo que se escuchan al pasar. Son opcionales; si
  los recoges, los testigos preguntan primero por esas palabras.
- **Repaso espaciado**: cada palabra vuelve después de 2, 5 y 12 preguntas, según su dominio
  (★ a ★★★), alternando con palabras nuevas.
- **Preguntas que cambian**: primero con pista; después sin pista; y en Detective, con más
  dominio, del español al inglés. Aprendiz elige entre 3 opciones con dibujo; Detective entre 4.
- **El error enseña**: te dice qué significa la opción que elegiste, muestra la pista y sigues.

## Aprende geografía investigando

- **Atlas de viaje** (en la libreta y, en Detective, también en el tablero de vuelos): banderas,
  comidas y lugares para resolver las pistas. En Detective el tablero ya no muestra banderas.
- Las **postales** de las casas describen el destino sin nombrarlo.
- En un destino equivocado, los vecinos cuentan qué hay en esa ciudad.

## Progreso

- **Objetivo con flecha**: siempre se ve qué hacer, hacia dónde y a cuántos metros.
- **Pasaporte**: sellos de las ciudades visitadas y palabras aprendidas; se tocan para oírlas.
- **Rango** (`src/missions/rango.ts`): sube con las mejores estrellas, el dominio de las palabras
  y los sellos. Repetir algo ya logrado no suma y el rango nunca baja. No hay rachas diarias,
  relojes ni premios al azar, a propósito.
- **Continuar**: el caso se guarda solo en el navegador y se retoma después. Se guarda uno a la
  vez: empezar otro caso reemplaza el que estaba a medias.

## Estilo visual

Estilo Roblox: piezas de plástico con *studs* en el suelo y las azoteas, personajes con cabeza
cilíndrica y la carita sonriente clásica, testigos con los colores del «noob» y una interfaz
de paneles redondeados con botones gruesos (letra Fredoka). Todo se dibuja en el navegador,
sin imágenes externas.

- Plan del proyecto: [`docs/PLAN.md`](docs/PLAN.md)
- Investigación del universo: [`docs/INVESTIGACION.md`](docs/INVESTIGACION.md)

## Desarrollo

```bash
npm install
npm run dev      # servidor local
npm run build    # verifica tipos y genera dist/
npm run preview  # prueba el build con la ruta de GitHub Pages
```

## Publicación

Cada PR compila y verifica el juego; cada merge a `main` lo publica con GitHub Actions
(`.github/workflows/deploy.yml`). Requiere, una sola vez, activar en
**Settings → Pages → Source: GitHub Actions**.

---

Carmen Sandiego es marca de sus respectivos dueños. Todo el arte, la música y el código de
este repositorio son originales.
