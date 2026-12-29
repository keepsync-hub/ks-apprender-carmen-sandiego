import { describe, expect, it } from 'vitest';
import type { Dificultad } from '../core/guardado';
import { CASOS, CASO_GATO_DE_LA_SUERTE, CASO_PIEDRAS_DE_RIO } from '../data/casos';
import { CIUDADES } from '../data/ciudades';
import type { Caso } from '../data/tipos';
import { OPERATIVOS } from '../data/operativos';
import type { Seleccion } from './caso';
import { EstadoCaso } from './caso';
import { PALABRAS } from '../data/palabras';
import { calcularPuntos, rango, RANGOS, siguienteRango } from './rango';

const fijo = () => 0; // barajado predecible

/** Juega el caso completo escuchando a todos y eligiendo bien. */
function jugarPerfecto(nivel: Dificultad, caso: Caso = CASO_GATO_DE_LA_SUERTE): EstadoCaso {
  const estado = new EstadoCaso(caso, nivel, fijo);
  while (!estado.enFinal) {
    estado.testigosActuales().forEach((_, i) => estado.hablarCon(i));
    if (estado.debeIdentificarAntesDeViajar) {
      const seleccion: Seleccion = {};
      for (const r of estado.rasgosConocidos()) seleccion[r.categoria] = r.valor;
      expect(estado.identificar(seleccion)).toBe('identificado');
    }
    expect(estado.elegirDestino(estado.destinoCorrecto())).toBe(true);
  }
  return estado;
}

describe('EstadoCaso', () => {
  it.each(['aprendiz', 'detective'] as const)(
    'en %s, las pistas alcanzan para identificar al ladrón y llegar al final',
    (nivel) => {
      const estado = jugarPerfecto(nivel);
      expect(estado.ciudadActual).toBe('buenos-aires');
      expect(estado.estrellas()).toBe(3);
      expect(estado.ciudadesVisitadas).toEqual(['san-francisco', 'ciudad-de-mexico', 'buenos-aires']);
    },
  );

  it('Aprendiz ve 3 testigos por ciudad y 2 destinos; Detective 3 testigos y 3 destinos', () => {
    const a = new EstadoCaso(CASO_GATO_DE_LA_SUERTE, 'aprendiz', fijo);
    const d = new EstadoCaso(CASO_GATO_DE_LA_SUERTE, 'detective', fijo);
    expect(a.testigosActuales()).toHaveLength(3);
    expect(d.testigosActuales()).toHaveLength(3);
    expect(a.opcionesDestino()).toHaveLength(2);
    expect(d.opcionesDestino()).toHaveLength(3);
    expect(d.opcionesDestino()).toContain('ciudad-de-mexico');
  });

  it('un destino equivocado no avanza y cuesta una estrella (mínimo 1)', () => {
    const e = new EstadoCaso(CASO_GATO_DE_LA_SUERTE, 'detective', fijo);
    expect(e.elegirDestino('tokio')).toBe(false);
    expect(e.ciudadActual).toBe('san-francisco');
    expect(e.estrellas()).toBe(2);
    e.elegirDestino('lima');
    e.elegirDestino('tokio');
    expect(e.estrellas()).toBe(1);
  });

  it('las pistas completas se reinician al cambiar de ciudad', () => {
    const e = new EstadoCaso(CASO_GATO_DE_LA_SUERTE, 'aprendiz', fijo);
    e.testigosActuales().forEach((_, i) => e.hablarCon(i));
    expect(e.pistasCompletas).toBe(true);
    e.elegirDestino('ciudad-de-mexico');
    expect(e.pistasCompletas).toBe(false);
  });

  it('hablar dos veces con el mismo testigo no duplica la pista', () => {
    const e = new EstadoCaso(CASO_GATO_DE_LA_SUERTE, 'aprendiz', fijo);
    e.hablarCon(0);
    e.hablarCon(0);
    expect(e.pistas).toHaveLength(1);
  });

  it('Crime Net: «trepar» solo deja a dos; con ropa gris queda Le Chèvre', () => {
    const e = new EstadoCaso(CASO_GATO_DE_LA_SUERTE, 'detective', fijo);
    expect(e.identificar({ pasatiempo: 'trepar' })).toBe('varios');
    expect(e.identificar({ pasatiempo: 'excavar' })).toBe('equivocado');
    expect(e.identificar({ pasatiempo: 'excavar', ropa: 'gris' })).toBe('ninguno');
    expect(e.identificado).toBe(false);
    expect(e.identificar({ pasatiempo: 'trepar', ropa: 'gris' })).toBe('identificado');
    expect(e.identificado).toBe(true);
  });

  it('pide la Crime Net solo antes de viajar al final', () => {
    const e = new EstadoCaso(CASO_GATO_DE_LA_SUERTE, 'aprendiz', fijo);
    expect(e.debeIdentificarAntesDeViajar).toBe(false);
    e.elegirDestino('ciudad-de-mexico');
    expect(e.debeIdentificarAntesDeViajar).toBe(true);
  });
});

