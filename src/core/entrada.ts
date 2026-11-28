// Entrada unificada: teclado + ratón en computadora, joystick y botones en pantalla táctil.
// El resto del juego solo lee `mover`, `saltar`, `gancho`, `usar` y `girarCamara`.

export interface Entrada {
  /** Dirección deseada: x = derecha, y = adelante. Largo entre 0 y 1. */
  mover: { x: number; y: number };
  /** true durante el cuadro en que se pidió saltar. */
  saltar: boolean;
  /** true durante el cuadro en que se pidió usar el gancho. */
  gancho: boolean;
  /** true durante el cuadro en que se pidió la acción de lo que está cerca (entrar, manejar…). */
  usar: boolean;
  /** Muestra qué hace «Usar» ahora mismo (o nada si es null). */
  mostrarAccion(accion: { texto: string; icono: string } | null): void;
  /** Manejando: oculta los botones de saltar y gancho. */
  modoAuto(activo: boolean): void;
  /** Giro de cámara acumulado desde el último cuadro (radianes). */
  girarCamara: number;
  /** Llamar al final de cada cuadro. */
  finCuadro(): void;
  activar(activa: boolean): void;
}

const TECLAS_ADELANTE = ['KeyW', 'ArrowUp'];
const TECLAS_ATRAS = ['KeyS', 'ArrowDown'];
const TECLAS_IZQUIERDA = ['KeyA', 'ArrowLeft'];
const TECLAS_DERECHA = ['KeyD', 'ArrowRight'];
const TECLAS_SALTO = ['Space'];
const TECLAS_GANCHO = ['KeyG', 'KeyF'];
const TECLAS_USAR = ['KeyE', 'Enter'];
const TECLAS_GIRO_IZQ = ['KeyQ', 'KeyZ'];
const TECLAS_GIRO_DER = ['KeyX'];

export function esTactil(): boolean {
  return matchMedia('(pointer: coarse)').matches;
}

