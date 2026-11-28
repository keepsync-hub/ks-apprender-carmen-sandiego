import * as THREE from 'three';
import { plastico, texturaStuds } from './estilo';

// Interiores de casas y locales. Cada uno es una sala de bloques construida lejos
// de la ciudad (x ≥ 400): al cruzar una puerta, Carmen aparece adentro, y al salir
// vuelve a la calle. Las paredes se dibujan solo por dentro (BackSide), así la
// cámara puede quedar fuera de la sala y aun así se ve todo lo que hay adentro.

export type TipoInterior = 'casa' | 'cafe' | 'museo' | 'tienda' | 'biblioteca';

export const NOMBRES_INTERIOR: Record<TipoInterior, { nombre: string; icono: string; conArticulo: string }> = {
  casa: { nombre: 'Casa', icono: '🏠', conArticulo: 'la casa' },
  cafe: { nombre: 'Café', icono: '☕', conArticulo: 'el café' },
  museo: { nombre: 'Museo', icono: '🏛️', conArticulo: 'el museo' },
  tienda: { nombre: 'Tienda', icono: '🛍️', conArticulo: 'la tienda' },
  biblioteca: { nombre: 'Biblioteca', icono: '📚', conArticulo: 'la biblioteca' },
};

export const TIPOS_INTERIOR = Object.keys(NOMBRES_INTERIOR) as TipoInterior[];

/** Medidas de la sala. */
const ANCHO = 18;
const FONDO = 14;
const ALTO = 7;

export interface Interior {
  tipo: TipoInterior;
  /** Donde aparece Carmen al entrar (junto a la puerta, por dentro). */
  entrada: THREE.Vector3;
  /** Frente a la puerta por dentro: acercarse aquí permite salir. */
  salida: THREE.Vector3;
  /** Lugar libre para un testigo o una computadora. */
  lugarTestigo: THREE.Vector3;
  /** Sobre una mesa: aquí brilla el objeto que se puede examinar. */
  lugarObjeto: THREE.Vector3;
  /** El objeto brillante (se oculta después de examinarlo). */
  objeto: THREE.Object3D;
  /** true si `punto` está dentro de esta sala. */
  contiene(punto: THREE.Vector3): boolean;
}

type Agregar = (malla: THREE.Mesh, solido?: boolean) => void;

