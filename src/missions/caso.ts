import type { Dificultad } from '../core/guardado';
import { CIUDADES } from '../data/ciudades';
import { OPERATIVOS } from '../data/operativos';
import type { Caso, Categoria, IdCiudad, Operativo, Pista, Rasgo, Testigo } from '../data/tipos';

// Lógica pura de un caso (sin 3D ni pantallas), para poder probarla a fondo.

export type Seleccion = Partial<Record<Categoria, string>>;
export type ResultadoCrimeNet = 'identificado' | 'equivocado' | 'varios' | 'ninguno';

/** Lo necesario para retomar un caso a medias. Son datos simples (JSON). */
export interface CasoGuardado {
  casoId: string;
  nivel: Dificultad;
  indiceParada: number;
  errores: number;
  identificado: boolean;
  pistas: Pista[];
  pistasAqui: Pista[];
  ciudadesVisitadas: IdCiudad[];
  escuchados: number[];
}

function barajar<T>(lista: T[], azar: () => number): T[] {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

export class EstadoCaso {
  /** Índice de la parada actual; igual a `paradas.length` cuando se llega al final. */
  indiceParada = 0;
  errores = 0;
  identificado = false;
  /** Pistas escuchadas, en orden, para la libreta. */
  readonly pistas: Pista[] = [];
  /** Pistas de la ciudad actual (testigos y objetos encontrados en las casas). */
  pistasAqui: Pista[] = [];
  readonly ciudadesVisitadas: IdCiudad[];
  private escuchados = new Set<number>();

  constructor(
    readonly caso: Caso,
    readonly nivel: Dificultad,
    private readonly azar: () => number = Math.random,
  ) {
    this.ciudadesVisitadas = [caso.paradas[0].ciudad];
  }

  get enFinal(): boolean {
    return this.indiceParada >= this.caso.paradas.length;
  }

  get ciudadActual(): IdCiudad {
    return this.enFinal ? this.caso.final : this.caso.paradas[this.indiceParada].ciudad;
  }

  /** Testigos de la ciudad actual que corresponden al nivel. */
  testigosActuales(): Testigo[] {
    if (this.enFinal) return [];
    return this.caso.paradas[this.indiceParada].testigos.filter(
      (t) => !t.nivel || t.nivel === this.nivel,
    );
  }

  /** Registra que se habló con el testigo `indice` y devuelve su pista. */
  hablarCon(indice: number): Pista {
    const pista = this.testigosActuales()[indice].pista;
    if (!this.escuchados.has(indice)) {
      this.escuchados.add(indice);
      this.pistas.push(pista);
      this.pistasAqui.push(pista);
    }
    return pista;
  }

  /**
   * Pista extra encontrada dentro de una casa: una postal que describe el lugar a
   * donde fue el ladrón, sin nombrarlo. Se anota, pero no cuenta para viajar.
   */
  pistaExtra(): Pista | null {
    if (this.enFinal) return null;
    const { texto, aprendiz } = CIUDADES[this.destinoCorrecto()].postal;
    return { texto: `Una postal del ladrón dice: «${texto}»`, aprendiz: `Una postal: «${aprendiz}»`, imagen: '💌' };
  }

  anotar(pista: Pista): void {
    if (this.pistasAqui.some((p) => p.imagen === pista.imagen && p.texto === pista.texto)) return;
    this.pistas.push(pista);
    this.pistasAqui.push(pista);
  }

  yaHablo(indice: number): boolean {
    return this.escuchados.has(indice);
  }

  /** true cuando se escucharon todos los testigos de la ciudad actual. */
  get pistasCompletas(): boolean {
    return this.testigosActuales().every((_, i) => this.escuchados.has(i));
  }

  destinoCorrecto(): IdCiudad {
    const siguiente = this.caso.paradas[this.indiceParada + 1];
    return siguiente ? siguiente.ciudad : this.caso.final;
  }

  /** 2 opciones en Aprendiz y 3 en Detective, en orden aleatorio. */
  opcionesDestino(): IdCiudad[] {
    const cantidad = this.nivel === 'aprendiz' ? 1 : 2;
    const senuelos = this.caso.paradas[this.indiceParada].senuelos.slice(0, cantidad);
    return barajar([this.destinoCorrecto(), ...senuelos], this.azar);
  }

  /** true si la ruta necesita pasar por la Crime Net antes de viajar. */
  get debeIdentificarAntesDeViajar(): boolean {
    return this.destinoCorrecto() === this.caso.final && !this.identificado;
  }

  /** Viaja si el destino es correcto; si no, suma un error y se queda. */
  elegirDestino(destino: IdCiudad): boolean {
    if (destino !== this.destinoCorrecto()) {
      this.errores++;
      return false;
    }
    this.indiceParada++;
    this.escuchados.clear();
    this.pistasAqui = [];
    this.ciudadesVisitadas.push(destino);
    return true;
  }

  guardar(): CasoGuardado {
    return {
      casoId: this.caso.id,
      nivel: this.nivel,
      indiceParada: this.indiceParada,
      errores: this.errores,
      identificado: this.identificado,
      pistas: [...this.pistas],
      pistasAqui: [...this.pistasAqui],
      ciudadesVisitadas: [...this.ciudadesVisitadas],
      escuchados: [...this.escuchados],
    };
  }

  static retomar(caso: Caso, g: CasoGuardado, azar?: () => number): EstadoCaso {
    const e = new EstadoCaso(caso, g.nivel, azar);
    e.indiceParada = Math.min(g.indiceParada, caso.paradas.length);
    e.errores = g.errores;
    e.identificado = g.identificado;
    e.pistas.push(...g.pistas);
    e.pistasAqui = [...g.pistasAqui];
    e.ciudadesVisitadas.splice(0, 1, ...g.ciudadesVisitadas);
    e.escuchados = new Set(g.escuchados);
    return e;
  }

  rasgosConocidos(): Rasgo[] {
    return this.pistas.flatMap((p) => (p.rasgo ? [p.rasgo] : []));
  }

  sospechosos(seleccion: Seleccion): Operativo[] {
    return Object.values(OPERATIVOS).filter((op) =>
      (Object.entries(seleccion) as [Categoria, string][]).every(
        ([categoria, valor]) => op.rasgos[categoria] === valor,
      ),
    );
  }

  identificar(seleccion: Seleccion): ResultadoCrimeNet {
    const quedan = this.sospechosos(seleccion);
    if (quedan.length === 0) return 'ninguno';
    if (quedan.length > 1) return 'varios';
    if (quedan[0].id !== this.caso.ladron) return 'equivocado';
    this.identificado = true;
    return 'identificado';
  }

  /** 3 estrellas sin errores; se pierde una por cada destino equivocado (mínimo 1). */
  estrellas(): number {
    return 3 - Math.min(2, this.errores);
  }
}
