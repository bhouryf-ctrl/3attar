import * as Linking from 'expo-linking';
import { locale, t } from './i18n';

/** Lien encodé dans le QR code d'un commerce : l'ouvrir abonne directement le client. */
export function shopJoinLink(shopId: string): string {
  // Le site web (Render) s'ouvre sur n'importe quel téléphone, avec ou sans l'appli
  const web = process.env.EXPO_PUBLIC_WEB_URL || 'https://threeattar.onrender.com';
  if (web) return `${web.replace(/\/$/, '')}/s/${shopId}`;
  return Linking.createURL(`/s/${shopId}`);
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** Retrouve l'identifiant du commerce dans un QR code scanné (lien web ou lien de l'appli). */
export function shopIdFromScan(data: string): string | null {
  const m = data.match(/\/s\/([0-9a-f-]{36})/i) ?? data.match(UUID);
  return m ? (m[1] ?? m[0]) : null;
}

export function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return t("à l'instant");
  if (s < 3600) return t('il y a {n} min', { n: Math.floor(s / 60) });
  if (s < 86400) return t('il y a {n} h', { n: Math.floor(s / 3600) });
  return new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
}
