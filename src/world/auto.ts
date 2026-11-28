import * as THREE from 'three';
import { moverConColisiones, type Cuerpo } from './fisica';
import { plastico } from './estilo';

// Autos descapotables de bloques, al estilo Roblox. Están estacionados en las calles:
// Carmen se sube, maneja y se baja donde quiera. El manejo es arcade y amable:
// acelerar, frenar y doblar; al chocar, el auto se detiene sin daño.

export const CUERPO_AUTO: Cuerpo = { radio: 1.5, alto: 2 };

const VELOCIDAD_MAXIMA = 22;
const VELOCIDAD_REVERSA = 8;
const ACELERACION = 16;
const FRENO = 30;
const ROCE = 6;
const GIRO = 2.3;
const GRAVEDAD = 32;
/** Altura del asiento: los pies de Carmen quedan aquí, dentro de la carrocería. */
const ALTURA_ASIENTO = 0.15;

export interface Auto {
  modelo: THREE.Group;
  /** Caja de choque: Carmen no atraviesa los autos estacionados. */
  caja: THREE.Box3;
  /** Rumbo: el auto mira hacia (sin(rumbo), 0, cos(rumbo)). */
  rumbo: number;
  /** Rapidez hacia adelante (negativa en reversa). */
  rapidez: number;
  /** Donde van los pies de Carmen sentada al volante. */
  asiento(destino: THREE.Vector3): THREE.Vector3;
  /** Avanza un cuadro con `acelerar` y `doblar` entre -1 y 1. */
  manejar(dt: number, acelerar: number, doblar: number, solidos: readonly THREE.Box3[]): void;
  /** Detiene el auto al bajarse. */
  detener(): void;
}

function caja(ancho: number, alto: number, fondo: number, material: THREE.Material): THREE.Mesh {
  const malla = new THREE.Mesh(new THREE.BoxGeometry(ancho, alto, fondo), material);
  malla.castShadow = true;
  malla.receiveShadow = true;
  return malla;
}

