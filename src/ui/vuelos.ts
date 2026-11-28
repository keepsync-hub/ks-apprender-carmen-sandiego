import { sonar } from '../core/sonido';
import { hablar } from '../core/voz';
import { CIUDADES } from '../data/ciudades';
import type { IdCiudad } from '../data/tipos';
import { banderaSvg, imagenPista } from './banderas';
import { boton, elemento, limpiar } from './pantallas';

// Tablero de salidas del aeropuerto: Carmen elige a qué país volar. Si el ladrón no
// fue allá, igual se viaja y se descubre al llegar (como en el juego de 1985).

export interface OpcionesVuelos {
  /** Ciudad donde está el aeropuerto. */
  aqui: IdCiudad;
  destinos: IdCiudad[];
  /** Destinos ya visitados donde el ladrón no estaba. */
  descartados: IdCiudad[];
  aprendiz: boolean;
  /** Imágenes de las pistas de destino, para comparar con las tarjetas. */
  pistas: string[];
  alElegir: (destino: IdCiudad) => void;
  alCancelar: () => void;
}

export function mostrarVuelos(opciones: OpcionesVuelos): void {
  limpiar();
  const ventana = elemento('div', 'ventana ventana-mapa ventana-vuelos');
  const aqui = CIUDADES[opciones.aqui];
  ventana.append(
    elemento('p', 'cartel-salidas', '✈ SALIDAS'),
    elemento('p', 'subtitulo', `Aeropuerto de ${aqui.nombre}`),
  );
  if (opciones.pistas.length) {
    const tira = elemento('div', 'tira-pistas');
    tira.append(elemento('span', 'etiqueta', 'Tus pistas:'), ...opciones.pistas.map(imagenPista));
    ventana.append(tira);
  }

  const lista = elemento('div', 'tarjetas-destino lista-vuelos');
  opciones.destinos.forEach((id, i) => {
    const c = CIUDADES[id];
    const descartado = opciones.descartados.includes(id);
    const tarjeta = boton('', () => {
      if (lista.classList.contains('volando')) return;
      lista.classList.add('volando');
      tarjeta.classList.add('correcta');
      sonar('fanfarria');
      opciones.alElegir(id);
    });
    tarjeta.classList.add('tarjeta-destino', 'tarjeta-vuelo');
    tarjeta.replaceChildren();
    const bandera = elemento('span', 'tarjeta-bandera');
    bandera.innerHTML = banderaSvg(id);
    tarjeta.append(
      bandera,
      elemento('span', 'tarjeta-icono', c.icono),
      elemento('span', 'tarjeta-nombre', opciones.aprendiz ? c.pais : `${c.nombre}, ${c.pais}`),
      elemento('span', 'tarjeta-vuelo-numero', descartado ? 'Ya fuiste: no estaba' : `Vuelo CS-${101 + i * 7} · Puerta ${i + 1}`),
    );
    if (descartado) {
      tarjeta.disabled = true;
      tarjeta.classList.add('equivocada');
    }
    lista.append(tarjeta);
  });
  ventana.append(lista);

  const botones = elemento('div', 'botones');
  botones.append(boton('Seguir buscando pistas', () => {
    limpiar();
    opciones.alCancelar();
  }));
  ventana.append(botones);
  document.getElementById('ui')!.append(ventana);
  hablar(
    opciones.aprendiz
      ? '¿A qué país vamos? Mira tus pistas.'
      : '¿A qué país viajó el ladrón? Compara tus pistas con los destinos y elige un vuelo.',
  );
}
