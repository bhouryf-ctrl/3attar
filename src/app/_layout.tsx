import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { RealtimeAlerts } from '../components/RealtimeAlerts';
import { colors } from '../components/ui';
import { registerPushToken } from '../lib/notifications';
import { SessionProvider, useSession } from '../lib/session';

function PushSetup() {
  const { session } = useSession();
  useEffect(() => {
    if (!session) return;
    let stop = () => {};
    registerPushToken(session.user.id).then((f) => (stop = f));
    return () => stop();
  }, [session]);

  return null;
}

/** Toucher une notification ouvre la bonne page, même si l'appli était fermée (téléphone seulement). */
function NotificationTap() {
  const { session } = useSession();
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!response || !session) return;
    const data = response.notification.request.content.data as { shopId?: string; conversationId?: string; orderId?: string };
    if (data?.orderId) router.push(`/order/${data.orderId}`);
    else if (data?.conversationId) router.push(`/chat/${data.conversationId}`);
    else if (data?.shopId) router.push(`/shop/${data.shopId}`);
  }, [response, session]);
  return null;
}

export default function RootLayout() {
  return (
    <SessionProvider>
      <PushSetup />
      {Platform.OS !== 'web' && <NotificationTap />}
      <RealtimeAlerts />
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: colors.primary,
          headerStyle: { backgroundColor: colors.bg },
          headerTitleStyle: { color: colors.text },
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="shop/[id]" options={{ title: 'Commerce' }} />
        <Stack.Screen name="s/[id]" options={{ title: 'Abonnement' }} />
        <Stack.Screen name="chat/[id]" options={{ title: 'Discussion' }} />
        <Stack.Screen name="scan" options={{ title: 'Scanner un QR code' }} />
        <Stack.Screen name="my-shop" options={{ title: 'Ma boutique' }} />
        <Stack.Screen name="order/[id]" options={{ title: 'Commande' }} />
      </Stack>
    </SessionProvider>
  );
}
