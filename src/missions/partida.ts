import * as THREE from 'three';
import { esTactil } from '../core/entrada';
import type { Dificultad } from '../core/guardado';
import { sonar } from '../core/sonido';
import { CIUDADES } from '../data/ciudades';
import { OPERATIVOS } from '../data/operativos';
import type { Caso, IdCiudad } from '../data/tipos';
import { largoSegunNivel } from '../gadgets/labial';
import { crearComputadora } from '../npc/computadora';
import { crearMarca, crearPersonaje, type Personaje } from '../npc/personaje';
import { mostrarLibreta, mostrarResultado } from '../ui/caso-ui';
import { mostrarCrimeNet } from '../ui/crimenet';
import { mostrarHackeo } from '../ui/hackeo';
import { mostrarVuelo } from '../ui/mapa';
import { mostrarPalabra, type OpcionesPalabra } from '../ui/palabra-ui';
import { PALABRAS_POR_ID, type Palabra } from '../data/palabras';
import { hablarFrases } from '../core/voz';
import { avisoPlayer, dialogo, elemento, limpiar, type Linea } from '../ui/pantallas';
import { mostrarAtlas } from '../ui/atlas';
import { crearHud, type Objetivo } from '../ui/hud';
import { mostrarVuelos } from '../ui/vuelos';
import type { Auto } from '../world/auto';
import { crearCiudad, semillaDe, type Ciudad } from '../world/ciudad';
import { crearFicha, type Ficha } from '../world/fichas';
import { NOMBRES_INTERIOR } from '../world/interior';
import { EstadoCaso, type CasoGuardado } from './caso';
import { lugaresTestigos, lugaresVecinos, PUERTA_PISTA_EXTRA, rutaDeHuida, type LugarTestigo } from './lugares';
import { elegirPalabra, modoPara, palabrasDeCalle, type Agenda, type Vocabulario } from './palabras';
import { rango } from './rango';

// Orquesta un caso completo: carga cada ciudad, ubica testigos en la calle, dentro
// de las casas y en las azoteas, maneja las puertas, los autos y el aeropuerto, y
// encadena Crime Net, vuelos (también a países equivocados) y la persecución final.

/** Lo que la partida necesita del resto del juego. */
export interface Mundo {
  escena: THREE.Scene;
  camara: THREE.PerspectiveCamera;
  /** Pies de Carmen (se lee cada cuadro). */
  posicionCarmen: THREE.Vector3;
  /** Reemplaza la ciudad visible (colisiones, anclajes y cielo) y lleva a Carmen al inicio. */
  cambiarCiudad(ciudad: Ciudad, cielo: number): void;
  /** true detiene a Carmen mientras hay una pantalla encima (diálogo, mapa…). */
  bloquear(bloqueado: boolean): void;
  nivel: () => Dificultad;
  /** Se llama al resolver el caso con las estrellas; devuelve los puntos antes y después. */
  alResolver(casoId: string, estrellas: number): { antes: number; despues: number };
  /** Palabras en inglés aprendidas, con su dominio. */
  vocabulario(): Vocabulario;
  agenda(): Agenda;
  /** Sella el pasaporte al llegar a una ciudad. */
  sellar(ciudad: IdCiudad): void;
  /** Guarda el caso a medias para poder continuarlo otro día. */
  guardarCaso(avance: AvanceCaso): void;
  /** Al terminar un caso: vuelve a la lista de casos. */
  alElegirOtro(): void;
  /** Guarda la respuesta a «aprende una palabra». */
  alResponderPalabra(id: string, alPrimerIntento: boolean): void;
  alSalir(): void;
  /** Lleva a Carmen a otro punto (al cruzar una puerta); `adentro` acerca la cámara. */
  teletransportar(destino: THREE.Vector3, adentro: boolean, mirarHacia?: THREE.Vector3): void;
  /** El auto que maneja Carmen, o null. */
  auto(): Auto | null;
  subirAuto(auto: Auto): void;
  bajarAuto(): void;
  /** true durante el cuadro en que se apretó «Usar» (E, Enter o el botón). */
  pidioUsar(): boolean;
  /** Muestra qué hará «Usar» (o nada). */
  mostrarAccion(accion: { texto: string; icono: string } | null): void;
  /** Oculta a Carmen mientras va dentro del avión. */
  ocultarCarmen(oculta: boolean): void;
}

const DISTANCIA_HABLAR = 2.6;
const DISTANCIA_PUERTA = 2.4;
const DISTANCIA_AUTO = 3.8;
const DISTANCIA_AVION = 3.5;
const DISTANCIA_OBJETO = 2.8;
const DISTANCIA_FICHA = 2.6;
const DURACION_DESPEGUE = 3.4;
const DISTANCIA_HUIDA = 7;
const DISTANCIA_ATRAPAR = 2.8;
const DURACION_SALTO_LADRON = 1.1;
/** Qué tan hondo se hunde El Topo en el techo al cavar. */
const PROFUNDIDAD_TUNEL = 4.5;

