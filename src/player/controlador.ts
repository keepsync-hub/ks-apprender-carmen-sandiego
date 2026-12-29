import * as THREE from 'three';
import type { Entrada } from '../core/entrada';
import type { Gancho } from '../gadgets/gancho';
import type { Auto } from '../world/auto';
import { hayChoque, moverConColisiones, tramoLibre } from '../world/fisica';
import type { Carmen } from './carmen';

// Controlador en tercera persona al estilo Roblox: la cámara sigue a Carmen desde
// atrás y "adelante" siempre es hacia donde mira la cámara. Carmen camina por las
// calles, sube a las azoteas con el gancho y maneja autos.

const VELOCIDAD = 8;
const IMPULSO_SALTO = 12.5;
const GRAVEDAD = 32;
const DISTANCIA_CAMARA = 10;
const ALTURA_CAMARA = 5;
/** Dentro de una casa la cámara se acerca para no quedar lejos de las paredes. */
const DISTANCIA_CAMARA_ADENTRO = 6.5;
const ALTURA_CAMARA_ADENTRO = 3.6;
/** Manejando, la cámara va más atrás y se acomoda sola detrás del auto. */
const DISTANCIA_CAMARA_AUTO = 13;
const ALTURA_CAMARA_AUTO = 6;
/** Más abajo que esto se considera que cayó fuera del mundo. */
const PISO_MINIMO = -10;
/** Tiempo extra para saltar justo después de salir de un borde (más amable). */
const TOLERANCIA_SALTO = 0.12;

export interface Controlador {
  posicion: THREE.Vector3;
  actualizar(dt: number, tiempo: number): void;
  /** Se llama si Carmen cae fuera del mundo y vuelve al último suelo firme. */
  alCaer: (() => void) | null;
  alSaltar: (() => void) | null;
  /**
   * Lleva a Carmen a otro lugar (por ejemplo, al llegar a una ciudad nueva o al
   * cruzar una puerta). `adentro` acerca la cámara para los interiores.
   */
  teletransportar(destino: THREE.Vector3, adentro?: boolean, mirarHacia?: THREE.Vector3): void;
  /** El auto que Carmen maneja, o null si va a pie. */
  readonly auto: Auto | null;
  subirAuto(auto: Auto): void;
  /** Baja a Carmen junto al auto (por el lado que esté libre). */
  bajarAuto(): void;
}

