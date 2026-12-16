import { Redirect } from 'expo-router';
import { Text, View } from 'react-native';
import { Loading, styles } from '../components/ui';
import { useSession } from '../lib/session';
import { supabaseConfigured } from '../lib/supabase';

export default function Index() {
  const { session, loading } = useSession();
  if (!supabaseConfigured) {
    return (
      <View style={[styles.screen, { justifyContent: 'center' }]}>
        <Text style={styles.title}>Configuration manquante</Text>
        <Text style={[styles.body, { marginTop: 8 }]}>
          Renseigner EXPO_PUBLIC_SUPABASE_URL et EXPO_PUBLIC_SUPABASE_ANON_KEY (voir le README).
        </Text>
      </View>
    );
  }
  if (loading) return <Loading />;
  return <Redirect href={session ? '/(tabs)' : '/login'} />;
}