export function crearInterior(
  tipo: TipoInterior,
  origen: THREE.Vector3,
  color: number,
  grupo: THREE.Group,
  solidos: THREE.Box3[],
): Interior {
  const { x: ox, z: oz } = origen;
  const agregar: Agregar = (malla, solido = true) => {
    malla.castShadow = false;
    malla.receiveShadow = false;
    grupo.add(malla);
    if (solido) {
      malla.updateMatrixWorld();
      solidos.push(new THREE.Box3().setFromObject(malla));
    }
  };
  const mueble = (ancho: number, alto: number, fondo: number, c: number, x: number, y: number, z: number, solido = true) => {
    const malla = new THREE.Mesh(new THREE.BoxGeometry(ancho, alto, fondo), plastico(c));
    malla.position.set(ox + x, y, oz + z);
    agregar(malla, solido);
    return malla;
  };

  // Piso con studs y sala con paredes que solo se ven por dentro.
  const piso = new THREE.Mesh(
    new THREE.BoxGeometry(ANCHO, 1, FONDO),
    plastico(tipo === 'museo' ? 0xe8e2d0 : 0xb07d4f, texturaStuds(ANCHO, FONDO)),
  );
  piso.position.set(ox, -0.5, oz);
  agregar(piso);
  const paredes = new THREE.Mesh(
    new THREE.BoxGeometry(ANCHO, ALTO, FONDO),
    new THREE.MeshStandardMaterial({ color, side: THREE.BackSide, roughness: 0.8 }),
  );
  paredes.position.set(ox, ALTO / 2, oz);
  agregar(paredes, false);
  // Paredes invisibles para no salir de la sala.
  const muro = (ancho: number, fondo: number, x: number, z: number) => {
    solidos.push(
      new THREE.Box3(
        new THREE.Vector3(ox + x - ancho / 2, 0, oz + z - fondo / 2),
        new THREE.Vector3(ox + x + ancho / 2, ALTO, oz + z + fondo / 2),
      ),
    );
  };
  muro(ANCHO, 1, 0, -FONDO / 2 - 0.5);
  muro(ANCHO, 1, 0, FONDO / 2 + 0.5);
  muro(1, FONDO, -ANCHO / 2 - 0.5, 0);
  muro(1, FONDO, ANCHO / 2 + 0.5, 0);

  // Puerta por dentro, en la pared del frente (+z), con un letrero verde de salida.
  // Son planos que miran hacia adentro: desde fuera de la sala no tapan la cámara.
  const plano = (ancho: number, alto: number, material: THREE.Material, y: number) => {
    const malla = new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), material);
    malla.rotation.y = Math.PI;
    malla.position.set(ox, y, oz + FONDO / 2 - 0.05);
    agregar(malla, false);
  };
  plano(2.4, 3.6, plastico(0xffffff), 1.8);
  plano(2, 3.3, plastico(0x6b3f1f), 1.65);
  plano(1.4, 0.5, new THREE.MeshBasicMaterial({ color: 0x2ecc71 }), 3.9);
  // Lámpara de techo.
  const lampara = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.3, 1.2), new THREE.MeshBasicMaterial({ color: 0xfff3b0 }));
  lampara.position.set(ox, ALTO - 0.2, oz);
  agregar(lampara, false);

  let objetoEn = new THREE.Vector3(-5, 1.4, -3);
  let testigoEn = new THREE.Vector3(4, 0, -1);

  if (tipo === 'casa') {
    mueble(8, 0.05, 5, 0xd6202b, 0, 0.03, 0, false); // alfombra
    mueble(5, 1, 1.8, 0x4d9de0, -4.5, 0.5, -5.5); // sofá
    mueble(5, 1.4, 0.6, 0x4d9de0, -4.5, 1.1, -6.5);
    mueble(3, 1.2, 2, 0xb07d4f, -5, 0.6, -2); // mesa
    mueble(3.5, 0.8, 5, 0xffffff, 6, 0.4, -4); // cama
    mueble(3.5, 0.4, 1.5, 0xf2a7c3, 6, 1, -5.8); // almohada
    mueble(2, 1.5, 0.1, 0xf2c14e, -4.5, 4, -6.9, false); // cuadro
    objetoEn = new THREE.Vector3(-5, 1.2, -2);
    testigoEn = new THREE.Vector3(3, 0, 1);
  } else if (tipo === 'cafe') {
    mueble(8, 1.4, 1.5, 0x6b3f1f, 2, 0.7, -5); // mostrador
    mueble(1.2, 1, 1, 0x9fa4ad, 4.5, 1.9, -5); // cafetera
    for (const [mx, mz] of [[-5, -2], [-5, 3], [-1, 2]]) {
      mueble(1.8, 1.1, 1.8, 0xffffff, mx, 0.55, mz); // mesitas
      mueble(0.8, 0.6, 0.8, 0xe85d75, mx - 1.5, 0.3, mz, false); // pisos
    }
    objetoEn = new THREE.Vector3(-5, 1.3, -2);
    testigoEn = new THREE.Vector3(2, 0, -3);
  } else if (tipo === 'museo') {
    // Pedestales con vitrinas de vidrio y joyas que brillan.
    for (const mx of [-5, 0, 5]) {
      mueble(1.6, 1.4, 1.6, 0xd9d9d9, mx, 0.7, -4);
      const joya = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), new THREE.MeshBasicMaterial({ color: [0x3bb2a6, 0xffc629, 0xe85d75][(mx + 5) / 5] }));
      joya.position.set(ox + mx, 1.8, oz - 4);
      agregar(joya, false);
      const vitrina = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 1.2, 1.4),
        new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.3 }),
      );
      vitrina.position.set(ox + mx, 2, oz - 4);
      agregar(vitrina, false);
    }
    for (const mx of [-6, 0, 6]) mueble(2.6, 1.8, 0.1, [0x5b8e7d, 0xf78154, 0x7768ae][(mx + 6) / 6], mx, 3.8, -6.9, false);
    mueble(2, 1.2, 1.4, 0xb07d4f, -6, 0.6, 2); // mesa de la guía
    objetoEn = new THREE.Vector3(-6, 1.4, 2);
    testigoEn = new THREE.Vector3(4, 0, 1);
  } else if (tipo === 'tienda') {
    const colores = [0xe85d75, 0xf2c14e, 0x3bb273, 0x4d9de0, 0x7768ae];
    for (const mz of [-5, -1]) {
      mueble(10, 2.6, 1, 0xd9d9d9, -1, 1.3, mz); // estante
      for (let i = 0; i < 6; i++) mueble(1, 0.8, 0.8, colores[(i + mz + 10) % colores.length], -5 + i * 1.6, 3, mz, false);
    }
    mueble(3, 1.3, 1.5, 0x6b3f1f, 6, 0.65, 3); // caja
    mueble(0.8, 0.6, 0.6, 0x1d1f26, 6, 1.6, 3, false); // caja registradora
    objetoEn = new THREE.Vector3(6, 1.4, 3);
    testigoEn = new THREE.Vector3(6, 0, -3);
  } else {
    // Biblioteca: estanterías con libros de colores y una mesa de lectura.
    const colores = [0xc0504d, 0x4d9de0, 0xf2c14e, 0x3bb273, 0x7768ae, 0xf78154];
    for (const mx of [-6, -2, 2, 6]) {
      mueble(3, 5, 1, 0x6b3f1f, mx, 2.5, -6);
      for (let fila = 0; fila < 3; fila++) {
        for (let i = 0; i < 5; i++) {
          mueble(0.4, 0.9, 0.5, colores[(i + fila + mx + 12) % colores.length], mx - 1 + i * 0.5, 1 + fila * 1.4, -5.6, false);
        }
      }
    }
    mueble(4, 1.2, 2, 0xb07d4f, -4, 0.6, 1);
    objetoEn = new THREE.Vector3(-4, 1.4, 1);
    testigoEn = new THREE.Vector3(3, 0, 0);
  }

  // Objeto para examinar: una lupa dorada que gira sobre la mesa.
  const objeto = new THREE.Group();
  const aro = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.07, 8, 20), new THREE.MeshBasicMaterial({ color: 0xffc629 }));
  const mango = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.45, 0.1), new THREE.MeshBasicMaterial({ color: 0x6b3f1f }));
  mango.position.y = -0.5;
  objeto.add(aro, mango);
  objeto.position.set(ox + objetoEn.x, objetoEn.y + 0.6, oz + objetoEn.z);
  grupo.add(objeto);

  return {
    tipo,
    entrada: new THREE.Vector3(ox, 0, oz + FONDO / 2 - 2),
    salida: new THREE.Vector3(ox, 0, oz + FONDO / 2 - 1),
    lugarTestigo: new THREE.Vector3(ox + testigoEn.x, 0, oz + testigoEn.z),
    lugarObjeto: new THREE.Vector3(ox + objetoEn.x, objetoEn.y, oz + objetoEn.z),
    objeto,
    contiene(punto) {
      return Math.abs(punto.x - ox) < ANCHO / 2 + 1 && Math.abs(punto.z - oz) < FONDO / 2 + 1 && punto.y > -2 && punto.y < ALTO + 2;
    },
  };
}