interface TestigoEnMundo {
  personaje: Personaje;
  /** Índice del testigo en la parada; null para la gente de una ciudad equivocada. */
  indice: number | null;
  /** Puerta de la casa donde espera, si está adentro. */
  puerta?: number;
  /** «!» sobre la puerta de su casa, para encontrarlo desde la calle. */
  marcaPuerta?: ReturnType<typeof crearMarca>;
  escuchado: boolean;
}

interface Accion {
  texto: string;
  icono: string;
  hacer: () => void;
}

export interface AvanceCaso {
  estado: CasoGuardado;
  palabras: string[];
  encontradas: string[];
}

export interface Partida {
  actualizar(dt: number, tiempo: number): void;
  terminar(): void;
  /** Testigos que faltan por escuchar, o el ladrón en la ciudad final. */
  puntosDeInteres(): THREE.Vector3[];
}

export function iniciarPartida(caso: Caso, mundo: Mundo, avance: AvanceCaso | null = null): Partida {
  const estado = avance ? EstadoCaso.retomar(caso, avance.estado) : new EstadoCaso(caso, mundo.nivel());
  const segun = (linea: Omit<Linea, 'aprendiz'> & { aprendiz: string }) => linea;
  let ciudad: Ciudad | null = null;
  /** La ciudad donde está Carmen (puede ser un destino equivocado). */
  let ciudadVisible: IdCiudad = estado.ciudadActual;
  let testigos: TestigoEnMundo[] = [];
  /** Destinos del tablero de esta parada (fijos hasta llegar al correcto). */
  let opcionesParada: IdCiudad[] | null = null;
  /** Destinos equivocados ya visitados en esta parada. */
  let descartados: IdCiudad[] = [];
  /** Puerta de la casa donde está Carmen, o null si está en la calle. */
  let interiorActual: number | null = null;
  /** Puertas cuyo objeto ya se examinó. */
  const examinados = new Set<number>();
  let despegue: { t: number; destino: IdCiudad } | null = null;
  let enPantalla = false;
  /** Computadoras que se dejaron a medio hackear: no se reabren hasta que Carmen se aleje. */
  const enfriando = new Set<number>();
  let terminada = false;

  // --- Ladrón en la ciudad final
  let ladron: Personaje | null = null;
  let rutaLadron: THREE.Vector3[] = [];
  let etapaLadron = 0;
  let salto: { desde: THREE.Vector3; hasta: THREE.Vector3; t: number } | null = null;
  let atrapado = false;
  /** Palabras en inglés que salieron en este caso, para la pantalla final. */
  const palabrasDelCaso: string[] = [...(avance?.palabras ?? [])];
  /** Palabras recogidas en las calles durante este caso. */
  const encontradas: string[] = [...(avance?.encontradas ?? [])];
  let fichas: Ficha[] = [];
  const hud = crearHud();

  function guardar(): void {
    mundo.guardarCaso({ estado: estado.guardar(), palabras: palabrasDelCaso, encontradas });
  }

  const botonLibreta = elemento('button', 'boton boton-libreta', '📒');
  botonLibreta.ariaLabel = 'Libreta de pistas';
  botonLibreta.addEventListener('click', () => {
    sonar('clic');
    abrirPantalla();
    mostrarLibreta(estado, cerrarPantalla);
  });
  document.body.append(botonLibreta);

  function abrirPantalla(): void {
    enPantalla = true;
    mundo.bloquear(true);
  }

  function cerrarPantalla(): void {
    enPantalla = false;
    mundo.bloquear(false);
  }

  function quitarPersonajes(): void {
    for (const t of testigos) {
      mundo.escena.remove(t.personaje.modelo);
      if (t.marcaPuerta) mundo.escena.remove(t.marcaPuerta.grupo);
    }
    testigos = [];
    for (const f of fichas) quitarFicha(f);
    if (ladron) mundo.escena.remove(ladron.modelo);
    ladron = null;
  }

  function quitarFicha(ficha: Ficha): void {
    fichas = fichas.filter((f) => f !== ficha);
    mundo.escena.remove(ficha.modelo);
    ficha.liberar();
  }

  /** Pone palabras en las calles: verlas y oírlas antes de que las pregunten. */
  function ponerFichas(c: Ciudad): void {
    const palabras = palabrasDeCalle(mundo.vocabulario(), c.lugaresFichas.length, encontradas);
    fichas = palabras.map((p, i) => crearFicha(p, c.lugaresFichas[i]));
    for (const f of fichas) mundo.escena.add(f.modelo);
  }

  function recogerFichas(carmen: THREE.Vector3): void {
    const ficha = fichas.find((f) => Math.hypot(f.modelo.position.x - carmen.x, f.modelo.position.z - carmen.z) < DISTANCIA_FICHA && carmen.y < 3);
    if (!ficha) return;
    const { id, emoji, en, es } = ficha.palabra;
    encontradas.push(id);
    quitarFicha(ficha);
    sonar('puerta');
    hud.mostrarPalabra(emoji, en, es);
    hablarFrases([{ texto: en, ingles: true }, { texto: es }, { texto: en, ingles: true }]);
    guardar();
  }

  function mirarHacia(modelo: THREE.Object3D, punto: THREE.Vector3): void {
    modelo.rotation.y = Math.atan2(punto.x - modelo.position.x, punto.z - modelo.position.z);
  }

  /** Carga una ciudad. `equivocada` es un destino al que el ladrón no fue. */
  function cargarCiudad(id: IdCiudad, equivocada = false): void {
    quitarPersonajes();
    ciudad?.liberar();
    ciudadVisible = id;
    interiorActual = null;
    examinados.clear();
    enfriando.clear();
    const datos = CIUDADES[id];
    ciudad = crearCiudad(datos.tema, semillaDe(id));
    mundo.cambiarCiudad(ciudad, datos.tema.cielo);
    mundo.sellar(id);
    // En la ciudad final manda la persecución: sin palabras que distraigan.
    if (equivocada || !estado.enFinal) ponerFichas(ciudad);

    if (equivocada) {
      // Nadie vio al ladrón: se puede volver al avión de inmediato.
      ciudad.aeropuerto.luz.visible = true;
      ponerTestigos(lugaresVecinos(ciudad), (i) => ({ indice: null, color: [0x4d9de0, 0xe85d75][i % 2], computadora: false }));
      return;
    }
    if (estado.enFinal) {
      prepararLadron(ciudad);
      return;
    }
    const actuales = estado.testigosActuales();
    ponerTestigos(lugaresTestigos(ciudad, actuales.length), (i) => ({
      indice: i,
      color: actuales[i].color,
      computadora: actuales[i].tipo === 'computadora',
    }));
    // Al continuar un caso guardado, algunos ya contaron su pista.
    for (const t of testigos) if (estado.yaHablo(t.indice!)) marcarEscuchado(t);
    ciudad.aeropuerto.luz.visible = estado.pistasCompletas;
  }

  function ponerTestigos(
    lugares: LugarTestigo[],
    datosDe: (i: number) => { indice: number | null; color: number; computadora: boolean },
  ): void {
    const c = ciudad!;
    testigos = lugares.map((lugar, i) => {
      const { indice, color, computadora } = datosDe(i);
      const personaje = computadora
        ? crearComputadora()
        : // Testigos con los colores del «noob» clásico de Roblox: amarillo y verde.
          crearPersonaje({ ropa: color, piel: 0xf5cd30, brazos: 0xf5cd30, piernas: 0xa4bd47, accesorio: 'gorra' });
      personaje.modelo.position.copy(lugar.posicion);
      if (lugar.puerta !== undefined) {
        // Adentro mira hacia la puerta de la sala.
        mirarHacia(personaje.modelo, c.puertas[lugar.puerta].interior.entrada);
      } else {
        mirarHacia(personaje.modelo, c.inicio);
      }
      mundo.escena.add(personaje.modelo);
      const t: TestigoEnMundo = { personaje, indice, puerta: lugar.puerta, escuchado: false };
      if (lugar.puerta !== undefined) {
        const marca = crearMarca(5.2);
        marca.grupo.position.x = c.puertas[lugar.puerta].afuera.x;
        marca.grupo.position.z = c.puertas[lugar.puerta].afuera.z;
        mundo.escena.add(marca.grupo);
        t.marcaPuerta = marca;
      }
      return t;
    });
  }

  function prepararLadron(c: Ciudad): void {
    const op = OPERATIVOS[caso.ladron];
    atrapado = false;
    etapaLadron = 0;
    salto = null;
    rutaLadron = rutaDeHuida(c);
    ladron = crearPersonaje({ ropa: op.color, accesorio: op.accesorio });
    // El tesoro dorado en sus manos.
    const tesoro = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.6, 0.6),
      new THREE.MeshStandardMaterial({ color: 0xffc629, emissive: 0x553300, roughness: 0.3, metalness: 0.4 }),
    );
    tesoro.position.set(0, 1.9, 0.5);
    ladron.modelo.add(tesoro);
    // El «!» ayuda a encontrarlo cuando reaparece en otra azotea.
    ladron.marcar(true);
    ladron.modelo.position.copy(rutaLadron[0]);
    mirarHacia(ladron.modelo, c.inicio);
    mundo.escena.add(ladron.modelo);
  }

  function hablarConTestigo(t: TestigoEnMundo): void {
    abrirPantalla();
    if (t.indice === null) {
      hablarConVecino(t);
      return;
    }
    const datos = estado.testigosActuales()[t.indice];
    if (datos.tipo !== 'computadora') {
      // Como en Aprender Jugando 3D: para recibir la pista, primero se aprende una palabra.
      aprenderPalabra(
        {
          quien: 'testigo',
          nombre: datos.nombre,
          motivo: {
            texto: '¡Te cuento lo que vi! Pero antes, una palabra en inglés.',
            aprendiz: '¡Te doy mi pista! Primero, una palabra.',
          },
        },
        () => mostrarPista(t),
      );
      return;
    }
    // Computadora de V.I.L.E.: primero hay que hackearla con el labial.
    const aprendiz = mundo.nivel() === 'aprendiz';
    mostrarHackeo({
      largo: largoSegunNivel(mundo.nivel()),
      msPorPaso: aprendiz ? 750 : 550,
      alLograrlo: () => mostrarPista(t),
      alSalir: () => {
        enfriando.add(t.indice!);
        cerrarPantalla();
        avisoPlayer(aprendiz ? 'Vuelve cuando quieras.' : 'Puedes volver a hackearla cuando quieras.', 3);
      },
    });
  }

  /** Practica una palabra en inglés (la que toque, o `fija`) y sigue con `despues`. */
  function aprenderPalabra(
    quien: Pick<OpcionesPalabra, 'quien' | 'nombre' | 'motivo'>,
    despues: () => void,
    fija?: Palabra,
  ): void {
    const palabra =
      fija ?? elegirPalabra(mundo.vocabulario(), { usadas: palabrasDelCaso, agenda: mundo.agenda(), encontradas });
    if (!palabrasDelCaso.includes(palabra.id)) palabrasDelCaso.push(palabra.id);
    mostrarPalabra({
      ...quien,
      palabra,
      nivel: mundo.nivel(),
      modo: modoPara(mundo.vocabulario()[palabra.id], mundo.nivel()),
      alTerminar(alPrimerIntento) {
        mundo.alResponderPalabra(palabra.id, alPrimerIntento);
        despues();
      },
    });
  }

  /** Gente de un destino equivocado: nadie vio al ladrón. */
  function hablarConVecino(t: TestigoEnMundo): void {
    const primero = !testigos.some((x) => x.escuchado);
    marcarEscuchado(t);
    dialogo(
      [
        segun({
          quien: 'testigo',
          nombre: 'Vecino',
          texto: `¿Alguien con ${caso.tesoro}? No, por aquí no pasó nadie así.`,
          aprendiz: 'No vi a nadie así.',
        }),
        // Equivocarse también enseña: por qué esta ciudad no calza con las pistas.
        segun({
          quien: 'testigo',
          nombre: 'Vecino',
          texto: `Aquí en ${CIUDADES[ciudadVisible].nombre} vas a encontrar: ${CIUDADES[ciudadVisible].atlas.join(', ')}.`,
          aprendiz: `Esto es ${CIUDADES[ciudadVisible].pais}.`,
          imagen: `bandera:${ciudadVisible}`,
        }),
        ...(primero
          ? [
              segun({
                quien: 'player',
                texto: 'Parece que el ladrón no vino aquí. ¡Volvamos al avión y elijamos otro destino!',
                aprendiz: '¡No vino aquí! Vamos al avión.',
              }),
            ]
          : []),
      ],
      cerrarPantalla,
      'Ok',
    );
  }

  function marcarEscuchado(t: TestigoEnMundo): void {
    t.escuchado = true;
    t.personaje.marcar(false);
    t.marcaPuerta?.mostrar(false);
  }

  function mostrarPista(t: TestigoEnMundo): void {
    const indice = t.indice!;
    const datos = estado.testigosActuales()[indice];
    const pista = estado.hablarCon(indice);
    marcarEscuchado(t);
    guardar();
    const quien = datos.tipo === 'computadora' ? 'computadora' : 'testigo';
    dialogo(
      [{ quien, nombre: datos.nombre, texto: pista.texto, aprendiz: pista.aprendiz, imagen: pista.imagen }],
      () => {
        cerrarPantalla();
        if (estado.pistasCompletas) prepararViaje();
        else {
          const faltan = testigos.filter((x) => !x.escuchado).length;
          avisoPlayer(
            mundo.nivel() === 'aprendiz'
              ? `¡Bien! Faltan ${faltan}.`
              : `¡Buena pista! Te ${faltan === 1 ? 'falta 1 pista' : `faltan ${faltan} pistas`}.`,
            3,
          );
        }
      },
      '¡Anotado!',
    );
  }

  /** Con todas las pistas, Player manda a Carmen al aeropuerto. */
  function prepararViaje(): void {
    abrirPantalla();
    if (ciudad) ciudad.aeropuerto.luz.visible = true;
    dialogo(
      [
        segun({
          quien: 'player',
          texto: '¡Ya tenemos todas las pistas de esta ciudad! Zack nos espera en el aeropuerto: sigue la luz amarilla.',
          aprendiz: '¡Listo! Ve al avión. Sigue la luz amarilla.',
        }),
        segun({
          quien: 'zack',
          texto: 'El aeropuerto está al final de la calle del medio. ¡Toma un auto para llegar más rápido!',
          aprendiz: '¡Toma un auto!',
        }),
      ],
      cerrarPantalla,
    );
  }

  /** Al pie de la escalera del avión. */
  function subirAlAvion(): void {
    if (estado.enFinal) {
      avisoPlayer(mundo.nivel() === 'aprendiz' ? '¡El ladrón está aquí! ¡Atrápalo!' : '¡El ladrón está en esta ciudad! Atrápalo antes de irte.', 4);
      return;
    }
    const enParada = ciudadVisible === estado.ciudadActual;
    if (enParada && !estado.pistasCompletas) {
      const faltan = testigos.filter((x) => !x.escuchado).length;
      avisoPlayer(
        mundo.nivel() === 'aprendiz'
          ? `¡Espera! Faltan ${faltan} pistas.`
          : `¡Todavía no! Te ${faltan === 1 ? 'falta 1 pista' : `faltan ${faltan} pistas`}: busca el «!» en la calle, las casas y las azoteas.`,
        5,
      );
      return;
    }
    abrirPantalla();
    if (estado.debeIdentificarAntesDeViajar) {
      dialogo(
        [
          segun({
            quien: 'player',
            texto: 'Antes de despegar, usemos la Crime Net para saber quién es el ladrón.',
            aprendiz: 'Primero: ¿quién es el ladrón?',
          }),
        ],
        () =>
          mostrarCrimeNet(estado, () => {
            guardar();
            abrirVuelos();
          }),
      );
    } else {
      abrirVuelos();
    }
  }

  function abrirVuelos(): void {
    opcionesParada ??= estado.opcionesDestino();
    mostrarVuelos({
      aqui: ciudadVisible,
      destinos: opcionesParada.filter((d) => d !== ciudadVisible),
      descartados,
      aprendiz: mundo.nivel() === 'aprendiz',
      pistas: estado.pistasAqui.filter((p) => !p.rasgo).map((p) => p.imagen),
      alElegir: (destino) => {
        limpiar();
        despegar(destino);
      },
      alCancelar: cerrarPantalla,
      alAbrirAtlas: () => mostrarAtlas(abrirVuelos),
    });
  }

  /** Carmen sube al avión y la cámara lo ve despegar; luego el mapa del vuelo. */
  function despegar(destino: IdCiudad): void {
    mundo.mostrarAccion(null);
    mundo.ocultarCarmen(true);
    if (ciudad) ciudad.aeropuerto.luz.visible = false;
    despegue = { t: 0, destino };
    sonar('despegue');
  }

  function animarDespegue(dt: number): void {
    if (!despegue || !ciudad) return;
    despegue.t += dt;
    const t = despegue.t;
    const avion = ciudad.aeropuerto.avion;
    // Carrera por la pista acelerando y luego sube inclinando la nariz.
    const avance = 4 * t * t;
    const subida = Math.max(0, t - 1.6);
    avion.position.x = -14 + avance;
    avion.position.y = subida * subida * 5;
    avion.rotation.z = Math.min(0.3, subida * 0.4);
    // La cámara mira desde el campo abierto al otro lado de la pista.
    const a = ciudad.aeropuerto.abordar;
    mundo.camara.position.set(a.x + 6, 4, a.z + 24);
    mundo.camara.lookAt(avion.position.x + 4, avion.position.y + 3, avion.position.z);
    if (t >= DURACION_DESPEGUE) {
      const { destino } = despegue;
      despegue = null;
      mostrarVuelo(ciudadVisible, destino, () => aterrizar(destino));
    }
  }

  function aterrizar(destino: IdCiudad): void {
    mundo.ocultarCarmen(false);
    const nombre = CIUDADES[destino].nombre;
    const aprendiz = mundo.nivel() === 'aprendiz';
    const correcto = estado.elegirDestino(destino);
    guardar();
    if (!correcto) {
      // El ladrón no vino aquí: se descubre preguntando a la gente.
      descartados.push(destino);
      cargarCiudad(destino, true);
      dialogo(
        [
          segun({
            quien: 'player',
            texto: `¡Llegamos a ${nombre}! Pregúntale a la gente si vio al ladrón.`,
            aprendiz: `¡Llegamos a ${nombre}! Pregunta a la gente.`,
          }),
        ],
        cerrarPantalla,
      );
      return;
    }
    opcionesParada = null;
    descartados = [];
    cargarCiudad(destino);
    if (estado.enFinal) {
      const op = OPERATIVOS[caso.ladron];
      dialogo(
        [
          segun({
            quien: 'player',
            texto: `¡${op.nombre} está en las azoteas de ${nombre}! Acércate para atraparlo.`,
            aprendiz: '¡Ahí está! ¡Atrápalo!',
          }),
        ],
        cerrarPantalla,
      );
    } else {
      cerrarPantalla();
      avisoPlayer(aprendiz ? `¡Llegamos a ${nombre}!` : `¡Llegamos a ${nombre}! Busca el «!» amarillo.`, 4);
    }
  }

  // --- Puertas, autos y avión: lo que hace «Usar» según lo que está cerca.

  function entrar(i: number): void {
    const puerta = ciudad!.puertas[i];
    sonar('puerta');
    interiorActual = i;
    const adentro = puerta.interior.entrada;
    mundo.teletransportar(adentro, true, adentro.clone().setZ(adentro.z - 6));
    const { conArticulo } = NOMBRES_INTERIOR[puerta.interior.tipo];
    const hayTestigo = testigos.some((t) => t.puerta === i && !t.escuchado);
    if (hayTestigo) avisoPlayer(mundo.nivel() === 'aprendiz' ? '¡Alguien te espera!' : `¡Alguien en ${conArticulo} vio algo!`, 3);
    else if (!examinados.has(i)) avisoPlayer(mundo.nivel() === 'aprendiz' ? '¡Busca la lupa!' : '¿Ves la lupa dorada? Acércate para examinar.', 3);
  }

  function salir(): void {
    if (interiorActual === null) return;
    const puerta = ciudad!.puertas[interiorActual];
    sonar('puerta');
    interiorActual = null;
    mundo.teletransportar(puerta.afuera, false, puerta.haciaCalle);
  }

  function examinar(i: number): void {
    const c = ciudad!;
    examinados.add(i);
    c.puertas[i].interior.objeto.visible = false;
    sonar('aviso');
    abrirPantalla();
    const enParada = ciudadVisible === estado.ciudadActual;
    const extra = i === PUERTA_PISTA_EXTRA && enParada ? estado.pistaExtra() : null;
    if (extra) {
      estado.anotar(extra);
      guardar();
      dialogo(
        [{ quien: 'carmen', texto: extra.texto, aprendiz: extra.aprendiz, imagen: extra.imagen }],
        cerrarPantalla,
        '¡Anotado!',
      );
      return;
    }
    if (estado.enFinal && enParada) {
      const op = OPERATIVOS[caso.ladron];
      dialogo(
        [
          segun({
            quien: 'carmen',
            texto: `¡Huellas! ${op.nombre} estuvo aquí y subió a las azoteas.`,
            aprendiz: '¡Huellas del ladrón!',
          }),
        ],
        cerrarPantalla,
      );
      return;
    }
    // Un folleto con un dato curioso de la ciudad.
    const datos = CIUDADES[ciudadVisible];
    dialogo(
      [
        {
          quien: 'carmen',
          texto: `Un folleto dice: «${datos.datoCurioso}»`,
          aprendiz: `Un folleto de ${datos.nombre}.`,
          imagen: datos.icono,
        },
      ],
      cerrarPantalla,
      '¡Qué interesante!',
    );
  }

  function accionCercana(): Accion | null {
    const c = ciudad;
    if (!c) return null;
    const carmen = mundo.posicionCarmen;
    const cerca = (p: THREE.Vector3, d: number) => Math.hypot(p.x - carmen.x, p.z - carmen.z) < d && Math.abs(p.y - carmen.y) < 3;

    const auto = mundo.auto();
    if (auto) return { texto: 'Bajar del auto', icono: '🚪', hacer: () => mundo.bajarAuto() };

    if (interiorActual !== null) {
      const interior = c.puertas[interiorActual].interior;
      if (!examinados.has(interiorActual) && cerca(interior.lugarObjeto, DISTANCIA_OBJETO)) {
        const i = interiorActual;
        return { texto: 'Examinar', icono: '🔍', hacer: () => examinar(i) };
      }
      if (cerca(interior.salida, DISTANCIA_PUERTA)) return { texto: 'Salir a la calle', icono: '🚪', hacer: salir };
      return null;
    }

    for (const [i, p] of c.puertas.entries()) {
      if (!cerca(p.afuera, DISTANCIA_PUERTA)) continue;
      const { nombre, icono } = NOMBRES_INTERIOR[p.interior.tipo];
      return { texto: `Entrar: ${nombre}`, icono, hacer: () => entrar(i) };
    }
    for (const a of c.autos) {
      if (!cerca(a.modelo.position, DISTANCIA_AUTO)) continue;
      return {
        texto: 'Manejar',
        icono: '🚗',
        hacer: () => {
          sonar('motor');
          mundo.subirAuto(a);
        },
      };
    }
    if (cerca(c.aeropuerto.abordar, DISTANCIA_AVION)) return { texto: 'Subir al avión', icono: '✈️', hacer: subirAlAvion };
    return null;
  }

  function atrapar(): void {
    atrapado = true;
    sonar('fanfarria');
    // Red de Ivy: una caja de alambre roja que cae sobre el ladrón.
    const red = new THREE.Mesh(
      new THREE.BoxGeometry(2, 4, 2),
      new THREE.MeshBasicMaterial({ color: 0xd6202b, wireframe: true }),
    );
    red.position.y = 2;
    ladron?.modelo.add(red);
    abrirPantalla();
    const op = OPERATIVOS[caso.ladron];
    dialogo(
      [
        segun({
          quien: 'carmen',
          texto: `¡Te atrapé, ${op.nombre}! ${caso.tesoro[0].toUpperCase()}${caso.tesoro.slice(1)} vuelve a su dueño.`,
          aprendiz: '¡Te atrapé!',
        }),
        segun({ quien: caso.ladron, ...caso.fraseLadron }),
      ],
      () =>
        // El tesoro está en un cofre con candado: la clave es una palabra en inglés.
        aprenderPalabra(
          {
            quien: 'player',
            nombre: 'Player',
            motivo: {
              texto: '¡El tesoro está en un cofre con candado! La clave es una palabra en inglés.',
              aprendiz: '¡El cofre tiene candado! La clave es una palabra.',
            },
          },
          entregarTesoro,
          // La clave es una palabra de este mismo caso: recordar justo al final.
          PALABRAS_POR_ID[palabrasDelCaso[0]],
        ),
    );
  }

  function entregarTesoro(): void {
    dialogo(
      [
        segun({
          quien: 'carmen',
          texto: '¡Clic! El cofre se abrió. ¡Misión cumplida!',
          aprendiz: '¡Clic! ¡Se abrió!',
        }),
        segun({
          quien: 'chase',
          texto: '¡Alto ahí, Carmen Sandiego! ...¿Eh? Ya se fue. Solo dejó una tarjeta roja.',
          aprendiz: '¡Alto! ...¿Eh? ¡Ya se fue!',
        }),
        segun({
          quien: 'jefa',
          texto: 'Devuelvan el tesoro a su dueño. Y sigan buscando a Carmen Sandiego.',
          aprendiz: 'Devuelvan el tesoro a su dueño.',
        }),
      ],
      () => {
        const estrellas = estado.estrellas();
        const { antes, despues } = mundo.alResolver(caso.id, estrellas);
        mostrarResultado({
          estado,
          puntos: despues,
          subioDeRango: rango(antes) !== rango(despues),
          palabras: palabrasDelCaso,
          alElegirOtro: () => {
            terminar();
            mundo.alElegirOtro();
          },
        });
      },
    );
  }

  function actualizarLadron(dt: number, tiempo: number): void {
    if (!ladron || atrapado) return;
    ladron.animar(tiempo);
    const carmen = mundo.posicionCarmen;
    if (salto) {
      salto.t = Math.min(1, salto.t + dt / DURACION_SALTO_LADRON);
      if (OPERATIVOS[caso.ladron].huida === 'excavar') {
        // Se hunde cavando en el techo y sale por otra azotea.
        const t = salto.t;
        if (t < 0.45) {
          ladron.modelo.position.copy(salto.desde);
          ladron.modelo.position.y -= (t / 0.45) * PROFUNDIDAD_TUNEL;
        } else if (t < 0.55) {
          ladron.modelo.visible = false;
        } else {
          ladron.modelo.visible = true;
          ladron.modelo.position.copy(salto.hasta);
          ladron.modelo.position.y -= (1 - (t - 0.55) / 0.45) * PROFUNDIDAD_TUNEL;
        }
      } else {
        ladron.modelo.position.lerpVectors(salto.desde, salto.hasta, salto.t);
        ladron.modelo.position.y += Math.sin(salto.t * Math.PI) * 6; // arco del salto
      }
      if (salto.t >= 1) {
        ladron.modelo.visible = true;
        ladron.modelo.position.copy(salto.hasta);
        salto = null;
        mirarHacia(ladron.modelo, carmen);
      }
      return;
    }
    const distancia = ladron.modelo.position.distanceTo(carmen);
    const ultima = etapaLadron >= rutaLadron.length - 1;
    if (ultima && distancia < DISTANCIA_ATRAPAR) {
      atrapar();
    } else if (!ultima && distancia < DISTANCIA_HUIDA) {
      etapaLadron++;
      salto = { desde: ladron.modelo.position.clone(), hasta: rutaLadron[etapaLadron], t: 0 };
      mirarHacia(ladron.modelo, rutaLadron[etapaLadron]);
      sonar('salto');
      const aprendiz = mundo.nivel() === 'aprendiz';
      const cava = OPERATIVOS[caso.ladron].huida === 'excavar';
      avisoPlayer(
        etapaLadron === 1
          ? cava
            ? aprendiz ? '¡Se metió en un túnel! Busca el «!».' : '¡Cavó un túnel! Busca el «!» y síguelo con tu gancho.'
            : aprendiz ? '¡Se escapa! ¡Usa tu gancho!' : '¡Se escapa! ¡Síguelo con tu gancho!'
          : aprendiz ? '¡Está cansado! ¡Ya casi!' : '¡Está cansado! ¡Una vez más y lo atrapas!',
        3,
      );
    }
  }

  function terminar(): void {
    if (terminada) return;
    terminada = true;
    despegue = null;
    mundo.mostrarAccion(null);
    mundo.ocultarCarmen(false);
    quitarPersonajes();
    hud.quitar();
    botonLibreta.remove();
  }

  /** Qué hacer ahora y hacia dónde: siempre visible arriba a la izquierda. */
  function objetivo(): Objetivo | null {
    const c = ciudad;
    if (!c || enPantalla || despegue) return null;
    const carmen = mundo.posicionCarmen;
    const conAltura = (texto: string, p: THREE.Vector3): Objetivo => ({
      texto: p.y > carmen.y + 3 ? `${texto} ⬆️ ¡Usa el gancho!` : texto,
      punto: p,
    });
    const pendientes = testigos.filter((t) => !t.escuchado);
    if (interiorActual !== null) {
      const aqui = pendientes.find((t) => t.puerta === interiorActual);
      if (aqui) return { texto: '❗ Te esperan aquí', punto: aqui.personaje.modelo.position };
      const interior = c.puertas[interiorActual].interior;
      if (!examinados.has(interiorActual)) return { texto: '🔍 Examina la lupa', punto: interior.lugarObjeto };
      return { texto: '🚪 Sal a la calle', punto: interior.salida };
    }
    if (ladron) return atrapado ? null : conAltura('🏃 ¡Atrapa al ladrón!', ladron.modelo.position);
    if (ciudadVisible !== estado.ciudadActual || estado.pistasCompletas) return { texto: '✈️ Ve al avión', punto: c.aeropuerto.abordar };
    const lugarDe = (t: TestigoEnMundo) => (t.puerta === undefined ? t.personaje.modelo.position : c.puertas[t.puerta].afuera);
    const cercano = pendientes
      .map(lugarDe)
      .sort((a, b) => a.distanceTo(carmen) - b.distanceTo(carmen))[0];
    return conAltura(`🔎 Pistas ${testigos.length - pendientes.length} de ${testigos.length}`, cercano);
  }

  // --- Inicio del caso
  cargarCiudad(estado.ciudadActual);
  abrirPantalla();
  const primera = CIUDADES[estado.ciudadActual].nombre;
  const inicioCaso: Linea[] = [
      segun({
        quien: 'player',
        texto: `¡Red! Alguien de V.I.L.E. robó ${caso.tesoro} aquí, en ${primera}.`,
        aprendiz: `¡V.I.L.E. robó ${caso.tesoro}!`,
      }),
      segun({
        quien: 'player',
        texto: `Sigue la flecha hasta los testigos y recoge palabras en la calle. ${esTactil() ? 'Con el botón verde' : 'Con la tecla E'} entras a las casas y manejas autos.`,
        aprendiz: '¡Sigue la flecha y recoge palabras!',
      }),
  ];
  const alContinuar: Linea[] = [
    segun({
      quien: 'player',
      texto: `¡Volviste! Seguimos en ${primera}, buscando ${caso.tesoro}. Tus pistas están en la libreta.`,
      aprendiz: '¡Volviste! Sigamos.',
    }),
  ];
  guardar();
  dialogo(avance ? alContinuar : inicioCaso, cerrarPantalla);

  return {
    actualizar(dt, tiempo) {
      if (terminada) return;
      hud.actualizar(objetivo(), mundo.posicionCarmen, mundo.camara);
      for (const f of fichas) f.animar(tiempo);
      for (const t of testigos) {
        t.personaje.animar(tiempo);
        t.marcaPuerta?.animar(tiempo);
      }
      if (despegue) {
        animarDespegue(dt);
        return;
      }
      if (enPantalla) return;
      const carmen = mundo.posicionCarmen;
      const enAuto = mundo.auto() !== null;
      recogerFichas(carmen);
      for (const t of testigos) {
        if (t.escuchado || enAuto) continue;
        const p = t.personaje.modelo.position;
        const cerca = Math.hypot(p.x - carmen.x, p.z - carmen.z) < DISTANCIA_HABLAR && Math.abs(p.y - carmen.y) < 2.5;
        if (t.indice !== null && enfriando.has(t.indice)) {
          if (Math.hypot(p.x - carmen.x, p.z - carmen.z) > DISTANCIA_HABLAR + 1.5) enfriando.delete(t.indice);
          continue;
        }
        if (cerca) {
          mundo.mostrarAccion(null);
          hablarConTestigo(t);
          return;
        }
      }
      const accion = accionCercana();
      mundo.mostrarAccion(accion);
      if (accion && mundo.pidioUsar()) {
        accion.hacer();
        return;
      }
      actualizarLadron(dt, tiempo);
    },
    terminar,
    puntosDeInteres() {
      if (ladron) return [ladron.modelo.position];
      return testigos.filter((t) => !t.escuchado).map((t) => t.personaje.modelo.position);
    },
  };
}