describe.each(CASOS.map((c) => [c.id, c] as const))('caso %s', (_, caso) => {
  it.each(['aprendiz', 'detective'] as const)('en %s se puede resolver con sus pistas', (nivel) => {
    const estado = jugarPerfecto(nivel, caso);
    expect(estado.ciudadActual).toBe(caso.final);
    expect(estado.identificado).toBe(true);
  });

  it('Detective recibe dos pistas del ladrón y una de ellas sola deja varios sospechosos', () => {
    const e = new EstadoCaso(caso, 'detective', fijo);
    const rasgos = caso.paradas.flatMap((p) =>
      p.testigos.filter((t) => t.nivel !== 'aprendiz' && t.pista.rasgo).map((t) => t.pista.rasgo!),
    );
    expect(rasgos).toHaveLength(2);
    const resultados = rasgos.map((r) => e.identificar({ [r.categoria]: r.valor }));
    expect(resultados).toContain('varios');
  });

  it('cada ciudad tiene una computadora de V.I.L.E. para hackear', () => {
    for (const parada of caso.paradas) {
      expect(parada.testigos.some((t) => t.tipo === 'computadora')).toBe(true);
    }
  });
});

describe('Crime Net del caso de Río', () => {
  it('«ropa café» deja a El Topo y Neal; con «excavar» queda El Topo', () => {
    const e = new EstadoCaso(CASO_PIEDRAS_DE_RIO, 'detective', fijo);
    expect(e.sospechosos({ ropa: 'café' }).map((o) => o.id).sort()).toEqual(['el-topo', 'neal']);
    expect(e.identificar({ ropa: 'café', pasatiempo: 'excavar' })).toBe('identificado');
  });
});

describe('rango', () => {
  it('sube con los puntos y avisa cuánto falta', () => {
    expect(rango(0)).toBe('Novata');
    expect(rango(40)).toBe('Exploradora');
    expect(rango(9999)).toBe('Detective estrella');
    expect(siguienteRango(20)).toEqual({ nombre: 'Exploradora', faltan: 20, avance: 0.5 });
    expect(siguienteRango(9999)).toBeNull();
  });

  it('el rango más alto se alcanza con el contenido que existe', () => {
    const maximo = calcularPuntos({
      estrellas: Object.fromEntries(CASOS.map((c) => [c.id, 3])),
      palabras: Object.fromEntries(PALABRAS.map((p) => [p.id, 3])),
      sellos: Object.keys(CIUDADES) as (keyof typeof CIUDADES)[],
    });
    expect(maximo).toBeGreaterThanOrEqual(RANGOS.at(-1)!.puntos);
  });
});

describe('continuar un caso', () => {
  it('guardar y retomar (pasando por JSON) conserva todo', () => {
    const e = new EstadoCaso(CASO_GATO_DE_LA_SUERTE, 'detective', fijo);
    e.hablarCon(0);
    e.elegirDestino('lima');
    e.elegirDestino('ciudad-de-mexico');
    e.hablarCon(1);
    const copia = EstadoCaso.retomar(CASO_GATO_DE_LA_SUERTE, JSON.parse(JSON.stringify(e.guardar())));
    expect(copia.guardar()).toEqual(e.guardar());
    expect(copia.ciudadActual).toBe('ciudad-de-mexico');
    expect(copia.yaHablo(1)).toBe(true);
    expect(copia.estrellas()).toBe(2);
  });
});

describe('postales y atlas', () => {
  it.each(Object.values(CIUDADES).map((c) => [c.id, c] as const))('%s: la postal no nombra el lugar', (_, c) => {
    for (const texto of [c.postal.texto, c.postal.aprendiz]) {
      expect(texto).not.toContain(c.nombre);
      expect(texto).not.toContain(c.pais);
    }
    expect(c.atlas.length).toBeGreaterThanOrEqual(3);
  });
});

describe('datos de los casos', () => {
  it.each(CASOS.map((c) => [c.id, c] as const))('%s usa ciudades y banderas que existen', (_, caso) => {
    expect(OPERATIVOS[caso.ladron]).toBeDefined();
    expect(CIUDADES[caso.final]).toBeDefined();
    for (const parada of caso.paradas) {
      expect(CIUDADES[parada.ciudad]).toBeDefined();
      for (const s of parada.senuelos) expect(CIUDADES[s]).toBeDefined();
      for (const t of parada.testigos) {
        const bandera = t.pista.imagen.match(/^bandera:(.+)$/);
        if (bandera) expect(CIUDADES[bandera[1] as keyof typeof CIUDADES]).toBeDefined();
        if (t.pista.rasgo) {
          // Una pista sobre el ladrón debe describirlo a él.
          expect(OPERATIVOS[caso.ladron].rasgos[t.pista.rasgo.categoria]).toBe(t.pista.rasgo.valor);
        }
        expect(t.pista.aprendiz.split(' ').length).toBeLessThanOrEqual(8);
      }
    }
  });

  it('la postal de una casa describe el destino y se anota una sola vez', () => {
    const e = new EstadoCaso(CASO_GATO_DE_LA_SUERTE, 'detective', fijo);
    const postal = e.pistaExtra()!;
    expect(postal.texto).toContain(CIUDADES[e.destinoCorrecto()].postal.texto);
    e.anotar(postal);
    e.anotar(postal);
    expect(e.pistas).toHaveLength(1);
    expect(e.pistasCompletas).toBe(false);
    e.testigosActuales().forEach((_, i) => e.hablarCon(i));
    e.elegirDestino(e.destinoCorrecto());
    expect(e.pistasAqui).toHaveLength(0);
  });
});
