const $ = (s) => document.querySelector(s);
const SVG = 'http://www.w3.org/2000/svg';
let dias = 30;

const corta = (iso) => iso.split('-').reverse().slice(0, 2).join('/');
const completa = (iso) => iso.split('-').reverse().join('/');

function mostrarIngreso(mensaje = '') {
  $('#panel').hidden = true;
  $('#ingreso').hidden = false;
  $('#error').textContent = mensaje;
  $('#clave').focus();
}

function fila(celdas) {
  const tr = document.createElement('tr');
  for (const texto of celdas) tr.append(Object.assign(document.createElement('td'), { textContent: texto }));
  return tr;
}

function dibujar(lista) {
  const svg = $('#grafico');
  const maximo = Math.max(1, ...lista.map((d) => d.personas));
  const paso = 600 / lista.length;
  svg.replaceChildren(...lista.map((d, i) => {
    const g = document.createElementNS(SVG, 'g');
    const texto = `${completa(d.fecha)}: ${d.personas} personas, ${d.visitas} visitas, ${d.consultas} consultas`;
    g.setAttribute('tabindex', '0');
    g.setAttribute('aria-label', texto);

    const zona = document.createElementNS(SVG, 'rect');
    Object.entries({ x: paso * i, y: 0, width: paso, height: 200 }).forEach(([k, v]) => zona.setAttribute(k, v));

    const x = paso * i + 1;
    const ancho = Math.max(1, paso - 2);
    const alto = d.personas ? Math.max(3, (d.personas / maximo) * 190) : 0;
    const r = Math.min(4, ancho / 2, alto);
    const barra = document.createElementNS(SVG, 'path');
    barra.setAttribute('d', `M${x} 200v${r - alto}q0 ${-r} ${r} ${-r}h${ancho - 2 * r}q${r} 0 ${r} ${r}V200z`);

    const titulo = document.createElementNS(SVG, 'title');
    titulo.textContent = texto;
    g.append(titulo, zona, barra);
    for (const evento of ['pointerenter', 'focus', 'click']) {
      g.addEventListener(evento, () => { $('#detalle').textContent = texto; });
    }
    return g;
  }));
  $('#desde').textContent = corta(lista[0].fecha);
  $('#hasta').textContent = `${corta(lista.at(-1).fecha)} · máximo ${Math.max(...lista.map((d) => d.personas))}`;
}

async function cargar() {
  const res = await fetch(`/api/stats?dias=${dias}`);
  if (res.status === 401) return mostrarIngreso();
  const datos = await res.json();
  if (!res.ok) return mostrarIngreso(datos.error);

  try { localStorage.setItem('noContar', '1'); } catch { /* sin guardado */ }
  $('#ingreso').hidden = true;
  $('#panel').hidden = false;
  for (const k of ['personas', 'visitas', 'consultas']) $(`#t-${k}`).textContent = datos.totales[k];
  dibujar(datos.dias);
  $('#tabla-dias').replaceChildren(
    ...datos.dias.toReversed().map((d) => fila([completa(d.fecha), d.personas, d.visitas, d.consultas])),
  );
  $('#sin-consultas').hidden = datos.fechas.length > 0;
  $('#tabla-fechas').hidden = datos.fechas.length === 0;
  $('#tabla-fechas tbody').replaceChildren(...datos.fechas.map((f) => fila([
    corta(f.llegada),
    corta(f.salida),
    f.ninos ? `${f.adultos} + ${f.ninos}` : String(f.adultos),
    corta(f.consultada),
  ])));
}

const sinConexion = () => mostrarIngreso('No se pudo conectar. Revisá la conexión y probá de nuevo.');

$('#ingreso').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ clave: $('#clave').value }),
    });
    if (!res.ok) return mostrarIngreso((await res.json()).error);
    $('#clave').value = '';
    await cargar();
  } catch {
    sinConexion();
  }
});

$('#salir').addEventListener('click', async () => {
  await fetch('/api/logout', { method: 'POST' });
  mostrarIngreso();
});

for (const boton of document.querySelectorAll('[data-dias]')) {
  boton.addEventListener('click', () => {
    dias = Number(boton.dataset.dias);
    document.querySelectorAll('[data-dias]').forEach((b) => b.setAttribute('aria-pressed', String(b === boton)));
    cargar().catch(sinConexion);
  });
}

cargar().catch(sinConexion);
