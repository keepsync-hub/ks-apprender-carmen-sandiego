import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { crearAuto } from './auto';

const suelo = new THREE.Box3(new THREE.Vector3(-100, -1, -100), new THREE.Vector3(100, 0, 100));

function manejar(auto: ReturnType<typeof crearAuto>, segundos: number, acelerar: number, doblar: number, solidos: THREE.Box3[]) {
  for (let t = 0; t < segundos; t += 1 / 60) auto.manejar(1 / 60, acelerar, doblar, solidos);
}

describe('auto', () => {
  it('acelera hacia donde mira', () => {
    const auto = crearAuto(0xff0000, 0, 0, 0);
    manejar(auto, 1, 1, 0, [suelo]);
    expect(auto.modelo.position.z).toBeGreaterThan(3);
    expect(Math.abs(auto.modelo.position.x)).toBeLessThan(0.01);
    expect(auto.modelo.position.y).toBeCloseTo(0);
  });

  it('detenido no gira; andando sí', () => {
    const auto = crearAuto(0xff0000, 0, 0, 0);
    manejar(auto, 0.5, 0, 1, [suelo]);
    expect(auto.rumbo).toBe(0);
    manejar(auto, 1, 1, 1, [suelo]);
    expect(auto.rumbo).not.toBe(0);
  });

  it('se detiene al chocar con un muro', () => {
    const auto = crearAuto(0xff0000, 0, 0, 0);
    const muro = new THREE.Box3(new THREE.Vector3(-5, 0, 6), new THREE.Vector3(5, 5, 7));
    manejar(auto, 3, 1, 0, [suelo, muro]);
    expect(auto.modelo.position.z).toBeLessThan(6);
    expect(auto.rapidez).toBeLessThan(3);
  });

  it('si cae fuera del suelo, vuelve al último lugar firme', () => {
    const chico = new THREE.Box3(new THREE.Vector3(-5, -1, -5), new THREE.Vector3(5, 0, 5));
    const auto = crearAuto(0xff0000, 0, 0, 0);
    manejar(auto, 4, 1, 0, [chico]);
    expect(auto.modelo.position.y).toBeGreaterThan(-10);
    expect(Math.abs(auto.modelo.position.z)).toBeLessThan(10);
  });
});
