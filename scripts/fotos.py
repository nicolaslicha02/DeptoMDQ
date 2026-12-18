# Prepara las fotos para la web: luz, color, encuadre y tamaño. No borra ni agrega nada en la imagen.
# Al guardarlas se quitan los datos ocultos del celular (incluida la ubicación GPS).
#   python scripts/fotos.py   (necesita: pip install pillow numpy)
from pathlib import Path
import numpy as np
from PIL import Image, ImageEnhance, ImageOps

RAIZ = Path(__file__).resolve().parent.parent
SALIDA = RAIZ / "public" / "img"

def abrir(ruta):
    return ImageOps.exif_transpose(Image.open(RAIZ / ruta)).convert("RGB")

def balance(im, fuerza):
    """Quita el tinte usando como referencia las zonas claras (paredes y techo)."""
    a = np.asarray(im, dtype=np.float32)
    luz = a.mean(axis=2)
    claras = a[(luz > np.percentile(luz, 80)) & (luz < 250)]
    ganancia = 1 + (claras.mean() / claras.mean(axis=0) - 1) * fuerza
    return Image.fromarray(np.clip(a * ganancia, 0, 255).astype(np.uint8))

def luz(im, sombras):
    """Levanta las zonas oscuras sin quemar las claras."""
    a = np.asarray(im, dtype=np.float32) / 255
    y = a.mean(axis=2, keepdims=True)
    a = a * (1 + sombras * (1 - y) ** 2 * 2)
    return Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8))

def guardar(im, nombre, ancho, calidad=80):
    if im.width > ancho:
        im = im.resize((ancho, round(im.height * ancho / im.width)), Image.LANCZOS)
    im.save(SALIDA / nombre, quality=calidad, optimize=True, progressive=True)
    print(f"{nombre}: {im.size} {(SALIDA / nombre).stat().st_size // 1024} KB")

def interior(origen, nombre, sombras, tinte=0.8, color=1.04, recorte=None, ancho=1600):
    im = abrir(origen)
    if recorte:
        w, h = im.size
        im = im.crop((int(recorte[0] * w), int(recorte[1] * h), int(recorte[2] * w), int(recorte[3] * h)))
    im = luz(balance(im, tinte), sombras)
    im = ImageEnhance.Contrast(im).enhance(1.05)
    im = ImageEnhance.Color(im).enhance(color)
    # Sin filtro de nitidez: en fotos comprimidas por WhatsApp marca los "cuadraditos".
    guardar(im, nombre, ancho, 92)

def playa(origen, nombre, ancho, color=1.08, sombras=0.08, recorte=None, calidad=78, giro=0):
    im = abrir(origen)
    if giro:
        # Endereza el horizonte (grados, antihorario) y recorta las esquinas vacías que deja el giro.
        w, h = im.size
        im = im.rotate(giro, resample=Image.BICUBIC)
        im = im.crop((int(w * 0.02), int(h * 0.02), int(w * 0.98), int(h * 0.98)))
    if recorte:
        w, h = im.size
        im = im.crop((int(recorte[0] * w), int(recorte[1] * h), int(recorte[2] * w), int(recorte[3] * h)))
    im = ImageEnhance.Color(luz(im, sombras)).enhance(color)
    guardar(im, nombre, ancho, calidad)

SALIDA.mkdir(parents=True, exist_ok=True)
O = "fotos-originales/"
interior(O + "living-1.jpeg", "living.jpg", 0.22, recorte=(0, 0, 0.76, 1))
interior(O + "living-2.jpeg", "living-tv.jpg", 0.22)
interior("1000086133.jpg", "dormitorio-cama.jpg", 0.1, 0.7, ancho=1200)
interior(O + "cocina.jpeg", "cocina.jpg", 0.12, 0.35)
interior(O + "bano.jpeg", "bano.jpg", 0.55, 0.35)

# La portada va grande: en pantallas QHD o 4K (y en celulares) una foto chica se ve pixelada.
playa("1000084901.jpg", "portada.jpg", 1920, calidad=82, giro=1.4)
playa("1000084901.jpg", "portada-grande.jpg", 3200, calidad=82, giro=1.4)
playa("1000084902.jpg", "portada-celular.jpg", 1600, calidad=80)
playa("1000077991.jpg", "atardecer.jpg", 1100)
playa("1000077310.jpg", "acantilados.jpg", 1100, sombras=0.14)
playa("1000079009.jpg", "escollera.jpg", 1100, color=1.02)
playa("1000078307.jpg", "costa.jpg", 1100)

# Versiones grandes: se descargan solo cuando alguien abre la foto.
for origen, nombre in [("1000077991.jpg", "atardecer"), ("1000077310.jpg", "acantilados"), ("1000079009.jpg", "escollera"), ("1000078307.jpg", "costa")]:
    playa(origen, f"{nombre}-grande.jpg", 2000, color=1.02 if nombre == "escollera" else 1.08, sombras=0.14 if nombre == "acantilados" else 0.08, calidad=80)
interior("1000086133.jpg", "dormitorio-cama-grande.jpg", 0.1, 0.7, ancho=2000)

# Foto para la vista previa cuando se comparte el link (WhatsApp la muestra de 1200x630, y pesa poco para que cargue al instante).
playa("1000084901.jpg", "compartir.jpg", 1200, calidad=80, giro=1.4, recorte=(0, 0.12, 1, 0.82))
