import * as THREE from 'three';
import { elemento } from './pantallas';

// Objetivo actual con una flecha que apunta hacia él: se aprende buscando pistas y
// respondiendo, no perdiéndose por la ciudad.

export interface Objetivo {
  texto: string;
  punto: THREE.Vector3;
}

export interface Hud {
  actualizar(objetivo: Objetivo | null, carmen: THREE.Vector3, camara: THREE.Camera): void;
  /** Cartel breve al encontrar una palabra en la calle (no detiene el juego). */
  mostrarPalabra(emoji: string, en: string, es: string): void;
  quitar(): void;
}

const frente = new THREE.Vector3();

/** Ángulo de la flecha en radianes: 0 es adelante de la cámara y crece a la derecha. */
export function anguloHacia(desde: THREE.Vector3, hasta: THREE.Vector3, adelante: THREE.Vector3): number {
  const dx = hasta.x - desde.x;
  const dz = hasta.z - desde.z;
  return Math.atan2(dz * adelante.x - dx * adelante.z, dx * adelante.x + dz * adelante.z);
}

export function crearHud(): Hud {
  const caja = elemento('div', 'hud-objetivo');
  const flecha = elemento('span', 'hud-flecha', '⬆');
  const texto = elemento('span', '');
  const distancia = elemento('small', '');
  caja.append(flecha, texto, distancia);
  document.body.append(caja);
  let toast: HTMLElement | null = null;
  let temporizador = 0;

  return {
    actualizar(objetivo, carmen, camara) {
      caja.hidden = !objetivo;
      if (!objetivo) return;
      camara.getWorldDirection(frente);
      flecha.style.transform = `rotate(${anguloHacia(carmen, objetivo.punto, frente)}rad)`;
      const metros = Math.round(Math.hypot(objetivo.punto.x - carmen.x, objetivo.punto.z - carmen.z));
      if (texto.textContent !== objetivo.texto) texto.textContent = objetivo.texto;
      distancia.textContent = `${metros} m`;
    },
    mostrarPalabra(emoji, en, es) {
      toast?.remove();
      window.clearTimeout(temporizador);
      toast = elemento('div', 'toast-palabra');
      toast.append(elemento('span', 'palabra-emoji', emoji), elemento('strong', '', en), elemento('span', '', `= ${es}`));
      document.body.append(toast);
      temporizador = window.setTimeout(() => toast?.remove(), 3500);
    },
    quitar() {
      caja.remove();
      toast?.remove();
      window.clearTimeout(temporizador);
    },
  };
}