export function crearControlador(
  carmen: Carmen,
  camara: THREE.PerspectiveCamera,
  entrada: Entrada,
  gancho: Gancho,
  solidos: readonly THREE.Box3[],
  inicio: THREE.Vector3,
): Controlador {
  const posicion = inicio.clone();
  const velocidad = new THREE.Vector3();
  const ultimoSuelo = inicio.clone();
  let anguloCamara = Math.PI / 4;
  let tiempoEnAire = 0;
  let adentro = false;
  let auto: Auto | null = null;
  const focoCamara = new THREE.Vector3();
  const cabeza = new THREE.Vector3();

  const adelante = new THREE.Vector3();
  const derecha = new THREE.Vector3();
  const deseado = new THREE.Vector3();

  // Al empezar, Carmen mira hacia adelante (de espaldas a la cámara).
  carmen.modelo.rotation.y = Math.atan2(-Math.sin(anguloCamara), -Math.cos(anguloCamara));

  function colocarCamara(dt: number, distancia: number, altura: number): void {
    focoCamara.lerp(posicion, focoCamara.lengthSq() === 0 ? 1 : Math.min(1, dt * 8));
    camara.position.set(
      focoCamara.x - adelante.x * distancia,
      focoCamara.y + altura,
      focoCamara.z - adelante.z * distancia,
    );
    if (!adentro) {
      // Si hay un edificio entremedio, la cámara se acerca. Autos y postes no cuentan.
      cabeza.set(focoCamara.x, focoCamara.y + 3.2, focoCamara.z);
      const muros = solidos.filter((c) => c.max.y - c.min.y > 2.5 && c.max.x - c.min.x > 1);
      const libre = tramoLibre(cabeza, camara.position, muros);
      if (libre < 1) camara.position.lerpVectors(cabeza, camara.position, Math.max(0.15, libre - 0.06));
    }
    camara.lookAt(focoCamara.x, focoCamara.y + 2.5, focoCamara.z);
  }

  /** Maneja el auto: adelante/atrás acelera, izquierda/derecha dobla. */
  function manejar(dt: number, tiempo: number, a: Auto): void {
    const { x, y } = entrada.mover;
    const otros = solidos.filter((c) => c !== a.caja);
    a.manejar(dt, y, x, otros);
    a.asiento(posicion);
    carmen.modelo.position.copy(posicion);
    carmen.modelo.rotation.y = a.rumbo;
    carmen.animar(tiempo, 0);

    // La cámara se acomoda sola detrás del auto; arrastrar todavía permite mirar.
    anguloCamara += entrada.girarCamara;
    const detras = a.rumbo + Math.PI;
    let diferencia = detras - anguloCamara;
    diferencia = Math.atan2(Math.sin(diferencia), Math.cos(diferencia));
    if (Math.abs(a.rapidez) > 1) anguloCamara += diferencia * Math.min(1, dt * 2.5);
    adelante.set(-Math.sin(anguloCamara), 0, -Math.cos(anguloCamara));
    colocarCamara(dt, DISTANCIA_CAMARA_AUTO, ALTURA_CAMARA_AUTO);
  }

  const controlador: Controlador = {
    posicion,
    alCaer: null,
    alSaltar: null,
    get auto() {
      return auto;
    },
    teletransportar(destino, estaAdentro = false, mirarHacia) {
      if (auto) controlador.bajarAuto();
      adentro = estaAdentro;
      posicion.copy(destino);
      ultimoSuelo.copy(destino);
      velocidad.set(0, 0, 0);
      tiempoEnAire = 0;
      gancho.soltar();
      if (mirarHacia) {
        // La cámara queda detrás de Carmen, mirando hacia `mirarHacia`.
        anguloCamara = Math.atan2(destino.x - mirarHacia.x, destino.z - mirarHacia.z);
        carmen.modelo.rotation.y = anguloCamara + Math.PI;
      }
      focoCamara.set(0, 0, 0); // la cámara salta directo, sin deslizarse por la ciudad
      carmen.modelo.position.copy(destino);
      adelante.set(-Math.sin(anguloCamara), 0, -Math.cos(anguloCamara));
      if (adentro) colocarCamara(1, DISTANCIA_CAMARA_ADENTRO, ALTURA_CAMARA_ADENTRO);
      else colocarCamara(1, DISTANCIA_CAMARA, ALTURA_CAMARA);
    },
    subirAuto(nuevo) {
      gancho.soltar();
      auto = nuevo;
      velocidad.set(0, 0, 0);
      anguloCamara = nuevo.rumbo + Math.PI;
    },
    bajarAuto() {
      const a = auto;
      if (!a) return;
      a.detener();
      auto = null;
      // Probar a la izquierda, a la derecha, atrás y adelante; si no, sobre el auto.
      const lados: [number, number][] = [[2.6, 0], [-2.6, 0], [0, -3.8], [0, 3.8]];
      const salida = new THREE.Vector3();
      const centro = a.modelo.position;
      let libre = false;
      for (const [lx, lz] of lados) {
        salida.set(
          centro.x + lx * Math.cos(a.rumbo) + lz * Math.sin(a.rumbo),
          centro.y,
          centro.z - lx * Math.sin(a.rumbo) + lz * Math.cos(a.rumbo),
        );
        if (!hayChoque(salida, solidos)) {
          libre = true;
          break;
        }
      }
      if (!libre) salida.set(centro.x, centro.y + 2.1, centro.z);
      posicion.copy(salida);
      ultimoSuelo.copy(salida);
      carmen.modelo.position.copy(salida);
    },
    actualizar(dt, tiempo) {
      dt = Math.min(dt, 1 / 30); // evita atravesar paredes si el cuadro se atrasa

      if (auto) {
        manejar(dt, tiempo, auto);
        return;
      }

      anguloCamara += entrada.girarCamara;
      adelante.set(-Math.sin(anguloCamara), 0, -Math.cos(anguloCamara));
      derecha.set(-adelante.z, 0, adelante.x);

      const { x, y } = entrada.mover;
      deseado.copy(adelante).multiplyScalar(y).addScaledVector(derecha, x);

      // Mientras el gancho tira, él decide la velocidad (sin caminar ni gravedad).
      const tirando = gancho.actualizar(dt, posicion, velocidad, adelante, entrada.gancho);
      if (!tirando) {
        velocidad.x = deseado.x * VELOCIDAD;
        velocidad.z = deseado.z * VELOCIDAD;
        if (entrada.saltar && tiempoEnAire < TOLERANCIA_SALTO) {
          velocidad.y = IMPULSO_SALTO;
          tiempoEnAire = TOLERANCIA_SALTO;
          controlador.alSaltar?.();
        }
        velocidad.y -= GRAVEDAD * dt;
      }

      const { enSuelo } = moverConColisiones(posicion, velocidad, dt, solidos);
      tiempoEnAire = enSuelo ? 0 : tiempoEnAire + dt;

      if (enSuelo) ultimoSuelo.copy(posicion);
      if (posicion.y < PISO_MINIMO) {
        // Cayó fuera del mundo: sin castigo, vuelve al último suelo firme.
        posicion.copy(ultimoSuelo);
        velocidad.set(0, 0, 0);
        gancho.soltar();
        controlador.alCaer?.();
      }

      // Carmen gira suavemente hacia donde camina (o hacia donde la tira el gancho).
      const rapidez = Math.hypot(x, y);
      const volando = gancho.activo && Math.hypot(velocidad.x, velocidad.z) > 0.1;
      if (rapidez > 0.1 || volando) {
        const objetivo = volando
          ? Math.atan2(velocidad.x, velocidad.z)
          : Math.atan2(deseado.x, deseado.z);
        let diferencia = objetivo - carmen.modelo.rotation.y;
        diferencia = Math.atan2(Math.sin(diferencia), Math.cos(diferencia));
        carmen.modelo.rotation.y += diferencia * Math.min(1, dt * 12);
      }
      carmen.modelo.position.copy(posicion);
      carmen.animar(tiempo, enSuelo ? rapidez : 0.3, gancho.activo);

      // Cámara detrás y arriba, siguiendo con suavidad.
      if (adentro) colocarCamara(dt, DISTANCIA_CAMARA_ADENTRO, ALTURA_CAMARA_ADENTRO);
      else colocarCamara(dt, DISTANCIA_CAMARA, ALTURA_CAMARA);
    },
  };
  return controlador;
}