export function crearEntrada(lienzo: HTMLCanvasElement): Entrada {
  const apretadas = new Set<string>();
  const joystick = { x: 0, y: 0 };
  let pidioSalto = false;
  let pidioGancho = false;
  let pidioUsar = false;
  let giro = 0;
  let activa = false;

  const algunaApretada = (teclas: string[]) => teclas.some((t) => apretadas.has(t));

  window.addEventListener('keydown', (e) => {
    if (!activa) return;
    if ([...TECLAS_SALTO, 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault(); // que las flechas y el espacio no desplacen la página
    }
    if (TECLAS_SALTO.includes(e.code) && !e.repeat) pidioSalto = true;
    if (TECLAS_GANCHO.includes(e.code) && !e.repeat) pidioGancho = true;
    if (TECLAS_USAR.includes(e.code) && !e.repeat) {
      e.preventDefault(); // que Enter no apriete el último botón con foco
      pidioUsar = true;
    }
    apretadas.add(e.code);
  });
  window.addEventListener('keyup', (e) => apretadas.delete(e.code));
  window.addEventListener('blur', () => apretadas.clear());

  // Arrastrar sobre la escena (ratón o dedo) gira la cámara.
  let arrastre: { id: number; x: number } | null = null;
  lienzo.addEventListener('pointerdown', (e) => {
    if (!activa) return;
    arrastre = { id: e.pointerId, x: e.clientX };
    lienzo.setPointerCapture(e.pointerId);
  });
  lienzo.addEventListener('pointermove', (e) => {
    if (!arrastre || arrastre.id !== e.pointerId) return;
    giro -= (e.clientX - arrastre.x) * 0.008;
    arrastre.x = e.clientX;
  });
  const soltar = (e: PointerEvent) => {
    if (arrastre?.id === e.pointerId) arrastre = null;
  };
  lienzo.addEventListener('pointerup', soltar);
  lienzo.addEventListener('pointercancel', soltar);

  // Controles táctiles en pantalla.
  const controles = document.createElement('div');
  controles.className = 'controles-tactiles';
  controles.hidden = true;
  const base = document.createElement('div');
  base.className = 'joystick';
  const palanca = document.createElement('div');
  palanca.className = 'palanca';
  base.append(palanca);
  const botonSalto = document.createElement('button');
  botonSalto.className = 'boton boton-salto';
  botonSalto.textContent = 'Saltar';
  const botonGancho = document.createElement('button');
  botonGancho.className = 'boton boton-gancho';
  botonGancho.textContent = 'Gancho';
  const botonUsar = document.createElement('button');
  botonUsar.className = 'boton boton-usar';
  botonUsar.hidden = true;
  const acciones = document.createElement('div');
  acciones.className = 'acciones';
  acciones.append(botonUsar, botonGancho, botonSalto);
  controles.append(base, acciones);
  document.body.append(controles);

  // En computadora, un cartel abajo dice qué hace la tecla E en este momento.
  const cartelUsar = document.createElement('div');
  cartelUsar.className = 'cartel-usar';
  cartelUsar.hidden = true;
  document.body.append(cartelUsar);
  let accionActual = '';

  let dedoJoystick: number | null = null;
  const moverPalanca = (e: PointerEvent) => {
    const caja = base.getBoundingClientRect();
    const radio = caja.width / 2;
    let dx = (e.clientX - (caja.left + radio)) / radio;
    let dy = (e.clientY - (caja.top + radio)) / radio;
    const largo = Math.hypot(dx, dy);
    if (largo > 1) {
      dx /= largo;
      dy /= largo;
    }
    joystick.x = dx;
    joystick.y = -dy;
    palanca.style.transform = `translate(${dx * radio * 0.6}px, ${dy * radio * 0.6}px)`;
  };
  base.addEventListener('pointerdown', (e) => {
    dedoJoystick = e.pointerId;
    base.setPointerCapture(e.pointerId);
    moverPalanca(e);
  });
  base.addEventListener('pointermove', (e) => {
    if (e.pointerId === dedoJoystick) moverPalanca(e);
  });
  const soltarJoystick = (e: PointerEvent) => {
    if (e.pointerId !== dedoJoystick) return;
    dedoJoystick = null;
    joystick.x = 0;
    joystick.y = 0;
    palanca.style.transform = '';
  };
  base.addEventListener('pointerup', soltarJoystick);
  base.addEventListener('pointercancel', soltarJoystick);
  botonSalto.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    pidioSalto = true;
  });
  botonGancho.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    pidioGancho = true;
  });
  botonUsar.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    pidioUsar = true;
  });
  cartelUsar.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    pidioUsar = true;
  });

  const entrada: Entrada = {
    mover: { x: 0, y: 0 },
    saltar: false,
    gancho: false,
    usar: false,
    girarCamara: 0,
    finCuadro() {
      pidioSalto = false;
      pidioGancho = false;
      pidioUsar = false;
      giro = 0;
    },
    activar(valor) {
      activa = valor;
      controles.hidden = !(valor && esTactil());
      if (!valor) {
        apretadas.clear();
        entrada.mostrarAccion(null);
      }
    },
    mostrarAccion(accion) {
      const clave = accion && activa ? `${accion.icono} ${accion.texto}` : '';
      if (clave === accionActual) return;
      accionActual = clave;
      botonUsar.hidden = !clave;
      botonUsar.textContent = accion ? `${accion.icono}\n${accion.texto}` : '';
      cartelUsar.hidden = !clave || esTactil();
      cartelUsar.replaceChildren();
      if (accion) {
        const tecla = document.createElement('kbd');
        tecla.textContent = 'E';
        cartelUsar.append(tecla, ` ${accion.icono} ${accion.texto}`);
      }
    },
    modoAuto(valor) {
      controles.classList.toggle('manejando', valor);
    },
  };

  // Se recalcula en cada lectura para combinar teclado y joystick.
  Object.defineProperties(entrada, {
    mover: {
      get() {
        if (!activa) return { x: 0, y: 0 };
        let x = joystick.x;
        let y = joystick.y;
        if (algunaApretada(TECLAS_DERECHA)) x += 1;
        if (algunaApretada(TECLAS_IZQUIERDA)) x -= 1;
        if (algunaApretada(TECLAS_ADELANTE)) y += 1;
        if (algunaApretada(TECLAS_ATRAS)) y -= 1;
        const largo = Math.hypot(x, y);
        return largo > 1 ? { x: x / largo, y: y / largo } : { x, y };
      },
    },
    saltar: { get: () => activa && pidioSalto },
    gancho: { get: () => activa && pidioGancho },
    usar: { get: () => activa && pidioUsar },
    girarCamara: {
      get() {
        let g = giro;
        if (algunaApretada(TECLAS_GIRO_IZQ)) g += 0.04;
        if (algunaApretada(TECLAS_GIRO_DER)) g -= 0.04;
        return activa ? g : 0;
      },
    },
  });

  return entrada;
}
