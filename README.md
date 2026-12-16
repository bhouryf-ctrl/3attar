# 3attar

Réseau de quartier entre les commerçants et leurs clients (pensé pour la Tunisie).

- **Annonces** : le commerçant prévient tous ses abonnés d'un geste (« 🥖 Le pain est arrivé ! »).
- **Questions et commandes** : le client écrit au commerçant (« Avez-vous du lait ? ») ; le commerçant
  répond, avec des réponses rapides (« Oui, disponible », « J'ai un équivalent »…).
- **QR code** : chaque boutique a son QR code à afficher en magasin ; le scanner abonne directement le client.
- **Stock (commerçant)** : ses produits, prix et quantités, ajustables d'un geste ; alerte de stock faible.
- **Commandes à distance (client)** : panier, retrait en boutique ou livraison, paiement à la remise.
  Le commerçant accepte (le stock est alors retiré), refuse, puis indique « prête » ; le client est prévenu à chaque étape.
- **Comptes** client ou commerçant, recherche des commerces par nom, ville et catégorie.

Une seule base de code pour l'appli Android (et iOS plus tard) et le site web :
**Expo / React Native**, avec **Supabase** pour les comptes, les données, le temps réel et les notifications.

## Mise en route

### 1. Supabase (gratuit)
1. Créer un projet sur supabase.com (offre gratuite).
2. **SQL Editor → New query** : coller tout le contenu de [`supabase/schema.sql`](supabase/schema.sql), puis **Run**.
   Recommencer avec [`supabase/stock-commandes.sql`](supabase/stock-commandes.sql).
   Facultatif : [`supabase/donnees-test.sql`](supabase/donnees-test.sql) crée deux commerçants de test.
3. Pour les premiers essais : **Authentication → Sign In / Providers → Email**, désactiver
   « Confirm email » (sinon chaque inscription doit être confirmée par e-mail).
4. **Project Settings → API** : noter la *Project URL* et la clé *anon public*.

### 2. Secrets GitHub (facultatif)
Le projet Supabase « 3attar » (https://ylayadusyhmrlmoflqae.supabase.co) est déjà inscrit par défaut dans
`src/lib/supabase.ts`. Pour pointer vers un autre projet, dans le dépôt : **Settings → Secrets and variables → Actions → New repository secret** :
- `EXPO_PUBLIC_SUPABASE_URL` : la Project URL
- `EXPO_PUBLIC_SUPABASE_ANON_KEY` : la clé anon public

Facultatif, pour signer avec votre propre clé : `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`,
`ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Sans eux, l'APK est signé avec une clé fixe : chaque
mise à jour s'installe quand même par-dessus la précédente. (Changer de clé plus tard oblige à désinstaller une fois.)

### 3. L'APK
À chaque push, GitHub Actions construit l'APK et le publie ici :
**https://github.com/bhouryf-ctrl/3attar/releases/download/apk/3attar.apk**

Sur le téléphone : ouvrir le lien, télécharger, autoriser « Installer des applis inconnues » pour le navigateur, installer.

### 4. Le site web
Le même code produit le site (`npm run build:web` → dossier `dist/`, aussi disponible comme artefact
« site-web » de chaque build GitHub Actions). Il reste à choisir un hébergement gratuit (Render, Netlify,
Cloudflare Pages…). Une fois en ligne, définir la variable `EXPO_PUBLIC_WEB_URL` (onglet **Variables**) :
les QR codes pointeront alors vers le site, qui s'ouvre sur n'importe quel téléphone, même sans l'appli.

## Développement local
```bash
cp .env.example .env   # puis remplir les valeurs
npm install
npm run web            # site dans le navigateur
npm run typecheck
```

## Notifications
- **Appli ouverte ou en arrière-plan** : annonces, commandes et messages arrivent en direct (Supabase Realtime).
- **Appli fermée** : envoyées par Firebase Cloud Messaging. La base appelle la fonction Edge
  [`supabase/functions/push`](supabase/functions/push/index.ts) (déjà déployée) à chaque événement ;
  SQL correspondant : [`supabase/push.sql`](supabase/push.sql).

Mise en place (une fois) :
1. console.firebase.google.com → **Créer un projet** (gratuit, Google Analytics inutile).
2. **Ajouter une appli Android**, nom du package `tn.attar.app` → télécharger `google-services.json`.
   Le mettre à la racine du dépôt (**Add file → Upload files**), ou le coller dans le secret GitHub `GOOGLE_SERVICES_JSON`.
3. Firebase → ⚙️ **Paramètres du projet → Comptes de service → Générer une nouvelle clé privée** (fichier JSON, secret).
4. Supabase → **Edge Functions → Secrets** → ajouter `FIREBASE_SERVICE_ACCOUNT` avec tout le contenu de ce fichier.
5. Réinstaller l'APK suivant, se reconnecter et accepter les notifications.

## Structure
```
src/app/            écrans (Expo Router)
  (tabs)/           onglets ; client : Accueil (fil), Commerces, Commandes, Messages, Profil
                    commerçant : Accueil (chiffres, annonces), Stock, Commandes, Messages, Profil
  order/[id].tsx    suivi d'une commande (accepter, prête, annuler…)
  shop/[id].tsx     page d'un commerce (produits, panier, commander, s'abonner, question)
  s/[id].tsx        lien du QR code : abonnement direct
  chat/[id].tsx     discussion client ↔ commerçant
  scan.tsx          scanner de QR code
  my-shop.tsx       espace commerçant : boutique, annonces, QR code
src/lib/            Supabase, session, notifications, liens
supabase/schema.sql tables, sécurité (RLS), temps réel, push
```
