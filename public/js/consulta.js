export const TELEFONO = '5492245402684';

const DIA_MS = 86_400_000;

export const noches = (llegada, salida) => Math.round((Date.parse(salida) - Date.parse(llegada)) / DIA_MS);

export function validarConsulta({ llegada, salida }, hoy) {
  if (!llegada) return 'Elegí la fecha de llegada.';
  if (!salida) return 'Elegí la fecha de salida.';
  if (llegada < hoy) return 'La llegada no puede ser anterior a hoy.';
  if (salida <= llegada) return 'La salida tiene que ser después de la llegada.';
  return null;
}

const formato = (opciones) => {
  const f = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC', ...opciones });
  return (iso) => f.format(new Date(iso)).replace(',', '');
};
const fechaConAnio = formato({ year: 'numeric' });
const fechaCorta = formato({});

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const SALUDO = 'Hola Laura, ¿cómo estás?';

// Lo que escribe la persona va dentro del mensaje: se sacan los símbolos con los que WhatsApp
// da formato (* _ ~ `), los renglones y los espacios de más, y se corta a 40 letras.
export const limpiarNombre = (texto) =>
  String(texto ?? '').replace(/[*_~`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40).trim();

const presentacion = (nombre) => {
  const n = limpiarNombre(nombre);
  return n ? `Soy *${n}*. ` : '';
};

export const resumenEstadia = ({ llegada, salida }) =>
  `${plural(noches(llegada, salida), 'noche', 'noches')}: del ${fechaCorta(llegada)} al ${fechaCorta(salida)}`;

// Los *asteriscos* se ven en negrita en WhatsApp.
export function mensajeConsulta({ llegada, salida, adultos, ninos, nombre }) {
  const personas = [plural(adultos, 'adulto', 'adultos')];
  if (ninos > 0) personas.push(`${plural(ninos, 'chico', 'chicos')} ${ninos === 1 ? 'menor' : 'menores'} de 12 años`);
  const n = noches(llegada, salida);
  return [
    SALUDO,
    '',
    `${presentacion(nombre)}Quiero consultar por el departamento de Mar del Plata.`,
    '',
    `*${n === 1 ? 'Es' : 'Son'} ${plural(n, 'noche', 'noches')}*`,
    `Desde el *${fechaConAnio(llegada)}*`,
    `Hasta el *${fechaConAnio(salida)}*`,
    '',
    `Somos *${personas.join(' y ')}*.`,
    '',
    '¿Está disponible? ¡Muchas gracias!',
  ].join('\n');
}

export const mensajeSinFechas = (nombre) =>
  `${SALUDO}\n\n${presentacion(nombre)}Vi la página del departamento de Mar del Plata y quiero hacerte una consulta.`;

export const urlWhatsApp = (mensaje) => `https://wa.me/${TELEFONO}?text=${encodeURIComponent(mensaje)}`;
