import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, Fragment, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Alert, I18nManager, Platform } from 'react-native';
import { useSession } from './session';
import { supabase } from './supabase';

/**
 * Langues de l'appli : français et tunisien (derja, écrit en arabe, de droite à gauche).
 * Les textes sont écrits en français dans le code : t('…') renvoie la traduction
 * tunisienne si elle existe, sinon le français.
 */
export type Lang = 'fr' | 'tn';
export const LANGS: { key: Lang; label: string }[] = [
  { key: 'fr', label: 'Français' },
  { key: 'tn', label: 'تونسي' },
];

const STORAGE_KEY = 'attar.lang';
let current: Lang = 'fr';

export const getLang = () => current;
export const isRTL = () => current === 'tn';
/** Langue pour les dates et heures. */
export const locale = () => (current === 'tn' ? 'ar-TN' : 'fr-FR');

export function t(fr: string, vars?: Record<string, string | number>): string {
  let s = current === 'tn' ? (TN[fr] ?? fr) : fr;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** Met l'écran de droite à gauche en tunisien. Renvoie true si l'appli doit être relancée (téléphone). */
function applyDirection(lang: Lang): boolean {
  const rtl = lang === 'tn';
  if (Platform.OS === 'web') {
    if (typeof document !== 'undefined') {
      document.documentElement.dir = rtl ? 'rtl' : 'ltr';
      document.documentElement.lang = rtl ? 'ar-TN' : 'fr';
      // Les textes en lettres latines (noms de produits…) s'alignent aussi à droite en tunisien,
      // sauf ceux dont l'alignement est choisi dans le code (classes centre, gauche, droite de react-native-web).
      if (!document.getElementById('attar-rtl')) {
        const st = document.createElement('style');
        st.id = 'attar-rtl';
        st.textContent = 'html[dir=rtl] [dir=auto]:not(.r-q4m81j):not(.r-fdjqy7):not(.r-1ff274t){text-align:right}';
        document.head.appendChild(st);
      }
    }
    return false;
  }
  I18nManager.allowRTL(true);
  if (I18nManager.isRTL === rtl) return false;
  I18nManager.forceRTL(rtl); // pris en compte au prochain lancement
  return true;
}

type Ctx = { lang: Lang; setLang: (l: Lang) => void };
const LangContext = createContext<Ctx>({ lang: 'fr', setLang: () => {} });

export function LangProvider({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const [lang, setState] = useState<Lang | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .catch(() => null)
      .then((v) => {
        const l: Lang = v === 'tn' ? 'tn' : 'fr';
        current = l;
        applyDirection(l);
        setState(l);
      });
  }, []);

  // La langue est aussi gardée sur le profil : les notifications du serveur l'utilisent
  const uid = session?.user.id;
  useEffect(() => {
    if (uid && lang) supabase.from('profiles').update({ lang }).eq('id', uid).then(() => {});
  }, [uid, lang]);

  const setLang = useCallback((l: Lang) => {
    current = l;
    AsyncStorage.setItem(STORAGE_KEY, l).catch(() => {});
    setState(l);
    if (applyDirection(l)) {
      Alert.alert(
        l === 'tn' ? 'تونسي' : 'Français',
        l === 'tn'
          ? 'سكّر التطبيق وعاود حلّو باش الشاشة تولّي من اليمين لليسار.'
          : 'Fermez puis rouvrez l’application pour remettre l’écran de gauche à droite.',
      );
    }
  }, []);

  if (!lang) return null;
  // Changer de langue redessine toute l'appli dans la nouvelle langue
  return (
    <LangContext.Provider value={{ lang, setLang }}>
      <Fragment key={lang}>{children}</Fragment>
    </LangContext.Provider>
  );
}

export const useLang = () => useContext(LangContext);

// ---------- Traductions en tunisien (derja) ----------

