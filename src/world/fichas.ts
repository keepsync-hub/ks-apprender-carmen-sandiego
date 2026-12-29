import * as THREE from 'three';
import type { Palabra } from '../data/palabras';

// Palabras que flotan en las calles: un cartel con el dibujo y la palabra en inglés.
// Al pasar por ahí (a pie o en auto) se escuchan, y luego un testigo las pregunta.

export interface Ficha {
  palabra: Palabra;
  modelo: THREE.Sprite;
  animar(tiempo: number): void;
  liberar(): void;
}

export function crearFicha(palabra: Palabra, posicion: THREE.Vector3): Ficha {
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = 256;
  const ctx = lienzo.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#335fff';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.roundRect(10, 10, 236, 236, 40);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '110px sans-serif';
    ctx.fillText(palabra.emoji, 128, 98);
    ctx.fillStyle = '#1d1f26';
    ctx.font = `bold ${palabra.en.length > 6 ? 44 : 58}px Fredoka, sans-serif`;
    ctx.fillText(palabra.en, 128, 200);
  }
  const textura = new THREE.CanvasTexture(lienzo);
  textura.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: textura });
  const modelo = new THREE.Sprite(material);
  modelo.scale.setScalar(2.4);
  modelo.position.copy(posicion).setY(2.4);
  return {
    palabra,
    modelo,
    animar(tiempo) {
      modelo.position.y = 2.4 + Math.sin(tiempo * 2 + posicion.x) * 0.25;
    },
    liberar() {
      textura.dispose();
      material.dispose();
    },
  };
}
