import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CASOS } from '../data/casos';
import { CIUDADES } from '../data/ciudades';
import type { IdCiudad } from '../data/tipos';
import { ALCANCE, hayLineaDeVista } from '../gadgets/gancho';
import { crearAuto, CUERPO_AUTO } from '../world/auto';
import { crearCiudad, semillaDe, type Ciudad } from '../world/ciudad';
import { hayChoque } from '../world/fisica';
import { lugaresTestigos, rutaDeHuida, sobreAzotea } from './lugares';

/** Azoteas a las que se puede llegar encadenando ganchos desde el inicio. */
function alcanzables(ciudad: Ciudad): Set<number> {
  const vistas = new Set<number>();
  const pendientes: THREE.Vector3[] = [ciudad.inicio];
  while (pendientes.length) {
    const pies = pendientes.pop()!;
    const pecho = pies.clone().setY(pies.y + 2.4);
    ciudad.azoteas.forEach((azotea, i) => {
      if (vistas.has(i)) return;
      if (pecho.distanceTo(azotea.anclaje) > ALCANCE) return;
      if (!hayLineaDeVista(pecho, azotea.anclaje, ciudad.solidos)) return;
      vistas.add(i);
      pendientes.push(sobreAzotea(azotea));
    });
  }
  return vistas;
}

function indiceDe(ciudad: Ciudad, punto: THREE.Vector3): number {
  return ciudad.azoteas.findIndex((a) => sobreAzotea(a).distanceTo(punto) < 0.01);
}

const ciudadesDeCasos = new Set<IdCiudad>(CASOS.flatMap((c) => [...c.paradas.map((p) => p.ciudad), c.final]));

describe.each([...ciudadesDeCasos])('%s', (id) => {
  const ciudad = crearCiudad(CIUDADES[id].tema, semillaDe(id));
  const llegables = alcanzables(ciudad);

  it('hay un testigo en la calle, otro dentro de una casa y otro en una azotea alcanzable', () => {
    const [calle, casa, azotea] = lugaresTestigos(ciudad, 3);
    expect(calle.posicion.y).toBe(0);
    expect(calle.puerta).toBeUndefined();
    expect(hayChoque(calle.posicion, ciudad.solidos)).toBe(false);
    expect(casa.puerta).toBeDefined();
    const interior = ciudad.puertas[casa.puerta!].interior;
    expect(interior.contiene(casa.posicion)).toBe(true);
    expect(hayChoque(casa.posicion, ciudad.solidos)).toBe(false);
    expect(llegables.has(indiceDe(ciudad, azotea.posicion))).toBe(true);
  });

  it('el inicio, las puertas y el avión están en lugares libres', () => {
    expect(hayChoque(ciudad.inicio, ciudad.solidos)).toBe(false);
    expect(hayChoque(ciudad.aeropuerto.abordar, ciudad.solidos)).toBe(false);
    for (const f of ciudad.lugaresFichas) expect(hayChoque(f, ciudad.solidos)).toBe(false);
    expect(ciudad.puertas.length).toBeGreaterThanOrEqual(4);
    for (const p of ciudad.puertas) {
      expect(hayChoque(p.afuera, ciudad.solidos)).toBe(false);
      expect(hayChoque(p.interior.entrada, ciudad.solidos)).toBe(false);
    }
  });

  it('un auto que maneja derecho hasta el borde choca con el muro y no se cae', () => {
    // Entre el letrero y la pista del aeropuerto hay campo abierto hasta el borde (+x).
    const auto = crearAuto(0xff0000, 20, 54, Math.PI / 2);
    const otros = ciudad.solidos;
    for (let t = 0; t < 20; t += 1 / 60) auto.manejar(1 / 60, 1, 0, otros);
    expect(auto.modelo.position.y).toBeGreaterThan(-0.5);
    expect(auto.modelo.position.x).toBeGreaterThan(90);
    expect(auto.modelo.position.x).toBeLessThan(99);
  });

  it('los autos no están encima de nada', () => {
    for (const auto of ciudad.autos) {
      const otros = ciudad.solidos.filter((c) => c !== auto.caja && c.max.y > 0.01);
      expect(hayChoque(auto.modelo.position, otros, CUERPO_AUTO)).toBe(false);
    }
  });

  it('la ruta de huida tiene 3 azoteas alcanzables', () => {
    const ruta = rutaDeHuida(ciudad);
    expect(ruta).toHaveLength(3);
    for (const lugar of ruta) expect(llegables.has(indiceDe(ciudad, lugar))).toBe(true);
  });
});