const TN: Record<string, string> = {
  // Navigation
  'Ma boutique': 'حانوتي',
  'Fil du quartier': 'أخبار الحومة',
  Accueil: 'الدار',
  Commerces: 'الحوانت',
  'Mon stock': 'السلعة متاعي',
  Stock: 'السلعة',
  Commandes: 'الكوموندات',
  Messages: 'الميساجات',
  Profil: 'الحساب',
  Commerce: 'حانوت',
  Abonnement: 'الاشتراك',
  Discussion: 'الحديث',
  'Scanner un QR code': 'سكاني QR code',
  Commande: 'الكوموند',

  // Démarrage
  'Configuration manquante': 'الإعدادات ناقصة',
  'Renseigner EXPO_PUBLIC_SUPABASE_URL et EXPO_PUBLIC_SUPABASE_ANON_KEY (voir le README).':
    'لازم تعمّر EXPO_PUBLIC_SUPABASE_URL و EXPO_PUBLIC_SUPABASE_ANON_KEY (شوف الـREADME).',

  // Profil
  'Mon compte': 'حسابي',
  Commerçant: 'مول حانوت',
  Client: 'حريف',
  'Gérer « {name} » (annonces, QR code)': 'تصرّف في « {name} » (إعلانات، QR code)',
  'Créer ma boutique': 'اعمل حانوتك',
  '📷 Scanner le QR code d’un commerce': '📷 سكاني الـQR code متاع حانوت',
  'Se déconnecter': 'اخرج من الحساب',
  Langue: 'اللغة',

  // Connexion
  'E-mail et mot de passe (6 caractères minimum) obligatoires.': 'لازم الإيمايل وكلمة السر (6 حروف على الأقل).',
  'Indiquez votre nom.': 'اكتب اسمك.',
  'Compte créé. Confirmez votre adresse depuis l’e-mail reçu, puis connectez-vous.':
    'الحساب تعمل. أكّد الإيمايل من الميساج اللي جاك، ومن بعد ادخل.',
  'Les commerçants de votre quartier, à portée de message.': 'حوانت حومتك، على بعد ميساج.',
  Nom: 'الاسم',
  'Votre nom ou celui de la boutique': 'اسمك ولا اسم الحانوت',
  'Je suis': 'آنا',
  'E-mail': 'الإيمايل',
  'Mot de passe': 'كلمة السر',
  'Se connecter': 'ادخل',
  'Créer mon compte': 'اعمل حسابي',
  'Pas encore de compte ? S’inscrire': 'ما عندكش حساب؟ سجّل',
  'Déjà inscrit ? Se connecter': 'عندك حساب؟ ادخل',
  'E-mail ou mot de passe incorrect.': 'الإيمايل ولا كلمة السر غالطين.',
  'Un compte existe déjà avec cet e-mail.': 'فما حساب بهالإيمايل من قبل.',
  'Adresse e-mail pas encore confirmée.': 'الإيمايل مازال ما تأكّدش.',

  // Scanner
  'Sur ordinateur, scannez le QR code avec l’appareil photo de votre téléphone : il ouvrira directement la page d’abonnement.':
    'على الكمبيوتر، سكاني الـQR code بكاميرا تليفونك: تتحلّك صفحة الاشتراك طول.',
  'L’appareil photo sert à scanner le QR code affiché chez votre commerçant.':
    'الكاميرا باش تسكاني بيها الـQR code اللي معلّق في الحانوت.',
  'Autoriser l’appareil photo': 'خلّي الكاميرا تخدم',
  'Ce QR code n’est pas celui d’un commerce 3attar.': 'هالـQR code موش متاع حانوت على 3attar.',
  'Visez le QR code du commerçant': 'وجّه الكاميرا على الـQR code متاع الحانوت',
  'Ce QR code ne correspond à aucun commerce.': 'هالـQR code موش متاع حتى حانوت.',
  'Retour à l’accueil': 'ارجع للرئيسية',

  // Catégories
  Épicerie: 'عطّار',
  Boulangerie: 'كوشة',
  Boucherie: 'جزّار',
  'Fruits et légumes': 'خضّار',
  Pâtisserie: 'حلواني',
  Pharmacie: 'فرمسية',
  Autre: 'حاجة أخرى',

  // Commerces
  'Rechercher un commerce, une ville…': 'لوّج على حانوت ولا مدينة…',
  Tous: 'الكل',
  'Aucun commerce trouvé.': 'ما لقينا حتى حانوت.',
  '✓ Abonné': '✓ مشترك',

  // Messages
  'Les questions de vos clients apparaîtront ici.': 'أسئلة الحرفاء متاعك باش يظهرو هوني.',
  'Ouvrez la page d’un commerce et touchez « Poser une question » pour lui écrire.':
    'حلّ صفحة حانوت وانزل على « اسأل سؤال » باش تكتبلو.',
  'Client de votre boutique': 'حريف متاع حانوتك',

  // Commandes
  'En cours': 'الحالية',
  Historique: 'القديمة',
  'Aucune commande passée.': 'ما فما حتى كوموند قديمة.',
  'Aucune commande en cours. Les commandes de vos clients arrivent ici.': 'ما فما حتى كوموند توّا. كوموندات الحرفاء يوصلو هوني.',
  'Aucune commande en cours. Ouvrez un commerce pour commander à distance.': 'ما فما حتى كوموند توّا. حلّ حانوت باش تكوموندي من بعيد.',
  '🛵 Livraison': '🛵 توصيل',
  '🏪 Retrait': '🏪 من الحانوت',
  '{n} article(s)': '{n} حاجة',
  Nouvelle: 'جديدة',
  Acceptée: 'مقبولة',
  Prête: 'حاضرة',
  Terminée: 'كملت',
  Refusée: 'مرفوضة',
  Annulée: 'ملغية',
  Envoyée: 'تبعثت',

  // Temps
  "à l'instant": 'توّا',
  'il y a {n} min': 'هاذي {n} دقايق',
  'il y a {n} h': 'هاذي {n} سوايع',

  // Fil du client
  'Nouvelle annonce': 'إعلان جديد',
  '📷 Scanner un QR': '📷 سكاني QR',
  'Trouver un commerce': 'لوّج على حانوت',
  'Pas encore d’annonce de vos commerçants.': 'مازال حتى إعلان من الحوانت متاعك.',
  'Abonnez-vous à vos commerçants (en scannant leur QR code ou depuis l’onglet Commerces) pour recevoir leurs annonces ici.':
    'اشترك في الحوانت متاعك (سكاني الـQR code متاعهم ولا من « الحوانت ») باش توصلك إعلاناتهم هوني.',

  // Accueil commerçant
  '🥖 Le pain est arrivé !': '🥖 الخبز وصل!',
  '🥛 Le lait est arrivé': '🥛 الحليب وصل',
  '🍅 Arrivage de légumes frais': '🍅 وصلت خضرة فريسكة',
  '🕐 Fermeture exceptionnelle aujourd’hui': '🕐 اليوم مسكّرين',
  'Annonce envoyée à vos {n} abonné(s) ✅': 'الإعلان وصل لـ{n} مشترك ✅',
  'Bienvenue !': 'مرحبا بيك!',
  'Créez votre boutique pour gérer votre stock, recevoir des commandes et prévenir vos clients.':
    'اعمل حانوتك باش تتصرّف في السلعة، توصلك الكوموندات وتعلّم الحرفاء متاعك.',
  'Nouvelles commandes': 'كوموندات جدد',
  'En préparation': 'تتحضّر',
  Abonnés: 'المشتركين',
  '📣 Prévenir mes clients': '📣 علّم الحرفاء',
  'Vos abonnés reçoivent une notification.': 'المشتركين متاعك توصلهم نوتيفيكاسيون.',
  'Ou écrivez votre annonce…': 'ولا اكتب إعلانك…',
  'Envoyer l’annonce': 'ابعث الإعلان',
  '📦 Stock faible': '📦 سلعة قريب توفى',
  'Tout le stock ›': 'السلعة الكل ›', // la flèche est retournée automatiquement en arabe
  'Rien à signaler.': 'كل شي لاباس.',
  Épuisé: 'وفى',
  '{n} restant(s)': 'باقي {n}',
  'QR code et infos de la boutique': 'الـQR code ومعلومات الحانوت',

  // Ma boutique
  'Cette page est réservée aux comptes commerçants.': 'هالصفحة كان لأصحاب الحوانت.',
  'Le nom de la boutique est obligatoire.': 'لازم تكتب اسم الحانوت.',
  'Boutique enregistrée.': 'الحانوت تسجّل.',
  'Annonce envoyée à vos abonnés ✅': 'الإعلان وصل للمشتركين متاعك ✅',
  'Envoyer une annonce': 'ابعث إعلان',
  'Tous vos abonnés reçoivent une notification.': 'المشتركين الكل توصلهم نوتيفيكاسيون.',
  Publier: 'انشر',
  'QR code de la boutique': 'الـQR code متاع الحانوت',
  'Affichez-le dans votre commerce : en le scannant, vos clients s’abonnent directement.':
    'علّقو في حانوتك: كي يسكانيوه الحرفاء، يتسجّلو طول.',
  'Partager le lien': 'بارتاجي الرابط',
  'Abonnez-vous à {name} sur 3attar : {link}': 'اشترك في {name} على 3attar: {link}',
  'Voir ma page publique': 'شوف صفحتي',
  'Modifier les informations': 'بدّل المعلومات',
  'Modifier la boutique': 'بدّل الحانوت',
  'Nom de la boutique': 'اسم الحانوت',
  'Ex. Épicerie Ben Salah': 'مثلا: عطّار بن صالح',
  Catégorie: 'النوع',
  Adresse: 'العنوان',
  'Rue, quartier': 'النهج، الحومة',
  Ville: 'المدينة',
  'Ex. Tunis, Sfax, Sousse…': 'مثلا: تونس، صفاقس، سوسة…',
  Description: 'الوصف',
  'Horaires, spécialités…': 'الأوقات، الاختصاص…',
  Enregistrer: 'سجّل',
  Annuler: 'بطّل',

  // Discussion
  'Oui, disponible ✅': 'إيه، موجود ✅',
  'Non, plus en stock ❌': 'لا، وفى ❌',
  'J’ai un équivalent 👍': 'عندي كيفو 👍',
  'Arrivage demain 🚚': 'يوصل غدوة 🚚',
  'Pas encore de message.': 'مازال حتى ميساج.',
  'Posez votre question : « Avez-vous du lait demi-écrémé ? »': 'اسأل سؤالك: « عندكش حليب؟ »',
  'Votre message…': 'اكتب ميساج…',
  Envoyer: 'ابعث',

  // Détail d'une commande
  'Commande introuvable.': 'الكوموند ما تلقاتش.',
  'Passée le {date}': 'تعدّات نهار {date}',
  Articles: 'الحوايج',
  Total: 'المجموع',
  '🛵 Livraison : {address}': '🛵 توصيل: {address}',
  '🏪 Retrait en boutique': '🏪 تتهزّ من الحانوت',
  'Note : {note}': 'ملاحظة: {note}',
  'Paiement à la remise de la commande.': 'الخلاص كي تستلم الكوموند.',
  '✅ Accepter': '✅ اقبل',
  Refuser: 'ارفض',
  '🛍️ Commande prête': '🛍️ الكوموند حاضرة',
  'Remise au client (terminer)': 'سلّمتها للحريف (كمّل)',
  'Annuler ma commande': 'بطّل الكوموند متاعي',
  'Accepter retire les articles de votre stock.': 'كي تقبل، الحوايج يتنحّاو من السلعة متاعك.',
  '💬 Écrire au client': '💬 اكتب للحريف',
  '💬 Écrire au commerçant': '💬 اكتب لمول الحانوت',

  // Stock
  'Le nom est obligatoire.': 'لازم تكتب الاسم.',
  'Prix invalide.': 'السوم موش صحيح.',
  'Quantité invalide.': 'الكمية موش صحيحة.',
  'Créez d’abord votre boutique.': 'اعمل حانوتك الأول.',
  'Rechercher un produit…': 'لوّج على منتوج…',
  '{n} produit(s)': '{n} منتوج',
  ' · {n} épuisé(s)': ' · {n} وفاو',
  '. Touchez un produit pour le modifier.': '. انزل على منتوج باش تبدّلو.',
  'Aucun produit. Ajoutez ce que vous avez en stock : vos clients pourront le voir et le commander.':
    'ما فما حتى منتوج. زيد السلعة اللي عندك: الحرفاء ينجمو يشوفوها ويكوموندوها.',
  'Prix non indiqué': 'السوم موش مكتوب',
  '+ Ajouter un produit': '+ زيد منتوج',
  'Modifier le produit': 'بدّل المنتوج',
  'Nouveau produit': 'منتوج جديد',
  'Ex. Lait 1 L': 'مثلا: حليب 1 L',
  'Prix (DT)': 'السوم (DT)',
  Unité: 'الوحدة',
  'kg, pièce…': 'kg، حبّة…',
  'En stock': 'الموجود',
  'Supprimer ce produit': 'فسّخ المنتوج',

  // Page d'un commerce
  'Indiquez l’adresse de livraison.': 'اكتب عنوان التوصيل.',
  'Ce commerce n’existe plus.': 'الحانوت هذا ما عادش موجود.',
  '{n} abonné(s)': '{n} مشترك',
  '📦 Gérer le stock': '📦 تصرّف في السلعة',
  'QR code': 'QR code',
  '🔔 S’abonner': '🔔 اشترك',
  '💬 Poser une question': '💬 اسأل سؤال',
  Produits: 'المنتوجات',
  'Aucun produit trouvé.': 'ما لقينا حتى منتوج.',
  'Ce commerçant n’a pas encore mis ses produits en ligne. Posez-lui votre question !':
    'مول الحانوت مازال ما حطّش السلعة متاعو. اسألو!',
  '{n} en stock': 'موجود {n}',
  Disponible: 'موجود',
  Ajouter: 'زيد',
  'Annonces précédentes': 'الإعلانات اللي فاتت',
  '🛒 Commander {n} article(s)': '🛒 كوموندي {n} حاجة',
  'Ma commande chez {name}': 'الكوموند متاعي عند {name}',
  'Total : {total}': 'المجموع: {total}',
  'Comment ?': 'كيفاش؟',
  '🏪 Je passe la récupérer': '🏪 نتعدّى نهزّها',
  'Adresse de livraison': 'عنوان التوصيل',
  'Immeuble, étage, rue…': 'العمارة، الطابق، النهج…',
  'Note pour le commerçant (facultatif)': 'ملاحظة لمول الحانوت (كان تحب)',
  'Ex. pain bien cuit, je passe vers 18h': 'مثلا: خبزة طايبة مليح، نتعدّى مع 18h',
  'Paiement à la remise. Le commerçant confirme la commande et vous êtes prévenu quand elle est prête.':
    'الخلاص كي تستلم. مول الحانوت يأكّد الكوموند وتوصلك نوتيفيكاسيون كي تكون حاضرة.',
  'Envoyer la commande': 'ابعث الكوموند',
  'Continuer mes achats': 'كمّل الشرية',

  // Alertes en direct
  '💬 Nouveau message': '💬 ميساج جديد',
  '🛒 Nouvelle commande': '🛒 كوموند جديدة',
  'À livrer': 'للتوصيل',
  'Retrait en boutique': 'تتهزّ من الحانوت',
  'Votre commande': 'الكوموند متاعك',
  'Commande annulée': 'كوموند تبطّلت',
  'Le client a annulé sa commande': 'الحريف بطّل الكوموند متاعو',
};
