import { describe, expect, it } from 'vitest';
import { PALABRAS } from '../data/palabras';
import {
  agendaInicial,
  cantidadOpciones,
  elegirPalabra,
  modoPara,
  opcionesPara,
  palabrasDeCalle,
  registrarRespuesta,
  registrarTurno,
  type Vocabulario,
} from './palabras';

describe('palabras', () => {
  it('no repite ids ni significados, y ninguna pista dice la respuesta', () => {
    expect(new Set(PALABRAS.map((p) => p.id)).size).toBe(PALABRAS.length);
    expect(new Set(PALABRAS.map((p) => p.es)).size).toBe(PALABRAS.length);
    for (const p of PALABRAS) expect(p.pista.toLowerCase()).not.toContain(p.es);
  });

  it('enseña primero las palabras nuevas, en orden', () => {
    expect(elegirPalabra({}).id).toBe(PALABRAS[0].id);
    const agenda = registrarTurno(agendaInicial(), PALABRAS[0].id, false);
    expect(elegirPalabra({ [PALABRAS[0].id]: 1 }, { agenda }).id).toBe(PALABRAS[1].id);
  });

  it('repasa antes de enseñar las 24: alterna repasos y palabras nuevas', () => {
    let vocabulario: Vocabulario = {};
    let agenda = agendaInicial();
    const vistas: string[] = [];
    for (let i = 0; i < 12; i++) {
      const p = elegirPalabra(vocabulario, { agenda });
      agenda = registrarTurno(agenda, p.id, Boolean(vocabulario[p.id]));
      vocabulario = registrarRespuesta(vocabulario, p.id, true);
      expect(vistas.at(-1)).not.toBe(p.id);
      vistas.push(p.id);
    }
    const distintas = new Set(vistas).size;
    expect(distintas).toBeLessThan(12); // hubo repasos
    expect(distintas).toBeGreaterThanOrEqual(6); // y también palabras nuevas
  });

  it('pregunta primero lo que se encontró en la calle', () => {
    expect(elegirPalabra({}, { encontradas: ['tree'] }).id).toBe('tree');
  });

  it('las palabras de la calle no repiten las ya encontradas', () => {
    const calle = palabrasDeCalle({ [PALABRAS[0].id]: 1 }, 4, [PALABRAS[1].id]).map((p) => p.id);
    expect(calle).toEqual(PALABRAS.slice(2, 6).map((p) => p.id));
  });

  it('pregunta distinto según el dominio, y Aprendiz nunca lee opciones en inglés', () => {
    expect(modoPara(undefined, 'detective')).toBe('aprender');
    expect(modoPara(1, 'detective')).toBe('recordar');
    expect(modoPara(2, 'detective')).toBe('decir');
    expect(modoPara(3, 'aprendiz')).toBe('recordar');
  });

  it('con todo aprendido, repasa la de menor dominio', () => {
    const vocabulario = Object.fromEntries(PALABRAS.map((p) => [p.id, 3]));
    vocabulario[PALABRAS[5].id] = 1;
    expect(elegirPalabra(vocabulario).id).toBe(PALABRAS[5].id);
  });

  it('ofrece la respuesta correcta y señuelos distintos', () => {
    for (const nivel of ['aprendiz', 'detective'] as const) {
      const cantidad = cantidadOpciones(nivel);
      const opciones = opcionesPara(PALABRAS[3], cantidad);
      expect(opciones).toHaveLength(cantidad);
      expect(opciones).toContain(PALABRAS[3]);
      expect(new Set(opciones.map((o) => o.es)).size).toBe(cantidad);
    }
  });

  it('sube el dominio al acertar al primer intento y lo baja al fallar', () => {
    let v = registrarRespuesta({}, 'cat', false);
    expect(v.cat).toBe(1);
    v = registrarRespuesta(v, 'cat', true);
    v = registrarRespuesta(v, 'cat', true);
    v = registrarRespuesta(v, 'cat', true);
    expect(v.cat).toBe(3);
    v = registrarRespuesta(v, 'cat', false);
    expect(v.cat).toBe(2);
  });
});