export function crearAuto(color: number, x: number, z: number, rumbo: number): Auto {
  const modelo = new THREE.Group();
  const pintura = plastico(color);
  const negro = plastico(0x1d1f26);
  const gris = plastico(0xbfc4cc);

  // Carrocería abierta: piso, laterales, capó y maletero. Carmen va sentada adentro.
  const piso = caja(2.6, 0.5, 5, pintura);
  piso.position.y = 0.75;
  const capo = caja(2.6, 0.6, 1.6, pintura);
  capo.position.set(0, 1.3, 1.7);
  const maletero = caja(2.6, 0.6, 1.2, pintura);
  maletero.position.set(0, 1.3, -1.9);
  const lateralIzq = caja(0.3, 0.6, 2.2, pintura);
  lateralIzq.position.set(-1.15, 1.3, -0.2);
  const lateralDer = lateralIzq.clone();
  lateralDer.position.x = 1.15;
  const parabrisas = caja(2.4, 0.8, 0.12, new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.5 }));
  parabrisas.position.set(0, 2, 0.9);
  parabrisas.rotation.x = -0.35;
  const volante = caja(0.6, 0.6, 0.12, negro);
  volante.position.set(0.5, 1.75, 0.5);
  volante.rotation.x = -0.6;
  modelo.add(piso, capo, maletero, lateralIzq, lateralDer, parabrisas, volante);

  const focoMaterial = new THREE.MeshBasicMaterial({ color: 0xfff6c8 });
  const rojoMaterial = new THREE.MeshBasicMaterial({ color: 0xff3b3b });
  for (const lado of [-0.85, 0.85]) {
    const foco = caja(0.5, 0.3, 0.1, focoMaterial);
    foco.position.set(lado, 1.3, 2.52);
    const luzTrasera = caja(0.5, 0.25, 0.1, rojoMaterial);
    luzTrasera.position.set(lado, 1.3, -2.52);
    modelo.add(foco, luzTrasera);
  }
  const parachoques = caja(2.7, 0.25, 0.2, gris);
  parachoques.position.set(0, 0.75, 2.55);
  const parachoquesTrasero = parachoques.clone();
  parachoquesTrasero.position.z = -2.55;
  modelo.add(parachoques, parachoquesTrasero);

  // Ruedas: cilindros negros con tapa gris.
  const ruedas: THREE.Mesh[] = [];
  const geoRueda = new THREE.CylinderGeometry(0.55, 0.55, 0.45, 16);
  geoRueda.rotateZ(Math.PI / 2);
  for (const [rx, rz] of [[-1.3, 1.6], [1.3, 1.6], [-1.3, -1.6], [1.3, -1.6]]) {
    const rueda = new THREE.Mesh(geoRueda, negro);
    rueda.position.set(rx, 0.55, rz);
    rueda.castShadow = true;
    const tapa = caja(0.5, 0.3, 0.3, gris);
    tapa.position.x = Math.sign(rx) * 0.2;
    rueda.add(tapa);
    ruedas.push(rueda);
    modelo.add(rueda);
  }

  const posicion = new THREE.Vector3(x, 0, z);
  const velocidad = new THREE.Vector3();
  /** Último lugar donde el auto tocó el suelo, para volver si alguna vez cae. */
  const ultimoSuelo = posicion.clone();
  const cajaChoque = new THREE.Box3();
  const actualizarCaja = () => {
    cajaChoque.min.set(posicion.x - CUERPO_AUTO.radio, posicion.y, posicion.z - CUERPO_AUTO.radio);
    cajaChoque.max.set(posicion.x + CUERPO_AUTO.radio, posicion.y + CUERPO_AUTO.alto, posicion.z + CUERPO_AUTO.radio);
  };

  const auto: Auto = {
    modelo,
    caja: cajaChoque,
    rumbo,
    rapidez: 0,
    asiento(destino) {
      return destino.set(
        posicion.x + Math.sin(auto.rumbo) * -0.3 + Math.cos(auto.rumbo) * 0.5,
        posicion.y + ALTURA_ASIENTO,
        posicion.z + Math.cos(auto.rumbo) * -0.3 - Math.sin(auto.rumbo) * 0.5,
      );
    },
    manejar(dt, acelerar, doblar, solidos) {
      // Acelerar, frenar (si va en sentido contrario) o dejar que el roce lo detenga.
      if (acelerar > 0.1) {
        auto.rapidez += (auto.rapidez < 0 ? FRENO : ACELERACION) * acelerar * dt;
      } else if (acelerar < -0.1) {
        auto.rapidez += (auto.rapidez > 0 ? FRENO : ACELERACION) * acelerar * dt;
      } else {
        const roce = ROCE * dt;
        auto.rapidez = Math.abs(auto.rapidez) < roce ? 0 : auto.rapidez - Math.sign(auto.rapidez) * roce;
      }
      auto.rapidez = THREE.MathUtils.clamp(auto.rapidez, -VELOCIDAD_REVERSA, VELOCIDAD_MAXIMA);

      // Dobla más mientras más rápido va (detenido no gira); en reversa, al revés.
      const factor = Math.min(1, Math.abs(auto.rapidez) / 6) * Math.sign(auto.rapidez);
      auto.rumbo -= doblar * GIRO * factor * dt;

      velocidad.x = Math.sin(auto.rumbo) * auto.rapidez;
      velocidad.z = Math.cos(auto.rumbo) * auto.rapidez;
      velocidad.y -= GRAVEDAD * dt;
      const antes = posicion.clone();
      const { enSuelo } = moverConColisiones(posicion, velocidad, dt, solidos, CUERPO_AUTO);
      if (enSuelo) {
        velocidad.y = 0;
        ultimoSuelo.copy(posicion);
      }
      // Si chocó de frente, se detiene (sin daño, solo un «¡bonk!»).
      const avance = Math.hypot(posicion.x - antes.x, posicion.z - antes.z);
      if (Math.abs(auto.rapidez) > 2 && avance < Math.abs(auto.rapidez) * dt * 0.3) auto.rapidez = 0;
      if (posicion.y < -10) {
        posicion.copy(ultimoSuelo);
        velocidad.set(0, 0, 0);
        auto.rapidez = 0;
      }

      for (const rueda of ruedas) rueda.rotation.x += (auto.rapidez * dt) / 0.55;
      ruedas[0].rotation.y = ruedas[1].rotation.y = -doblar * 0.4;
      colocar();
    },
    detener() {
      auto.rapidez = 0;
      velocidad.set(0, 0, 0);
      ruedas[0].rotation.y = ruedas[1].rotation.y = 0;
    },
  };

  function colocar(): void {
    modelo.position.copy(posicion);
    modelo.rotation.y = auto.rumbo;
    actualizarCaja();
  }
  colocar();
  return auto;
}
