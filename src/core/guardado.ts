import type { IdCiudad } from '../data/tipos';
import type { CasoGuardado } from '../missions/caso';
import { agendaInicial, type Agenda } from '../missions/palabras';

// Progreso guardado solo en este dispositivo. Sin cuentas ni servidores.

export type Dificultad = 'aprendiz' | 'detective';

export interface Ajustes {
  voz: boolean;
  sonido: boolean;
  /** Líneas de TV antigua sobre la pantalla. */
  efectoTv: boolean;
}

export interface Progreso {
  dificultad: Dificultad | null;
  ajustes: Ajustes;
  /** Ids de los casos resueltos (sin repetir). */
  casosResueltos: string[];
  /** Mejor cantidad de estrellas por caso. */
  estrellas: Record<string, number>;
  /** Palabras en inglés aprendidas y su dominio (1 a 3), por id. */
  palabras: Record<string, number>;
  /** Cuándo toca repasar cada palabra. */
  agenda: Agenda;
  /** Ciudades visitadas (también las equivocadas): sellos del pasaporte. */
  sellos: IdCiudad[];
  /** Caso a medias para continuar, con las palabras que ya salieron. */
  casoActual: { estado: CasoGuardado; palabras: string[]; encontradas: string[] } | null;
  /** El rango nunca baja, aunque se olvide una palabra. */
  puntosMaximos: number;
}

const CLAVE = 'carmen-progreso-v1';

function ajustesIniciales(): Ajustes {
  // Las líneas de TV no calzan con el estilo Roblox: quedan apagadas salvo que se activen.
  return { voz: true, sonido: true, efectoTv: false };
}

export function cargarProgreso(): Progreso {
  const inicial: Progreso = {
    dificultad: null,
    ajustes: ajustesIniciales(),
    casosResueltos: [],
    estrellas: {},
    palabras: {},
    agenda: agendaInicial(),
    sellos: [],
    casoActual: null,
    puntosMaximos: 0,
  };
  try {
    const guardado = localStorage.getItem(CLAVE);
    if (guardado) {
      const datos = JSON.parse(guardado) as Partial<Progreso>;
      return {
        ...inicial,
        ...datos,
        ajustes: { ...inicial.ajustes, ...datos.ajustes },
      };
    }
  } catch {
    // Sin almacenamiento (modo privado) o datos dañados: se juega igual, sin guardar.
  }
  return inicial;
}

export function guardarProgreso(progreso: Progreso): void {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(progreso));
  } catch {
    // Ignorar: el juego funciona sin guardar.
  }
}
