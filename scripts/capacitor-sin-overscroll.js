// Desactiva el estiramiento overscroll del WebView Android, que
// deformaba y duplicaba visualmente tarjetas al tirar hacia abajo.
// El pull-to-refresh propio sigue funcionando por eventos táctiles.
const fs = require('fs');
const path = require('path');
const root = process.cwd();
const config = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8'));
const appId = String(config.appId || '').trim();
const mainPath = path.join(root, 'android/app/src/main/java', ...appId.split('.'), 'MainActivity.java');
if (!fs.existsSync(mainPath)) throw new Error('No existe MainActivity.java; overscroll no desactivado.');
let s = fs.readFileSync(mainPath, 'utf8');
if (!s.includes('OVER_SCROLL_NEVER')) {
  if (!s.includes('import android.view.View;')) {
    s = s.replace('import com.getcapacitor.BridgeActivity;',
      'import android.view.View;\nimport com.getcapacitor.BridgeActivity;');
  }
  const linea = '        getBridge().getWebView().setOverScrollMode(View.OVER_SCROLL_NEVER);\n';
  if (!s.includes('super.onCreate(savedInstanceState);')) {
    throw new Error('MainActivity sin super.onCreate; overscroll no desactivado.');
  }
  s = s.replace('super.onCreate(savedInstanceState);',
    'super.onCreate(savedInstanceState);\n' + linea.trimEnd());
  fs.writeFileSync(mainPath, s);
}
if (!fs.readFileSync(mainPath, 'utf8').includes('setOverScrollMode(View.OVER_SCROLL_NEVER)')) {
  throw new Error('No se pudo verificar OVER_SCROLL_NEVER en MainActivity.java.');
}
console.log('Overscroll del WebView desactivado');
