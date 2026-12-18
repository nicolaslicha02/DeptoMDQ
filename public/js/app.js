import { validarConsulta, mensajeConsulta, mensajeSinFechas, resumenEstadia, urlWhatsApp } from './consulta.js';

const $ = (s) => document.querySelector(s);

// Fecha local en formato AAAA-MM-DD.
const fechaLocal = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hoy = fechaLocal();

// Guardado del navegador; en modo privado puede fallar y no tiene que romper la página.
const leer = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin guardado */ } };

// Contador de visitas. No guarda datos personales; tu propio navegador no cuenta una vez que entraste al panel.
function registrar(evento) {
  if (leer('noContar')) return;
  fetch('/api/evento', {
    method: 'POST', keepalive: true,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(evento),
  }).catch(() => { /* si el contador falla, la página sigue igual */ });
}

registrar({ tipo: 'visita', nuevo: leer('ultimaVisita') !== hoy });
guardar('ultimaVisita', hoy);

/* Consulta por WhatsApp */
const form = $('#form');
const { llegada, salida, adultos, ninos } = form.elements;
llegada.min = hoy;
salida.min = hoy;

const datos = () => ({
  llegada: llegada.value,
  salida: salida.value,
  adultos: Number(adultos.value),
  ninos: Number(ninos.value),
});

const SIN_DATOS = $('#mensaje').textContent;
const LIMITES = { adultos: [1, 4], ninos: [0, 2] };

// Muestra en negrita lo que WhatsApp va a mostrar en negrita (*así*).
function mostrarMensaje(texto) {
  $('#mensaje').replaceChildren(...texto.split('*').map((parte, i) =>
    i % 2 ? Object.assign(document.createElement('strong'), { textContent: parte }) : parte));
}

function actualizar() {
  if (llegada.value) {
    const siguiente = new Date(`${llegada.value}T12:00:00`);
    siguiente.setDate(siguiente.getDate() + 1);
    salida.min = fechaLocal(siguiente);
  }
  $('#error').textContent = '';
  llegada.removeAttribute('aria-invalid');
  salida.removeAttribute('aria-invalid');

  for (const boton of form.querySelectorAll('[data-contar]')) {
    const [min, max] = LIMITES[boton.dataset.contar];
    const nuevo = Number(form.elements[boton.dataset.contar].value) + Number(boton.dataset.paso);
    boton.disabled = nuevo < min || nuevo > max;
  }

  const d = datos();
  const completa = !validarConsulta(d, hoy);
  $('#resumen').hidden = !completa;
  $('#resumen').textContent = completa ? resumenEstadia(d) : '';
  mostrarMensaje(completa ? mensajeConsulta(d) : SIN_DATOS);
}

form.addEventListener('input', actualizar);
form.addEventListener('click', (e) => {
  const boton = e.target.closest('[data-contar]');
  if (!boton) return;
  const campo = form.elements[boton.dataset.contar];
  campo.value = Number(campo.value) + Number(boton.dataset.paso);
  actualizar();
});
// Tocar en cualquier parte del casillero abre el calendario.
for (const campo of [llegada, salida]) {
  campo.addEventListener('click', () => { try { campo.showPicker(); } catch { /* el navegador abre el suyo */ } });
}
actualizar();
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const d = datos();
  const error = validarConsulta(d, hoy);
  if (error) {
    $('#error').textContent = error;
    const campo = !d.llegada || d.llegada < hoy ? llegada : salida;
    campo.setAttribute('aria-invalid', 'true');
    campo.focus();
    return;
  }
  registrar({ tipo: 'consulta', ...d });
  location.href = urlWhatsApp(mensajeConsulta(d));
});
$('#sin-fechas').href = urlWhatsApp(mensajeSinFechas());
$('#sin-fechas').addEventListener('click', () => registrar({ tipo: 'consulta' }));

/* Botón fijo: visible mientras no se ven ni la portada ni el formulario */
const enPantalla = new Set();
const observador = new IntersectionObserver((cambios) => {
  for (const c of cambios) enPantalla[c.isIntersecting ? 'add' : 'delete'](c.target);
  $('#barra').hidden = enPantalla.size > 0;
});
[$('.portada'), $('#consulta')].forEach((el) => observador.observe(el));

/* Visor de fotos */
const visor = $('#visor');
const fotos = [...document.querySelectorAll('.foto')];
let actual = 0;

function mostrar(i) {
  actual = (i + fotos.length) % fotos.length;
  const img = fotos[actual].querySelector('img');
  $('#visor-img').src = img.src;
  $('#visor-img').alt = img.alt;
  $('#visor-texto').textContent = fotos[actual].querySelector('span').textContent;
}

fotos.forEach((f, i) => f.addEventListener('click', () => { mostrar(i); visor.showModal(); }));
visor.addEventListener('click', (e) => {
  const paso = e.target.dataset.paso;
  if (paso) mostrar(actual + Number(paso));
  else if (e.target === visor || 'cerrar' in e.target.dataset) visor.close();
});
visor.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') mostrar(actual - 1);
  if (e.key === 'ArrowRight') mostrar(actual + 1);
});

$('#anio').textContent = new Date().getFullYear();
