import { sonar } from '../core/sonido';
import { hablar } from '../core/voz';
import { CIUDADES } from '../data/ciudades';
import { banderaSvg } from './banderas';
import { boton, elemento, limpiar } from './pantallas';

// Atlas de viaje: banderas, comidas y lugares de cada ciudad. Las pistas no dan la
// respuesta; aquí se investiga y se compara, que es donde se aprende geografía.

export function mostrarAtlas(alCerrar: () => void): void {
  limpiar();
  const ventana = elemento('div', 'ventana atlas');
  ventana.append(
    elemento('p', 'subtitulo', '🌎 Atlas de viaje'),
    elemento('p', 'etiqueta', 'Busca la bandera, la comida o el lugar de tus pistas.'),
  );
  const lista = elemento('div', 'lista-atlas');
  const ciudades = Object.values(CIUDADES).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  for (const c of ciudades) {
    const entrada = elemento('button', 'boton entrada-atlas');
    entrada.addEventListener('click', () => {
      sonar('clic');
      hablar(`${c.nombre}, ${c.pais}. ${c.atlas.join(', ')}.`);
    });
    const bandera = elemento('span', '');
    bandera.innerHTML = banderaSvg(c.id);
    const textos = elemento('span', 'entrada-textos');
    textos.append(
      elemento('strong', '', `${c.icono} ${c.nombre}`),
      elemento('span', '', c.pais),
      elemento('small', '', c.atlas.join(' · ')),
    );
    entrada.append(bandera, textos);
    lista.append(entrada);
  }
  const botones = elemento('div', 'botones');
  botones.append(
    boton('Volver', () => {
      limpiar();
      alCerrar();
    }),
  );
  ventana.append(lista, botones);
  document.getElementById('ui')!.append(ventana);
  hablar('Atlas de viaje. Busca lo que dicen tus pistas.');
}
