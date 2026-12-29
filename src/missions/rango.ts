import type { Progreso } from '../core/guardado';

// El rango sube por lo que se aprende y se explora, no por repetir: los puntos salen
// de las mejores estrellas, el dominio de las palabras y los sellos del pasaporte.
// Repetir algo ya logrado no suma, así que no hay nada que «farmear».

export const RANGOS = [
  { nombre: 'Novata', puntos: 0 },
  { nombre: 'Exploradora', puntos: 40 },
  { nombre: 'Investigadora', puntos: 110 },
  { nombre: 'Agente especial', puntos: 220 },
  { nombre: 'Detective estrella', puntos: 360 },
];

export function calcularPuntos(p: Pick<Progreso, 'estrellas' | 'palabras' | 'sellos'>): number {
  const suma = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);
  return suma(p.estrellas) * 10 + suma(p.palabras) * 5 + p.sellos.length * 5;
}

export function rango(puntos: number): string {
  return RANGOS.filter((r) => puntos >= r.puntos).at(-1)!.nombre;
}

/** Avance (0 a 1) hacia el siguiente rango y cuánto falta; null si ya es el último. */
export function siguienteRango(puntos: number): { nombre: string; faltan: number; avance: number } | null {
  const i = RANGOS.findIndex((r) => puntos < r.puntos);
  if (i < 0) return null;
  const desde = RANGOS[i - 1].puntos;
  const { nombre, puntos: hasta } = RANGOS[i];
  return { nombre, faltan: hasta - puntos, avance: (puntos - desde) / (hasta - desde) };
}
