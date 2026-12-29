import * as THREE from 'three';
import type { TemaCiudad } from '../data/tipos';
import { crearAuto, type Auto } from './auto';
import { crearAvion, crearEscalera } from './avion';
import { liberarGrupo, plastico, texturaStuds } from './estilo';
import { crearInterior, TIPOS_INTERIOR, type Interior } from './interior';

// Barrio de bloques al estilo Roblox: piezas de plástico con studs en el suelo y en
// los techos. Hay calles con autos para manejar, casas y locales con puerta para
// entrar, azoteas para el gancho y un aeropuerto al sur con el avión de Zack.
// Cada ciudad del caso cambia el cielo, los colores y agrega su hito de cajas.

/** Generador pseudoaleatorio con semilla: una ciudad siempre sale igual. */
function azar(semilla: number): () => number {
  let s = semilla % 2147483647 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Convierte un texto (el id de la ciudad) en una semilla numérica. */
export function semillaDe(texto: string): number {
  let h = 1985;
  for (const c of texto) h = (h * 31 + c.charCodeAt(0)) % 2147483647;
  return h;
}

export interface Azotea {
  /** Centro del techo (donde está el poste del anclaje). */
  centro: THREE.Vector3;
  anclaje: THREE.Vector3;
}

export interface Puerta {
  /** En la vereda, frente a la puerta: acercarse aquí permite entrar. */
  afuera: THREE.Vector3;
  /** Un punto en medio de la calle: al salir, Carmen mira hacia allá. */
  haciaCalle: THREE.Vector3;
  interior: Interior;
}

export interface Aeropuerto {
  avion: THREE.Group;
  /** Al pie de la escalera: acercarse aquí permite subir al avión. */
  abordar: THREE.Vector3;
  /** Columna de luz que guía hasta el avión cuando ya se puede viajar. */
  luz: THREE.Object3D;
}

export interface Ciudad {
  grupo: THREE.Group;
  /** Puntos rojos donde se puede enganchar el gancho de Carmen. */
  anclajes: THREE.Vector3[];
  /** Cajas contra las que choca Carmen (suelo, edificios, postes, autos, hito). */
  solidos: THREE.Box3[];
  /** Azoteas con anclaje, ordenadas de la más cercana a la más lejana del inicio. */
  azoteas: Azotea[];
  /** Casas y locales a los que se puede entrar, del más cercano al más lejano. */
  puertas: Puerta[];
  /** Autos estacionados en las calles. */
  autos: Auto[];
  aeropuerto: Aeropuerto;
  /** Lugares en la vereda para testigos que esperan en la calle. */
  lugaresCalle: THREE.Vector3[];
  /** En medio de las calles, para las palabras que se encuentran al pasar. */
  lugaresFichas: THREE.Vector3[];
  /** Punto de partida de Carmen: en la calle, junto a un auto. */
  inicio: THREE.Vector3;
  animar(tiempo: number): void;
  liberar(): void;
}

const TEMA_ENTRENAMIENTO: TemaCiudad = {
  cielo: 0x8fd3ff,
  edificios: [0xf2c14e, 0x5b8e7d, 0xf78154, 0x4d9de0, 0xe15554, 0x7768ae, 0x3bb273],
  hito: 'ninguno',
};

/** Calles: cada tres manzanas, en x y en z (-24, 0 y 24). */
const CALLES = [-24, 0, 24];
/** Hasta dónde llega el barrio. */
const BORDE = 44;
/** Centro de la pista del aeropuerto (al sur, siguiendo la calle x = 0). */
const PISTA_Z = 62;
/** Los interiores se construyen lejos, en fila, a partir de aquí. */
const ORIGEN_INTERIORES = 400;

const COLORES_AUTO = [0xd6202b, 0x2a9df4, 0xffc629, 0x3bb273, 0xf78154, 0x7768ae, 0xffffff];
const COLORES_PARED = [0xfde8c9, 0xd8ecff, 0xe3f7d9, 0xfbe0ec, 0xfff6c8];

/** Letrero con texto dibujado en canvas (sin texto en las pruebas, que no tienen DOM). */
function letrero(texto: string, ancho: number, alto: number, fondo = '#d6202b'): THREE.Mesh {
  let material: THREE.Material = new THREE.MeshBasicMaterial({ color: fondo });
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = Math.round((512 * alto) / ancho);
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = fondo;
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, c.width - 16, c.height - 16);
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${Math.round(c.height * 0.5)}px Fredoka, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(texto, c.width / 2, c.height / 2 + 4);
      const textura = new THREE.CanvasTexture(c);
      textura.colorSpace = THREE.SRGBColorSpace;
      material = new THREE.MeshBasicMaterial({ map: textura });
    }
  }
  return new THREE.Mesh(new THREE.BoxGeometry(ancho, alto, 0.2), material);
}

