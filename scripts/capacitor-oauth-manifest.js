const fs = require('fs');
const path = require('path');

const root = process.cwd();
const manifestPath = path.join(root, 'android/app/src/main/AndroidManifest.xml');
const stringsPath = path.join(root, 'android/app/src/main/res/values/strings.xml');
const configPath = path.join(root, 'capacitor.config.json');

if (!fs.existsSync(manifestPath)) {
  throw new Error('No existe AndroidManifest.xml; no se puede registrar el retorno OAuth de Google.');
}
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const scheme = String(config.appId || '').trim();
if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/i.test(scheme)) {
  throw new Error('appId no válido para el esquema OAuth: ' + scheme);
}

let manifest = fs.readFileSync(manifestPath, 'utf8');
const filter = [
  '            <intent-filter>',
  '                <action android:name="android.intent.action.VIEW" />',
  '                <category android:name="android.intent.category.DEFAULT" />',
  '                <category android:name="android.intent.category.BROWSABLE" />',
  '                <data android:scheme="@string/custom_url_scheme" android:host="auth" android:pathPrefix="/callback" />',
  '            </intent-filter>'
].join('\n');

if (!manifest.includes('android:host="auth"') || !manifest.includes('android:pathPrefix="/callback"')) {
  const activityEnd = manifest.indexOf('</activity>');
  if (activityEnd < 0) throw new Error('AndroidManifest.xml sin </activity>; retorno OAuth no registrado.');
  manifest = manifest.slice(0, activityEnd) + filter + '\n        ' + manifest.slice(activityEnd);
  fs.writeFileSync(manifestPath, manifest);
}
if (!fs.readFileSync(manifestPath, 'utf8').includes('android:pathPrefix="/callback"')) {
  throw new Error('No se pudo verificar el intent-filter OAuth en AndroidManifest.xml.');
}

if (fs.existsSync(stringsPath)) {
  let strings = fs.readFileSync(stringsPath, 'utf8');
  if (/<string\s+name="custom_url_scheme">[^<]*<\/string>/.test(strings)) {
    strings = strings.replace(/<string\s+name="custom_url_scheme">[^<]*<\/string>/,
      '<string name="custom_url_scheme">' + scheme + '</string>');
  } else {
    strings = strings.replace('</resources>',
      '    <string name="custom_url_scheme">' + scheme + '</string>\n</resources>');
  }
  fs.writeFileSync(stringsPath, strings);
  if (!fs.readFileSync(stringsPath, 'utf8').includes('>' + scheme + '</string>')) {
    throw new Error('No se pudo verificar custom_url_scheme en strings.xml.');
  }
}
console.log('Retorno OAuth Google registrado: ' + scheme + '://auth/callback');
