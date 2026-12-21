// Inyecta el contador nativo de recordatorio en el proyecto Android
// que Capacitor genera en cada compilación (el workflow hace
// `cap add android` + `cap sync android`, y este script corre en el
// hook capacitor:sync:after). Sin tocar .github/workflows:
//  - copia native-contador/*.java a .../java/<appId>/contador/
//  - añade POST_PROMOTED_NOTIFICATIONS y el receiver al manifiesto
//  - registra el plugin en MainActivity
// Falla la compilación si algo no queda verificado, en vez de
// entregar una APK sin contador en silencio.
const fs = require('fs');
const path = require('path');

const root = process.cwd();
const config = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8'));
const appId = String(config.appId || '').trim();
if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/i.test(appId)) {
  throw new Error('appId no válido para el contador nativo: ' + appId);
}

const androidMain = path.join(root, 'android/app/src/main');
const manifestPath = path.join(androidMain, 'AndroidManifest.xml');
if (!fs.existsSync(manifestPath)) {
  throw new Error('No existe AndroidManifest.xml; contador nativo no inyectado.');
}

// 1) Fuentes Java con el paquete real de la app.
const srcDir = path.join(root, 'native-contador');
const dstDir = path.join(androidMain, 'java', ...appId.split('.'), 'contador');
fs.mkdirSync(dstDir, { recursive: true });
const fuentes = ['ContadorNotificacion.java', 'ContadorReceiver.java', 'ContadorRecordatorioPlugin.java'];
for (const nombre of fuentes) {
  const origen = path.join(srcDir, nombre);
  if (!fs.existsSync(origen)) throw new Error('Falta la fuente del contador: ' + nombre);
  const codigo = fs.readFileSync(origen, 'utf8').split('__APP_ID__').join(appId);
  fs.writeFileSync(path.join(dstDir, nombre), codigo);
  if (!fs.readFileSync(path.join(dstDir, nombre), 'utf8').includes('package ' + appId + '.contador;')) {
    throw new Error('Paquete no verificado en ' + nombre);
  }
}

// 2) Manifiesto: permiso de notificación promocionada (Live Update),
//    arranque tras reinicio y el receiver del contador.
let manifest = fs.readFileSync(manifestPath, 'utf8');
const permisos = [
  'android.permission.POST_PROMOTED_NOTIFICATIONS',
  'android.permission.RECEIVE_BOOT_COMPLETED',
];
for (const permiso of permisos) {
  if (!manifest.includes(permiso)) {
    manifest = manifest.replace('<application',
      '    <uses-permission android:name="' + permiso + '" />\n\n    <application', 1);
  }
}
const receiver = [
  '        <receiver',
  '            android:name="' + appId + '.contador.ContadorReceiver"',
  '            android:exported="false">',
  '            <intent-filter>',
  '                <action android:name="android.intent.action.BOOT_COMPLETED" />',
  '                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />',
  '            </intent-filter>',
  '        </receiver>',
].join('\n');
if (!manifest.includes('ContadorReceiver')) {
  const appEnd = manifest.lastIndexOf('</application>');
  if (appEnd < 0) throw new Error('AndroidManifest.xml sin </application>; receiver no registrado.');
  manifest = manifest.slice(0, appEnd) + receiver + '\n    ' + manifest.slice(appEnd);
}
fs.writeFileSync(manifestPath, manifest);
const manifestFinal = fs.readFileSync(manifestPath, 'utf8');
for (const esperado of permisos.concat(['ContadorReceiver'])) {
  if (!manifestFinal.includes(esperado)) {
    throw new Error('No se pudo verificar ' + esperado + ' en AndroidManifest.xml.');
  }
}

// 3) Registro del plugin en MainActivity.
const mainActivityPath = path.join(androidMain, 'java', ...appId.split('.'), 'MainActivity.java');
if (!fs.existsSync(mainActivityPath)) {
  throw new Error('No existe MainActivity.java en el paquete ' + appId + '; plugin no registrado.');
}
let mainActivity = fs.readFileSync(mainActivityPath, 'utf8');
if (!mainActivity.includes('ContadorRecordatorioPlugin')) {
  const importPlugin = 'import ' + appId + '.contador.ContadorRecordatorioPlugin;\n';
  if (!mainActivity.includes('import android.os.Bundle;')) {
    mainActivity = mainActivity.replace('import com.getcapacitor.BridgeActivity;',
      'import android.os.Bundle;\nimport com.getcapacitor.BridgeActivity;');
  }
  mainActivity = mainActivity.replace('import com.getcapacitor.BridgeActivity;',
    'import com.getcapacitor.BridgeActivity;\n' + importPlugin.trimEnd());
  if (/public\s+class\s+MainActivity\s+extends\s+BridgeActivity\s*\{\s*\}/.test(mainActivity)) {
    mainActivity = mainActivity.replace(
      /public\s+class\s+MainActivity\s+extends\s+BridgeActivity\s*\{\s*\}/,
      'public class MainActivity extends BridgeActivity {\n' +
      '    @Override\n' +
      '    public void onCreate(Bundle savedInstanceState) {\n' +
      '        registerPlugin(ContadorRecordatorioPlugin.class);\n' +
      '        super.onCreate(savedInstanceState);\n' +
      '    }\n' +
      '}');
  } else if (mainActivity.includes('super.onCreate')) {
    mainActivity = mainActivity.replace('super.onCreate',
      'registerPlugin(ContadorRecordatorioPlugin.class);\n        super.onCreate');
  } else {
    throw new Error('MainActivity con forma no reconocida; plugin del contador no registrado.');
  }
  fs.writeFileSync(mainActivityPath, mainActivity);
}
if (!fs.readFileSync(mainActivityPath, 'utf8').includes('registerPlugin(ContadorRecordatorioPlugin.class)')) {
  throw new Error('No se pudo verificar el registro del plugin en MainActivity.java.');
}

console.log('Contador nativo de recordatorio inyectado para ' + appId);
