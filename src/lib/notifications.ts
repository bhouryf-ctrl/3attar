import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from './supabase';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

async function saveToken(userId: string, token: string) {
  await supabase.from('profiles').update({ push_token: token }).eq('id', userId);
}

/**
 * Demande l'autorisation et enregistre le jeton Firebase (FCM) du téléphone,
 * utilisé pour les notifications quand l'appli est fermée.
 * Sans Firebase configuré (google-services.json), on continue sans push, sans erreur.
 * Renvoie une fonction pour arrêter le suivi du jeton.
 */
export async function registerPushToken(userId: string): Promise<() => void> {
  const noop = () => {};
  if (Platform.OS !== 'android' || !Device.isDevice) return noop;
  try {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Annonces, commandes et messages',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
    });
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return noop;

    const { data } = await Notifications.getDevicePushTokenAsync();
    if (typeof data === 'string' && data) await saveToken(userId, data);

    // Firebase peut renouveler le jeton : on garde la base à jour
    const sub = Notifications.addPushTokenListener((t) => {
      if (typeof t.data === 'string' && t.data) saveToken(userId, t.data);
    });
    return () => sub.remove();
  } catch (e) {
    console.warn('Notifications push indisponibles :', e);
    return noop;
  }
}

/** Notification locale (appli ouverte ou en arrière-plan), utilisée avec le temps réel. */
export async function showLocal(title: string, body: string): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null });
  } catch {
    // ignoré
  }
}