export function crearCiudad(tema: TemaCiudad = TEMA_ENTRENAMIENTO, semilla = 1985): Ciudad {
  const grupo = new THREE.Group();
  const anclajes: THREE.Vector3[] = [];
  const mallasAnclaje: THREE.Mesh[] = [];
  const solidos: THREE.Box3[] = [];
  const azoteas: Azotea[] = [];
  const agregar = (malla: THREE.Mesh) => {
    malla.castShadow = true;
    malla.receiveShadow = true;
    grupo.add(malla);
    malla.updateMatrixWorld();
    solidos.push(new THREE.Box3().setFromObject(malla));
  };
  const decorar = (malla: THREE.Mesh) => {
    malla.receiveShadow = true;
    grupo.add(malla);
    return malla;
  };
  const bloque: Bloque = (ancho, alto, fondo, color, x, y, z) => {
    // Studs solo en la cara de arriba (donde se camina); los lados quedan lisos.
    const liso = plastico(color);
    const conStuds = plastico(color, texturaStuds(ancho, fondo));
    const malla = new THREE.Mesh(new THREE.BoxGeometry(ancho, alto, fondo), [
      liso, liso, conStuds, liso, liso, liso,
    ]);
    malla.position.set(x, y, z);
    agregar(malla);
    return malla;
  };
  const r = azar(semilla);

  bloque(200, 1, 200, tema.suelo ?? 0x5d6068, 0, -0.5, 0);
  // Muro bajo en el borde del mundo para que ni Carmen ni los autos se caigan.
  // Se ve de 2 de alto, pero choca hasta muy arriba (no se puede saltar).
  for (const [ancho, fondo, x, z] of [
    [200, 1, 0, -99.5],
    [200, 1, 0, 99.5],
    [1, 200, -99.5, 0],
    [1, 200, 99.5, 0],
  ]) {
    bloque(ancho, 2, fondo, 0xd6202b, x, 1, z);
    solidos.push(
      new THREE.Box3(new THREE.Vector3(x - ancho / 2, 0, z - fondo / 2), new THREE.Vector3(x + ancho / 2, 60, z + fondo / 2)),
    );
  }
  const rangoAltura = (tema.alturaMaxima ?? 18) - 4;
  const inicio = new THREE.Vector3(-2, 0, 6);

  // --- Calles: asfalto oscuro con líneas blancas al centro (solo decoración).
  const asfalto = new THREE.MeshStandardMaterial({ color: tema.suelo ? 0x9a8462 : 0x3d4049, roughness: 0.9 });
  const pintura = new THREE.MeshBasicMaterial({ color: 0xf4f4f4 });
  const geoLinea = new THREE.BoxGeometry(0.35, 0.04, 2.2);
  const calle = (largoX: number, largoZ: number, x: number, z: number) => {
    const malla = decorar(new THREE.Mesh(new THREE.BoxGeometry(largoX, 0.04, largoZ), asfalto));
    malla.position.set(x, 0.02, z);
  };
  const lineas = (desde: number, hasta: number, fija: number, enX: boolean) => {
    for (let t = desde; t <= hasta; t += 5) {
      // Sin líneas en los cruces.
      if (CALLES.some((c) => Math.abs(t - c) < 5)) continue;
      const linea = decorar(new THREE.Mesh(geoLinea, pintura));
      if (enX) {
        linea.rotation.y = Math.PI / 2;
        linea.position.set(t, 0.05, fija);
      } else {
        linea.position.set(fija, 0.05, t);
      }
    }
  };
  for (const c of CALLES) {
    calle(8, BORDE * 2, c, 0);
    calle(BORDE * 2, 8, 0, c);
    lineas(-BORDE + 2, BORDE - 2, c, false);
    lineas(-BORDE + 2, BORDE - 2, c, true);
  }
  // La calle del centro sigue hasta el aeropuerto.
  calle(8, PISTA_Z - 6 - BORDE, 0, (BORDE + PISTA_Z - 6) / 2);
  lineas(BORDE + 1, PISTA_Z - 8, 0, false);

  // --- Edificios
  const materialVentana = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
  const geoAnclaje = new THREE.OctahedronGeometry(0.4);
  const matAnclaje = new THREE.MeshBasicMaterial({ color: 0xff2d3a });
  const matPoste = plastico(0x222222);

  interface Fachada {
    x: number;
    z: number;
    /** +1 si la puerta da a la calle de +z, -1 si da a la de -z. */
    lado: number;
    ancho: number;
    color: number;
    ventanas: THREE.Mesh[];
  }
  const fachadas: Fachada[] = [];

  for (let x = -5; x <= 5; x++) {
    for (let z = -5; z <= 5; z++) {
      if (x % 3 === 0 || z % 3 === 0) continue;
      const alto = 4 + Math.floor(r() * rangoAltura);
      const ancho = 5 + r() * 2;
      const color = tema.edificios[Math.floor(r() * tema.edificios.length)];
      bloque(ancho, alto, ancho, color, x * 8, alto / 2, z * 8);
      const lado = ((z % 3) + 3) % 3 === 2 ? 1 : -1;

      // Ventanas como pequeños bloques luminosos en la fachada que da a la calle.
      const ventanas: THREE.Mesh[] = [];
      for (let piso = 2; piso < alto - 1; piso += 2.5) {
        for (const dx of [-ancho / 4, ancho / 4]) {
          if (r() < 0.35) continue;
          const ventana = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1, 0.1), materialVentana);
          ventana.position.set(x * 8 + dx, piso, z * 8 + lado * (ancho / 2 + 0.05));
          grupo.add(ventana);
          ventanas.push(ventana);
        }
      }
      fachadas.push({ x: x * 8, z: z * 8, lado, ancho, color, ventanas });

      // Muchas azoteas tienen un poste con punto de anclaje para el gancho, así
      // siempre hay a dónde ir. Las cuatro manzanas junto al inicio siempre tienen uno.
      const juntoAlInicio = Math.abs(x) === 1 && Math.abs(z) === 1;
      if (juntoAlInicio || r() < 0.55) {
        const poste = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2, 0.25), matPoste);
        poste.position.set(x * 8, alto + 1, z * 8);
        agregar(poste);
        const anclaje = new THREE.Mesh(geoAnclaje, matAnclaje);
        anclaje.position.set(x * 8, alto + 2.4, z * 8);
        grupo.add(anclaje);
        anclajes.push(anclaje.position);
        mallasAnclaje.push(anclaje);
        azoteas.push({ centro: new THREE.Vector3(x * 8, alto, z * 8), anclaje: anclaje.position });
      }
    }
  }

  // --- Puertas: cinco casas o locales cerca del inicio, repartidos por el barrio.
  const afueraDe = (f: Fachada) => new THREE.Vector3(f.x, 0, f.z + f.lado * (f.ancho / 2 + 1.6));
  fachadas.sort((a, b) => afueraDe(a).distanceTo(inicio) - afueraDe(b).distanceTo(inicio));
  const elegidas = [0, 3, 7, 12, 18].map((i) => fachadas[i]).filter(Boolean);
  const tipos = [...TIPOS_INTERIOR].sort(() => r() - 0.5);
  const puertas: Puerta[] = elegidas.map((f, i) => {
    const frente = f.z + f.lado * (f.ancho / 2);
    // Las ventanas de la planta baja dejan espacio a la puerta.
    for (const v of f.ventanas) if (v.position.y < 4) grupo.remove(v);
    const marco = decorar(new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.8, 0.2), plastico(0xffffff)));
    marco.position.set(f.x, 1.9, frente + f.lado * 0.1);
    const hoja = decorar(new THREE.Mesh(new THREE.BoxGeometry(2, 3.3, 0.2), plastico(0x6b3f1f)));
    hoja.position.set(f.x, 1.65, frente + f.lado * 0.2);
    const manilla = decorar(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), plastico(0xffc629)));
    manilla.position.set(f.x + 0.6, 1.7, frente + f.lado * 0.35);
    // Toldo de colores sobre la puerta.
    const toldo = decorar(new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.3, 1.4), plastico(COLORES_AUTO[i % COLORES_AUTO.length])));
    toldo.position.set(f.x, 4.1, frente + f.lado * 0.7);
    // Felpudo que marca dónde pararse para entrar.
    const felpudo = decorar(new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 1.2), plastico(0xffc629)));
    felpudo.position.set(f.x, 0.06, frente + f.lado * 0.9);
    const tipo = tipos[i % tipos.length];
    const interior = crearInterior(
      tipo,
      new THREE.Vector3(ORIGEN_INTERIORES + i * 40, 0, 0),
      COLORES_PARED[i % COLORES_PARED.length],
      grupo,
      solidos,
    );
    const afuera = afueraDe(f);
    return { afuera, haciaCalle: afuera.clone().setZ(afuera.z + f.lado * 5), interior };
  });

  // --- Autos estacionados junto a la vereda.
  const lugaresAutos: [number, number, number][] = [
    [3, 12, 0],
    [-3, -14, Math.PI],
    [27, -10, Math.PI],
    [-10, 27, Math.PI / 2],
    [14, -21, -Math.PI / 2],
    [4, 50, Math.PI],
  ];
  const autos = lugaresAutos.map(([x, z, rumbo], i) => {
    const auto = crearAuto(COLORES_AUTO[(i + Math.floor(r() * 7)) % COLORES_AUTO.length], x, z, rumbo);
    grupo.add(auto.modelo);
    solidos.push(auto.caja);
    return auto;
  });

  // --- Aeropuerto: pista, avión con escalera, letrero y columna de luz.
  const pista = decorar(new THREE.Mesh(new THREE.BoxGeometry(100, 0.04, 12), asfalto));
  pista.position.set(0, 0.02, PISTA_Z);
  for (let x = -46; x <= 46; x += 6) {
    const marca = decorar(new THREE.Mesh(new THREE.BoxGeometry(3, 0.04, 0.5), pintura));
    marca.position.set(x, 0.05, PISTA_Z);
  }
  const avion = crearAvion();
  avion.position.set(-14, 0, PISTA_Z);
  grupo.add(avion);
  // El fuselaje es sólido (las alas quedan por encima de la cabeza).
  solidos.push(new THREE.Box3(new THREE.Vector3(-21, 0, PISTA_Z - 1.4), new THREE.Vector3(-4, 4.4, PISTA_Z + 1.4)));
  const escalera = crearEscalera();
  escalera.position.set(-12, 0, PISTA_Z - 4.4);
  grupo.add(escalera);
  const abordar = new THREE.Vector3(-12, 0, PISTA_Z - 5.6);
  for (const x of [-7, 7]) {
    const poste = new THREE.Mesh(new THREE.BoxGeometry(0.4, 7, 0.4), plastico(0x9fa4ad));
    poste.position.set(x, 3.5, BORDE + 6);
    agregar(poste);
  }
  const cartel = letrero('✈ AEROPUERTO', 16, 3, '#2a6fdb');
  cartel.position.set(0, 7.5, BORDE + 6);
  grupo.add(cartel);
  const luz = new THREE.Mesh(
    new THREE.CylinderGeometry(1.6, 1.6, 80, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }),
  );
  luz.position.set(abordar.x, 40, abordar.z);
  luz.visible = false;
  grupo.add(luz);

  construirHito(tema.hito, bloque, grupo);
  azoteas.sort((a, b) => a.centro.distanceTo(inicio) - b.centro.distanceTo(inicio));

  return {
    grupo,
    anclajes,
    solidos,
    azoteas,
    puertas,
    autos,
    aeropuerto: { avion, abordar, luz },
    lugaresCalle: [
      new THREE.Vector3(14, 0, -3.4),
      new THREE.Vector3(-3.4, 0, -18),
      new THREE.Vector3(20, 0, 27.4),
    ],
    lugaresFichas: [
      new THREE.Vector3(0, 0, 32),
      new THREE.Vector3(9, 0, 0),
      new THREE.Vector3(0, 0, -24),
      new THREE.Vector3(12, 0, 24),
    ],
    inicio,
    animar(tiempo) {
      for (const [i, a] of mallasAnclaje.entries()) {
        a.rotation.y = tiempo * 2 + i;
        a.scale.setScalar(1 + Math.sin(tiempo * 4 + i) * 0.15);
      }
      for (const p of puertas) {
        p.interior.objeto.rotation.y = tiempo * 2;
        p.interior.objeto.position.y = p.interior.lugarObjeto.y + 0.6 + Math.sin(tiempo * 3) * 0.1;
      }
      (luz.material as THREE.MeshBasicMaterial).opacity = 0.25 + Math.sin(tiempo * 3) * 0.1;
    },
    liberar() {
      liberarGrupo(grupo);
    },
  };
}

