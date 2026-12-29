import type { Progreso } from '../core/guardado';
import { hablar, hablarFrases } from '../core/voz';
import { CIUDADES } from '../data/ciudades';
import { PALABRAS } from '../data/palabras';
import { DOMINIO_MAXIMO } from '../missions/palabras';
import { rango, siguienteRango } from '../missions/rango';
import { banderaSvg } from './banderas';
import { boton, elemento, limpiar } from './pantallas';

// Pasaporte: muestra lo aprendido (ciudades visitadas y palabras en inglés). Todo se
// puede tocar para volver a escucharlo, así también sirve para repasar.

/** Rango actual y barra hacia el siguiente. */
export function barraRango(puntos: number): HTMLElement {
  const caja = elemento('div', 'barra-rango');
  const siguiente = siguienteRango(puntos);
  const barra = elemento('div', 'barra');
  const relleno = elemento('div', 'barra-relleno');
  relleno.style.width = `${Math.round((siguiente?.avance ?? 1) * 100)}%`;
  barra.append(relleno);
  caja.append(
    elemento('strong', '', `🎖️ ${rango(puntos)}`),
    barra,
    elemento(
      'small',
      '',
      siguiente
        ? `Te ${siguiente.faltan === 1 ? 'falta 1 punto' : `faltan ${siguiente.faltan} puntos`} para ${siguiente.nombre}`
        : '¡El rango más alto!',
    ),
  );
  return caja;
}

export function mostrarPasaporte(progreso: Progreso, alCerrar: () => void): void {
  limpiar();
  const ventana = elemento('div', 'ventana pasaporte');
  ventana.append(elemento('p', 'subtitulo', '🛂 Tu pasaporte'), barraRango(progreso.puntosMaximos));

  const ciudades = Object.values(CIUDADES);
  ventana.append(elemento('p', 'etiqueta', `Sellos: ${progreso.sellos.length} de ${ciudades.length}`));
  const sellos = elemento('div', 'sellos');
  for (const c of ciudades) {
    const visitada = progreso.sellos.includes(c.id);
    const sello = boton('', () => hablar(visitada ? `${c.nombre}. ${c.datoCurioso}` : 'Todavía no visitas esta ciudad.'));
    sello.classList.add('sello');
    sello.classList.toggle('sin-visitar', !visitada);
    if (visitada) {
      const bandera = elemento('span', '');
      bandera.innerHTML = banderaSvg(c.id);
      sello.append(bandera, elemento('span', '', `${c.icono} ${c.nombre}`));
    } else {
      sello.append(elemento('span', 'sello-duda', '?'), elemento('span', '', 'Por descubrir'));
    }
    sellos.append(sello);
  }
  ventana.append(sellos);

  const aprendidas = PALABRAS.filter((p) => progreso.palabras[p.id]);
  ventana.append(elemento('p', 'etiqueta', `Palabras en inglés: ${aprendidas.length} de ${PALABRAS.length}`));
  const fichas = elemento('div', 'fichas-palabras');
  for (const p of aprendidas) {
    const dominio = progreso.palabras[p.id];
    const ficha = boton('', () => hablarFrases([{ texto: p.en, ingles: true }, { texto: p.es }]));
    ficha.classList.add('ficha-palabra');
    ficha.append(
      elemento('span', 'palabra-emoji', p.emoji),
      elemento('strong', '', p.en),
      elemento('span', '', p.es),
      elemento('span', 'dominio', '★'.repeat(dominio) + '☆'.repeat(DOMINIO_MAXIMO - dominio)),
    );
    fichas.append(ficha);
  }
  if (!aprendidas.length) fichas.append(elemento('p', 'texto', 'Habla con los testigos para aprender palabras.'));
  ventana.append(fichas);

  const botones = elemento('div', 'botones');
  botones.append(
    boton('Volver', () => {
      limpiar();
      alCerrar();
    }),
  );
  ventana.append(botones);
  document.getElementById('ui')!.append(ventana);
  hablar(`Tu pasaporte. Eres ${rango(progreso.puntosMaximos)}.`);
}
