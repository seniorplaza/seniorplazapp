// Icono adaptativo nítido de seniorplazapp.
//
// El foreground adaptativo de Android es un lienzo de 108 dp
// (108/162/216/324/432 px según densidad). Generarlo a tamaño de icono
// clásico (48 dp) hacía que Android lo estirase x2,25 y se viese borroso.
//
// Los PNG ya generados viven en assets/icono-android/*.png.b64 (base64 para
// poder publicarlos con la herramienta de GitHub, que solo acepta texto) y
// este hook de capacitor:sync:after los instala en el proyecto Android.
// El recurso se llama ic_launcher_foreground_nitido a propósito: el workflow
// de la nube regenera ic_launcher_foreground a tamaño clásico DESPUÉS del
// cap sync, y con otro nombre no puede pisar el nítido.
//
// Diseño/fondo/escala: los de siempre. Origen www/ICONO APP/SP AZUL.svg
// (exportado a SP AZUL.png 1024x1024), foreground con el logo al 72% del
// lienzo centrado y fondo #0A0F1E. Ver assets/icono-android/README.md.
const fs = require('fs');
const path = require('path');

const raiz = path.resolve(__dirname, '..');
const res = path.join(raiz, 'android', 'app', 'src', 'main', 'res');
if (!fs.existsSync(res)) {
  console.log('[icono-nitido] sin proyecto Android, nada que hacer');
  process.exit(0);
}

const densidades = [
  ['mdpi', 108, 48],
  ['hdpi', 162, 72],
  ['xhdpi', 216, 96],
  ['xxhdpi', 324, 144],
  ['xxxhdpi', 432, 192],
];

function leerPng(rel, esperado) {
  const b64 = fs.readFileSync(path.join(raiz, rel), 'utf8');
  const buf = Buffer.from(b64.replace(/\s+/g, ''), 'base64');
  const firma = buf.subarray(0, 8).toString('hex');
  if (firma !== '89504e470d0a1a0a') throw new Error(rel + ': no es PNG');
  const ancho = buf.readUInt32BE(16);
  const alto = buf.readUInt32BE(20);
  if (ancho !== esperado || alto !== esperado) {
    throw new Error(rel + ': ' + ancho + 'x' + alto + ', esperado ' + esperado + 'x' + esperado);
  }
  return buf;
}

for (const [densidad, tamForeground, tamClasico] of densidades) {
  const destino = path.join(res, 'mipmap-' + densidad);
  fs.mkdirSync(destino, { recursive: true });
  const foreground = leerPng(
    'assets/icono-android/mipmap-' + densidad + '/ic_launcher_foreground_nitido.png.b64',
    tamForeground
  );
  fs.writeFileSync(path.join(destino, 'ic_launcher_foreground_nitido.png'), foreground);
  const clasico = leerPng(
    'assets/icono-android/mipmap-' + densidad + '/ic_launcher.png.b64',
    tamClasico
  );
  fs.writeFileSync(path.join(destino, 'ic_launcher.png'), clasico);
  fs.writeFileSync(path.join(destino, 'ic_launcher_round.png'), clasico);
}

const xmlAdaptativo = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground_nitido"/>
</adaptive-icon>
`;
const anydpi = path.join(res, 'mipmap-anydpi-v26');
fs.mkdirSync(anydpi, { recursive: true });
fs.writeFileSync(path.join(anydpi, 'ic_launcher.xml'), xmlAdaptativo);
fs.writeFileSync(path.join(anydpi, 'ic_launcher_round.xml'), xmlAdaptativo);

const values = path.join(res, 'values');
fs.mkdirSync(values, { recursive: true });
fs.writeFileSync(
  path.join(values, 'ic_launcher_background.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#0A0F1E</color>
</resources>
`
);
console.log('[icono-nitido] foreground adaptativo 108/162/216/324/432 instalado');
