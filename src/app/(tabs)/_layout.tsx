import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Text, type ColorValue } from 'react-native';
import { colors, Loading } from '../../components/ui';
import { useSession } from '../../lib/session';
import { t } from '../../lib/i18n';

const icon = (glyph: string) => ({ color }: { color: ColorValue }) => (
  <Text style={{ fontSize: 20, color }}>{glyph}</Text>
);

export default function TabsLayout() {
  const { session, profile, loading } = useSession();
  if (loading) return <Loading />;
  if (!session) return <Redirect href="/login" />;
  const merchant = profile?.role === 'commercant';

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        headerStyle: { backgroundColor: colors.bg },
        headerTitleStyle: { color: colors.text },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: merchant ? t('Ma boutique') : t('Fil du quartier'),
          tabBarLabel: t('Accueil'),
          tabBarIcon: icon('🏠'),
        }}
      />
      {/* Client : tous les commerces */}
      <Tabs.Screen name="shops" options={{ title: t('Commerces'), tabBarIcon: icon('🏪'), href: merchant ? null : undefined }} />
      {/* Commerçant : son stock */}
      <Tabs.Screen name="stock" options={{ title: t('Mon stock'), tabBarLabel: t('Stock'), tabBarIcon: icon('📦'), href: merchant ? undefined : null }} />
      <Tabs.Screen name="orders" options={{ title: t('Commandes'), tabBarIcon: icon('🛒') }} />
      <Tabs.Screen name="messages" options={{ title: t('Messages'), tabBarIcon: icon('💬') }} />
      <Tabs.Screen name="profile" options={{ title: t('Profil'), tabBarIcon: icon('👤') }} />
    </Tabs>
  );
}
