import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Text, type ColorValue } from 'react-native';
import { colors, Loading } from '../../components/ui';
import { useSession } from '../../lib/session';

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
          title: merchant ? 'Ma boutique' : 'Fil du quartier',
          tabBarLabel: 'Accueil',
          tabBarIcon: icon('🏠'),
        }}
      />
      {/* Client : tous les commerces */}
      <Tabs.Screen name="shops" options={{ title: 'Commerces', tabBarIcon: icon('🏪'), href: merchant ? null : undefined }} />
      {/* Commerçant : son stock */}
      <Tabs.Screen name="stock" options={{ title: 'Mon stock', tabBarLabel: 'Stock', tabBarIcon: icon('📦'), href: merchant ? undefined : null }} />
      <Tabs.Screen name="orders" options={{ title: 'Commandes', tabBarIcon: icon('🛒') }} />
      <Tabs.Screen name="messages" options={{ title: 'Messages', tabBarIcon: icon('💬') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profil', tabBarIcon: icon('👤') }} />
    </Tabs>
  );
}
