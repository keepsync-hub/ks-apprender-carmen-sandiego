import * as THREE from 'three';
import { plastico } from './estilo';

// Avión de bloques de Zack e Ivy, estacionado en la pista del aeropuerto de cada
// ciudad. Mira hacia +x y despega en esa dirección.

function caja(ancho: number, alto: number, fondo: number, material: THREE.Material): THREE.Mesh {
  const malla = new THREE.Mesh(new THREE.BoxGeometry(ancho, alto, fondo), material);
  malla.castShadow = true;
  malla.receiveShadow = true;
  return malla;
}

export function crearAvion(): THREE.Group {
  const avion = new THREE.Group();
  const blanco = plastico(0xf4f4f4);
  const rojo = plastico(0xd6202b);
  const gris = plastico(0x9fa4ad);
  const negro = plastico(0x1d1f26);
  const vidrio = new THREE.MeshBasicMaterial({ color: 0x5ab4ff });

  const fuselaje = caja(14, 2.8, 2.8, blanco);
  fuselaje.position.y = 3;
  const nariz = caja(2, 2.2, 2.2, blanco);
  nariz.position.set(8, 2.8, 0);
  const punta = caja(1, 1.4, 1.4, rojo);
  punta.position.set(9.5, 2.6, 0);
  const cabina = caja(1.2, 0.7, 2.3, vidrio);
  cabina.position.set(7.8, 3.7, 0);
  const franja = caja(14.05, 0.4, 2.85, rojo);
  franja.position.y = 2.5;
  avion.add(fuselaje, nariz, punta, cabina, franja);

  // Ventanillas a ambos lados.
  for (let i = 0; i < 7; i++) {
    for (const lado of [-1, 1]) {
      const ventanilla = caja(0.6, 0.6, 0.05, vidrio);
      ventanilla.position.set(-5 + i * 1.6, 3.4, lado * 1.42);
      avion.add(ventanilla);
    }
  }

  const alas = caja(3.4, 0.35, 16, blanco);
  alas.position.set(0.5, 2.4, 0);
  const puntasAlas = [-1, 1].map((lado) => {
    const p = caja(1.2, 0.36, 0.6, rojo);
    p.position.set(0.5, 2.4, lado * 7.8);
    return p;
  });
  avion.add(alas, ...puntasAlas);

  // Turbinas bajo las alas.
  const geoTurbina = new THREE.CylinderGeometry(0.6, 0.6, 2.2, 14);
  geoTurbina.rotateZ(Math.PI / 2);
  for (const lado of [-1, 1]) {
    const turbina = new THREE.Mesh(geoTurbina, gris);
    turbina.position.set(1.2, 1.7, lado * 4);
    turbina.castShadow = true;
    avion.add(turbina);
  }

  // Cola: aleta vertical roja y estabilizadores.
  const aleta = caja(2.4, 3, 0.3, rojo);
  aleta.position.set(-6.2, 5.6, 0);
  const estabilizador = caja(1.8, 0.3, 6, blanco);
  estabilizador.position.set(-6.4, 3.8, 0);
  avion.add(aleta, estabilizador);

  // Tren de aterrizaje.
  for (const [x, z] of [[6.5, 0], [0.5, -1.6], [0.5, 1.6]]) {
    const pata = caja(0.25, 1.2, 0.25, gris);
    pata.position.set(x, 1.2, z);
    const rueda = caja(0.7, 0.7, 0.4, negro);
    rueda.position.set(x, 0.35, z);
    avion.add(pata, rueda);
  }
  return avion;
}

/** Escalera de abordaje: sube hacia +z, hasta la puerta del avión. */
export function crearEscalera(): THREE.Group {
  const escalera = new THREE.Group();
  const gris = plastico(0xd9d9d9);
  for (let i = 0; i < 6; i++) {
    const escalon = caja(1.6, 0.25, 0.6, gris);
    escalon.position.set(0, 0.3 + i * 0.5, i * 0.5);
    escalera.add(escalon);
  }
  const baranda = caja(0.15, 0.15, 3.8, plastico(0xffc629));
  baranda.position.set(0.8, 2.6, 1.3);
  baranda.rotation.x = -0.73;
  escalera.add(baranda);
  return escalera;
}
