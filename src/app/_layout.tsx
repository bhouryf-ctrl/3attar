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
    if (session) registerPushToken(session.user.id);
  }, [session]);

  // Toucher une notification ouvre la bonne page
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const data = r.notification.request.content.data as { shopId?: string; conversationId?: string; orderId?: string };
      if (data?.orderId) router.push(`/order/${data.orderId}`);
      else if (data?.conversationId) router.push(`/chat/${data.conversationId}`);
      else if (data?.shopId) router.push(`/shop/${data.shopId}`);
    });
    return () => sub.remove();
  }, []);
  return null;
}

export default function RootLayout() {
  return (
    <SessionProvider>
      <PushSetup />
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