type Bloque = (
  ancho: number,
  alto: number,
  fondo: number,
  color: number,
  x: number,
  y: number,
  z: number,
) => THREE.Mesh;

/** Hitos en las calles del borde (x = -24), donde no hay edificios. */
function construirHito(hito: TemaCiudad['hito'], bloque: Bloque, grupo: THREE.Group): void {
  if (hito === 'puente') {
    // Puente rojo al estilo Golden Gate: dos torres y un tablero por el que se puede caminar.
    const rojo = 0xc0362c;
    for (const z of [-10, 10]) {
      bloque(0.8, 26, 0.8, rojo, -25.5, 13, z);
      bloque(0.8, 26, 0.8, rojo, -22.5, 13, z);
      for (const y of [16, 22, 25.5]) bloque(3.8, 0.8, 0.8, rojo, -24, y, z);
    }
    bloque(4, 0.6, 34, rojo, -24, 12, 0);
  } else if (hito === 'piramide') {
    // Pirámide escalonada: cada escalón se puede subir saltando.
    const tonos = [0xb08a5a, 0xa27d4f, 0x957146, 0x88663d, 0x7b5b35];
    tonos.forEach((color, i) => {
      const lado = 8 - i * 1.6;
      bloque(lado, 1.6, lado, color, -24, 0.8 + i * 1.6, -24);
    });
  } else if (hito === 'cristo') {
    // Cristo Redentor con los brazos abiertos sobre un cerro verde.
    const blanco = 0xf2f2f2;
    bloque(7, 6, 7, 0x3b7d3a, -24, 3, -24);
    bloque(5, 4, 5, 0x2e6b2e, -24, 8, -24);
    bloque(1.6, 2, 1.6, 0xcfcfcf, -24, 11, -24);
    bloque(1.2, 5, 1.2, blanco, -24, 14.5, -24);
    bloque(6, 0.8, 0.8, blanco, -24, 16, -24);
    bloque(0.8, 0.8, 0.8, blanco, -24, 17.4, -24);
  } else if (hito === 'mitad-del-mundo') {
    // Monumento a la Mitad del Mundo: torre de piedra con un globo terráqueo, y la
    // línea del ecuador pintada de amarillo a lo largo de la calle.
    bloque(5, 1, 5, 0x9c8a66, -24, 0.5, -24);
    bloque(3.2, 13, 3.2, 0xb9a37e, -24, 7.5, -24);
    const globo = new THREE.Mesh(
      new THREE.SphereGeometry(2, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0x3b7dd8, flatShading: true, roughness: 0.55 }),
    );
    globo.position.set(-24, 16, -24);
    globo.castShadow = true;
    grupo.add(globo);
    const linea = new THREE.Mesh(
      new THREE.BoxGeometry(90, 0.06, 0.5),
      new THREE.MeshBasicMaterial({ color: 0xffd23f }),
    );
    linea.position.set(0, 0.03, -24);
    grupo.add(linea);
  } else if (hito === 'cordillera') {
    // La cordillera de los Andes al fondo, con nieve en las cumbres.
    const cumbres: [number, number, number][] = [
      [-40, 34, 30],
      [-5, 44, 36],
      [30, 30, 28],
    ];
    for (const [x, alto, ancho] of cumbres) {
      bloque(ancho, alto, 20, 0x7d7f8c, x, alto / 2, -75);
      bloque(ancho * 0.6, alto * 0.25, 16, 0x9a9cab, x, alto + alto * 0.125, -75);
      bloque(ancho * 0.3, alto * 0.15, 12, 0xffffff, x, alto * 1.25 + alto * 0.075, -75);
    }
  } else if (hito === 'torre-roja') {
    // Torre de telecomunicaciones roja y blanca, que se afina hacia arriba.
    const pisos = [5, 4, 3, 2, 1.2];
    pisos.forEach((ancho, i) => {
      bloque(ancho, 6, ancho, i % 2 ? 0xffffff : 0xe8452c, -24, 3 + i * 6, -24);
    });
    bloque(0.4, 4, 0.4, 0xe8452c, -24, 32, -24);
  } else if (hito === 'moais') {
    // Ahu (plataforma de piedra) con cinco moáis mirando hacia la isla.
    const piedra = 0x6b5b4b;
    bloque(10, 1.2, 3, 0x8a7a66, -24, 0.6, -24);
    for (let i = 0; i < 5; i++) {
      const x = -28 + i * 2;
      bloque(1.2, 3, 1, piedra, x, 2.7, -24);
      bloque(1.4, 1.9, 1.2, piedra, x, 5.15, -24);
      bloque(0.4, 0.7, 0.3, 0x5a4a3b, x, 5.1, -23.3); // nariz
    }
  } else if (hito === 'obelisco') {
    const blanco = 0xf2f2f2;
    bloque(2, 26, 2, blanco, -24, 13, -24);
    bloque(1.4, 1.4, 1.4, blanco, -24, 26.7, -24);
    bloque(0.7, 0.9, 0.7, blanco, -24, 27.8, -24);
  }
}
