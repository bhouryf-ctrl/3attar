import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { StatusBadge } from '../../components/StatusBadge';
import { Card, colors, Empty, styles } from '../../components/ui';
import { timeAgo } from '../../lib/links';
import { useSession } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import { ACTIVE_STATUSES, dt, type Order } from '../../lib/types';
import { t as tr } from '../../lib/i18n';

export default function Orders() {
  const { session, profile, myShop } = useSession();
  const merchant = profile?.role === 'commercant';
  const [orders, setOrders] = useState<Order[]>([]);
  const [tab, setTab] = useState<'cours' | 'historique'>('cours');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!session) return;
    setRefreshing(true);
    let query = supabase
      .from('orders')
      .select('*, shops(id, name, owner_id), profiles(id, full_name), order_items(*)')
      .order('created_at', { ascending: false })
      .limit(100);
    query = merchant && myShop ? query.eq('shop_id', myShop.id) : query.eq('client_id', session.user.id);
    const { data } = await query;
    setOrders((data as Order[]) ?? []);
    setRefreshing(false);
  }, [session, merchant, myShop]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Mise à jour en direct
  useEffect(() => {
    const ch = supabase
      .channel('orders-list')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [load]);

  const shown = orders.filter((o) => (tab === 'cours') === ACTIVE_STATUSES.includes(o.status));

  return (
    <FlatList
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: 16 }}
      data={shown}
      keyExtractor={(o) => o.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
      ListHeaderComponent={
        <View style={{ flexDirection: 'row', marginBottom: 12 }}>
          {(['cours', 'historique'] as const).map((t) => (
            <Pressable key={t} onPress={() => setTab(t)} style={[styles.chip, tab === t && styles.chipActive]}>
              <Text style={{ color: tab === t ? '#fff' : colors.text, fontWeight: '600' }}>
                {t === 'cours' ? tr('En cours') : tr('Historique')}
              </Text>
            </Pressable>
          ))}
        </View>
      }
      ListEmptyComponent={
        <Empty
          text={
            tab === 'historique'
              ? tr('Aucune commande passée.')
              : merchant
                ? tr('Aucune commande en cours. Les commandes de vos clients arrivent ici.')
                : tr('Aucune commande en cours. Ouvrez un commerce pour commander à distance.')
          }
        />
      }
      renderItem={({ item }) => {
        const count = (item.order_items ?? []).reduce((s, i) => s + i.quantity, 0);
        const who = merchant ? item.profiles?.full_name || tr('Client') : item.shops?.name || tr('Commerce');
        return (
          <Pressable onPress={() => router.push(`/order/${item.id}`)}>
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={[styles.body, { fontWeight: '700', flex: 1 }]}>{who}</Text>
                <StatusBadge status={item.status} />
              </View>
              <Text style={[styles.muted, { marginTop: 4 }]} numberOfLines={1}>
                {(item.order_items ?? []).map((i) => `${i.quantity} × ${i.name}`).join(', ')}
              </Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
                <Text style={styles.muted}>
                  {item.mode === 'livraison' ? tr('🛵 Livraison') : tr('🏪 Retrait')} · {tr('{n} article(s)', { n: count })} · {timeAgo(item.created_at)}
                </Text>
                {item.total > 0 && <Text style={{ fontWeight: '700', color: colors.text }}>{dt(item.total)}</Text>}
              </View>
            </Card>
          </Pressable>
        );
      }}
    />
  );
}
