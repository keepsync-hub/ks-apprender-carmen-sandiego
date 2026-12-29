import type { Dificultad } from '../core/guardado';
import { PALABRAS, type Palabra } from '../data/palabras';

// Reglas de «aprender una palabra», pensadas para que se recuerde y no solo se acierte:
// - Repaso espaciado: cada palabra vuelve después de 2, 5 y 12 turnos según su dominio.
// - Se alternan repasos y palabras nuevas, para no cansar ni olvidar.
// - Primero se preguntan las palabras que se encontraron en la calle.
// - Cada dominio pregunta distinto: con pista, sin pista y del español al inglés.
// - Acertar al primer intento sube el dominio; fallar una ya aprendida lo baja.

/** Dominio de cada palabra aprendida (1 a 3), por id. */
export type Vocabulario = Record<string, number>;

export const DOMINIO_MAXIMO = 3;

/** Turnos que se esperan antes de repasar, según el dominio (1, 2 y 3). */
const ESPERA = [0, 2, 5, 12];

/** Cuándo se practicó cada palabra. Un turno es una pregunta respondida. */
export interface Agenda {
  turno: number;
  vistas: Record<string, number>;
  /** true si la última pregunta fue un repaso: la próxima será una palabra nueva. */
  ultimaFueRepaso: boolean;
}

export function agendaInicial(): Agenda {
  return { turno: 0, vistas: {}, ultimaFueRepaso: false };
}

export interface OpcionesElegir {
  /** Las que ya salieron en este caso. */
  usadas?: string[];
  agenda?: Agenda;
  /** Palabras encontradas en la calle: se preguntan antes que otras nuevas. */
  encontradas?: string[];
}

/** La siguiente palabra para practicar. */
export function elegirPalabra(
  vocabulario: Vocabulario,
  { usadas = [], agenda = agendaInicial(), encontradas = [] }: OpcionesElegir = {},
  lista = PALABRAS,
): Palabra {
  // Cuántos turnos lleva atrasado el repaso (negativo: todavía no toca).
  const atraso = (p: Palabra) =>
    agenda.turno - (agenda.vistas[p.id] ?? -100) - ESPERA[vocabulario[p.id]];
  const vencidas = lista
    .filter((p) => vocabulario[p.id] && atraso(p) >= 0)
    .sort((a, b) => atraso(b) - atraso(a));
  const nuevas = lista.filter((p) => !vocabulario[p.id]);
  const nueva = nuevas.find((p) => encontradas.includes(p.id)) ?? nuevas[0];
  if (vencidas.length && (!nueva || !agenda.ultimaFueRepaso)) return vencidas[0];
  if (nueva) return nueva;
  // Todo aprendido y nada vencido: la de menor dominio que no haya salido en el caso.
  const disponibles = lista.filter((p) => !usadas.includes(p.id));
  return (disponibles.length ? disponibles : lista).reduce((menor, p) =>
    vocabulario[p.id] < vocabulario[menor.id] ? p : menor,
  );
}

export type Modo = 'aprender' | 'recordar' | 'decir';

/**
 * Nueva: con pista. Dominio 1: sin pista. Dominio 2 o más: del español al inglés,
 * salvo en Aprendiz, donde todavía no se espera leer en inglés.
 */
export function modoPara(dominio: number | undefined, nivel: Dificultad): Modo {
  if (!dominio) return 'aprender';
  return dominio === 1 || nivel === 'aprendiz' ? 'recordar' : 'decir';
}

/** Palabras que flotan en las calles: primero las nuevas, luego las de menor dominio. */
export function palabrasDeCalle(
  vocabulario: Vocabulario,
  cantidad: number,
  yaEncontradas: string[] = [],
  lista = PALABRAS,
): Palabra[] {
  return lista
    .filter((p) => !yaEncontradas.includes(p.id))
    .sort((a, b) => (vocabulario[a.id] ?? 0) - (vocabulario[b.id] ?? 0))
    .slice(0, cantidad);
}

/** 3 opciones en Aprendiz (con dibujo) y 4 en Detective: adivinar al azar sirve poco. */
export function cantidadOpciones(nivel: Dificultad): number {
  return nivel === 'aprendiz' ? 3 : 4;
}

/** El significado correcto y señuelos de otras palabras, mezclados. */
export function opcionesPara(
  palabra: Palabra,
  cantidad: number,
  azar: () => number = Math.random,
  lista = PALABRAS,
): Palabra[] {
  const otras = mezclar(
    lista.filter((p) => p.id !== palabra.id && p.es !== palabra.es),
    azar,
  );
  return mezclar([palabra, ...otras.slice(0, cantidad - 1)], azar);
}

function mezclar<T>(lista: T[], azar: () => number): T[] {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

/** Devuelve el vocabulario actualizado tras responder (sin modificar el original). */
export function registrarRespuesta(vocabulario: Vocabulario, id: string, alPrimerIntento: boolean): Vocabulario {
  const actual = vocabulario[id] ?? 0;
  let dominio: number;
  if (!actual) dominio = 1; // se aprende al acertar, aunque haya costado
  else if (alPrimerIntento) dominio = Math.min(DOMINIO_MAXIMO, actual + 1);
  else dominio = Math.max(1, actual - 1);
  return { ...vocabulario, [id]: dominio };
}

/** Anota en la agenda que se practicó una palabra (sin modificar la original). */
export function registrarTurno(agenda: Agenda, id: string, fueRepaso: boolean): Agenda {
  const turno = agenda.turno + 1;
  return { turno, vistas: { ...agenda.vistas, [id]: turno }, ultimaFueRepaso: fueRepaso };
}
