// Après "expo prebuild" : si un keystore est fourni (secrets GitHub), la version
// release est signée avec lui. Sinon elle garde la clé fixe du modèle Expo,
// ce qui permet quand même d'installer chaque mise à jour par-dessus l'ancienne.
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'android', 'app', 'build.gradle');
const ks = process.env.ANDROID_KEYSTORE_PATH;
if (!ks) {
  console.log('Pas de keystore fourni : signature avec la clé fixe du modèle.');
  process.exit(0);
}
let g = fs.readFileSync(file, 'utf8');
const release = `
        release {
            storeFile file('${ks.replace(/\\/g, '/')}')
            storePassword System.getenv('ANDROID_KEYSTORE_PASSWORD')
            keyAlias System.getenv('ANDROID_KEY_ALIAS')
            keyPassword System.getenv('ANDROID_KEY_PASSWORD')
        }`;
g = g.replace(/signingConfigs\s*\{/, (m) => m + release);
g = g.replace(/(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/, '$1signingConfig signingConfigs.release');
fs.writeFileSync(file, g);
console.log('Signature release configurée avec le keystore fourni.');
