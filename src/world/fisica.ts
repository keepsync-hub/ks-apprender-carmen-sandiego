import * as THREE from 'three';

// Física simple para un mundo de bloques: el cuerpo de Carmen es una caja que se
// mueve eje por eje y se detiene al tocar un sólido. Predecible y fácil de ajustar.

export interface Cuerpo {
  /** Medio ancho de la caja (igual en x y en z). */
  radio: number;
  alto: number;
}

export const CUERPO: Cuerpo = { radio: 0.4, alto: 3.8 };

export interface ResultadoMovimiento {
  enSuelo: boolean;
}

function solapa(pos: THREE.Vector3, caja: THREE.Box3, cuerpo: Cuerpo): boolean {
  // Estricto (< en vez de <=) para no quedar pegada al rozar una pared.
  return (
    pos.x + cuerpo.radio > caja.min.x &&
    pos.x - cuerpo.radio < caja.max.x &&
    pos.z + cuerpo.radio > caja.min.z &&
    pos.z - cuerpo.radio < caja.max.z &&
    pos.y + cuerpo.alto > caja.min.y &&
    pos.y < caja.max.y
  );
}

/** true si un cuerpo con los pies en `pos` choca con algún sólido. */
export function hayChoque(pos: THREE.Vector3, solidos: readonly THREE.Box3[], cuerpo = CUERPO): boolean {
  return solidos.some((caja) => solapa(pos, caja, cuerpo));
}

const EJES = ['x', 'z', 'y'] as const;

/**
 * Mueve `pos` (los pies de Carmen) según `vel` durante `dt` segundos, resolviendo
 * choques contra `solidos`. Modifica `pos` y anula la componente de `vel` que choca.
 */
export function moverConColisiones(
  pos: THREE.Vector3,
  vel: THREE.Vector3,
  dt: number,
  solidos: readonly THREE.Box3[],
  cuerpo: Cuerpo = CUERPO,
): ResultadoMovimiento {
  let enSuelo = false;
  for (const eje of EJES) {
    const paso = vel[eje] * dt;
    if (paso === 0) continue;
    pos[eje] += paso;
    for (const caja of solidos) {
      if (!solapa(pos, caja, cuerpo)) continue;
      if (eje === 'y') {
        if (paso < 0) {
          pos.y = caja.max.y;
          enSuelo = true;
        } else {
          pos.y = caja.min.y - cuerpo.alto;
        }
      } else if (paso > 0) {
        pos[eje] = caja.min[eje] - cuerpo.radio;
      } else {
        pos[eje] = caja.max[eje] + cuerpo.radio;
      }
      vel[eje] = 0;
    }
  }
  return { enSuelo };
}
