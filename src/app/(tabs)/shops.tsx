import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { Card, colors, Empty, Input, styles } from '../../components/ui';
import { useSession } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import { CATEGORIES, categoryLabel, type Shop } from '../../lib/types';
import { t } from '../../lib/i18n';

export default function Shops() {
  const { session } = useSession();
  const [shops, setShops] = useState<Shop[]>([]);
  const [subscribed, setSubscribed] = useState<Set<string>>(new Set());
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        const { data } = await supabase.from('shops').select('*').order('name');
        setShops((data as Shop[]) ?? []);
        if (session) {
          const { data: subs } = await supabase.from('subscriptions').select('shop_id').eq('user_id', session.user.id);
          setSubscribed(new Set((subs ?? []).map((s) => s.shop_id as string)));
        }
      })();
    }, [session]),
  );

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return shops.filter(
      (s) =>
        (!cat || s.category === cat) &&
        (!t || `${s.name} ${s.city} ${s.address}`.toLowerCase().includes(t)),
    );
  }, [shops, q, cat]);

  return (
    <FlatList
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: 16 }}
      data={filtered}
      keyExtractor={(s) => s.id}
      ListHeaderComponent={
        <View>
          <Input value={q} onChangeText={setQ} placeholder={t('Rechercher un commerce, une ville…')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
            <Pressable onPress={() => setCat(null)} style={[styles.chip, !cat && styles.chipActive]}>
              <Text style={{ color: !cat ? '#fff' : colors.text }}>{t('Tous')}</Text>
            </Pressable>
            {CATEGORIES.map((c) => (
              <Pressable key={c.key} onPress={() => setCat(c.key)} style={[styles.chip, cat === c.key && styles.chipActive]}>
                <Text style={{ color: cat === c.key ? '#fff' : colors.text }}>{t(c.label)}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      }
      ListEmptyComponent={<Empty text={t('Aucun commerce trouvé.')} />}
      renderItem={({ item }) => (
        <Pressable onPress={() => router.push(`/shop/${item.id}`)}>
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={[styles.body, { fontWeight: '700', fontSize: 16 }]}>{item.name}</Text>
              {subscribed.has(item.id) && <Text style={{ color: colors.primary, fontWeight: '600' }}>{t('✓ Abonné')}</Text>}
            </View>
            <Text style={styles.muted}>
              {categoryLabel(item.category)}
              {item.city ? ` · ${item.city}` : ''}
            </Text>
          </Card>
        </Pressable>
      )}
    />
  );
}
