# Icono Android nítido

Foreground adaptativo a 108 dp (108/162/216/324/432 px) para que Android
no lo estire x2,25 como pasaba con el foreground clásico de 48 dp, que se
veía borroso en el móvil.

- Diseño: el SP de siempre, sin tocar. Origen `www/ICONO APP/SP AZUL.svg`,
  exportado a `www/ICONO APP/SP AZUL.png` (1024x1024).
- Escala: logo al 72% del lienzo, centrado (la misma de antes).
- Fondo adaptativo: `#0A0F1E`.
- Los PNG van en base64 (`.png.b64`) porque la herramienta de publicación
  de GitHub solo acepta texto; `scripts/capacitor-icono-nitido.js` los
  decodifica en cada `cap sync` y los instala como
  `ic_launcher_foreground_nitido` (nombre distinto para que el workflow de
  la nube, que regenera `ic_launcher_foreground` a tamaño clásico después
  del sync, no lo pise). También instala `ic_launcher`/`ic_launcher_round`
  clásicos (48/72/96/144/192) regenerados desde el original.

Para regenerar los assets desde el original:

```python
from PIL import Image
import base64, io, os
src = Image.open("www/ICONO APP/SP AZUL.png").convert("RGBA")
for name, fg_size, legacy in [("mdpi",108,48),("hdpi",162,72),
        ("xhdpi",216,96),("xxhdpi",324,144),("xxxhdpi",432,192)]:
    fg = Image.new("RGBA", (fg_size, fg_size), (0,0,0,0))
    inner = int(fg_size * 0.72)
    fg.paste(src.resize((inner, inner), Image.LANCZOS),
             ((fg_size-inner)//2, (fg_size-inner)//2))
    for im, fn in [(fg, "ic_launcher_foreground_nitido.png.b64"),
                   (src.resize((legacy, legacy), Image.LANCZOS),
                    "ic_launcher.png.b64")]:
        buf = io.BytesIO(); im.save(buf, format="PNG", optimize=True)
        d = f"assets/icono-android/mipmap-{name}"; os.makedirs(d, exist_ok=True)
        open(os.path.join(d, fn), "w").write(base64.encodebytes(buf.getvalue()).decode())
```
