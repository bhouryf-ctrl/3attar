// Ajoute la configuration Firebase (notifications appli fermée) seulement si le
// fichier google-services.json est présent : sans lui, l'appli se construit quand même.
const fs = require('fs');
const path = require('path');

module.exports = ({ config }) => {
  const file = path.join(__dirname, 'google-services.json');
  if (fs.existsSync(file)) {
    config.android = { ...config.android, googleServicesFile: './google-services.json' };
  }
  return config;
};
