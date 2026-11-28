import * as THREE from 'three';
import type { Azotea, Ciudad } from '../world/ciudad';

// Dónde se paran los testigos y por dónde huye el ladrón. Funciones puras para
// poder comprobar en pruebas que todo es alcanzable con el gancho.

/** Al lado del poste del anclaje, no encima. */
export function sobreAzotea(azotea: Azotea): THREE.Vector3 {
  return azotea.centro.clone().add(new THREE.Vector3(1.6, 0, 1.6));
}

export interface LugarTestigo {
  posicion: THREE.Vector3;
  /** Si el testigo espera dentro de una casa, el índice de su puerta. */
  puerta?: number;
}

/** Puerta de la casa donde espera un testigo y puerta donde hay una pista extra. */
export const PUERTA_TESTIGO = 1;
export const PUERTA_PISTA_EXTRA = 3;

/**
 * Testigos repartidos por toda la ciudad: el primero en la calle (para empezar
 * fácil), el segundo dentro de una casa y los demás en las azoteas (con el gancho).
 */
export function lugaresTestigos(ciudad: Ciudad, cantidad: number): LugarTestigo[] {
  const lugares: LugarTestigo[] = [{ posicion: ciudad.lugaresCalle[0].clone() }];
  const puerta = ciudad.puertas[PUERTA_TESTIGO];
  if (puerta) lugares.push({ posicion: puerta.interior.lugarTestigo.clone(), puerta: PUERTA_TESTIGO });
  for (const i of [2, 6, 9, 12]) {
    lugares.push({ posicion: sobreAzotea(ciudad.azoteas[i % ciudad.azoteas.length]) });
  }
  return lugares.slice(0, cantidad);
}

/** Gente de una ciudad equivocada: una en la calle y otra dentro de una casa. */
export function lugaresVecinos(ciudad: Ciudad): LugarTestigo[] {
  const lugares: LugarTestigo[] = [{ posicion: ciudad.lugaresCalle[1].clone() }];
  const puerta = ciudad.puertas[PUERTA_TESTIGO];
  if (puerta) lugares.push({ posicion: puerta.interior.lugarTestigo.clone(), puerta: PUERTA_TESTIGO });
  return lugares;
}

/** 3 azoteas encadenadas, cada una a un salto de gancho de la anterior. */
export function rutaDeHuida(ciudad: Ciudad): THREE.Vector3[] {
  const primera = ciudad.azoteas.find((a) => a.centro.distanceTo(ciudad.inicio) > 16) ?? ciudad.azoteas[0];
  const usadas = [primera];
  while (usadas.length < 3) {
    const anterior = usadas[usadas.length - 1];
    const siguiente = ciudad.azoteas
      .filter((a) => !usadas.includes(a))
      .map((a) => ({ a, d: Math.hypot(a.centro.x - anterior.centro.x, a.centro.z - anterior.centro.z) }))
      .filter(({ d }) => d > 7 && d < 20)
      .sort((x, y) => x.d - y.d)[0];
    if (!siguiente) break;
    usadas.push(siguiente.a);
  }
  return usadas.map(sobreAzotea);
}
