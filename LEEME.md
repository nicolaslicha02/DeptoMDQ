# Departamento en Mar del Plata

## Probar en tu compu
1. Abrí una terminal en esta carpeta.
2. La primera vez: `npm install`
3. `npm run dev`
4. Página: http://localhost:8888 · Panel: http://localhost:8888/admin/

### Verla en el celular
`npm run celular` y abrí en el teléfono la dirección que aparece en "En el celular". El teléfono tiene que estar en el mismo WiFi. Si Windows pregunta, permitilo solo en redes privadas.

Sin teléfono: en Chrome o Edge apretá F12 y después Ctrl+Shift+M.

La clave del panel local está en el archivo `.env` (renglón `ADMIN_PASSWORD`).
Abrir `index.html` con doble clic no funciona: hay que usar `npm run dev`.

## Publicar en Netlify
1. Netlify tiene que publicar desde el repositorio de GitHub (arrastrar la carpeta no alcanza para el panel).
2. En Netlify, en las variables de entorno del sitio, crear:
   - `ADMIN_PASSWORD`: tu clave, de 12 caracteres o más. Usá una distinta a la de tu compu.
   - `SESSION_SECRET`: un texto al azar de 32 caracteres o más. Para generarlo:
     `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`
3. Subir los cambios a GitHub.

Nunca escribas las claves en el código: el repositorio es público.

## Dónde cambiar cada cosa
- Textos: `public/index.html`
- Fotos: la lista está en `scripts/fotos.py`; corré `python scripts/fotos.py` para retocarlas y achicarlas (las originales del celular no se suben a GitHub)
- Colores y diseño: `public/css/styles.css`
- Número de WhatsApp y mensaje: `public/js/consulta.js` (el enlace "Preguntar sin fechas" está en `index.html`)

## Pruebas
`npm test`
