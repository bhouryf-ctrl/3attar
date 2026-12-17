import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { Button, Card, colors, Empty, styles } from './ui';
import { timeAgo } from '../lib/links';
import { showLocal } from '../lib/notifications';
import { useSession } from '../lib/session';
import { supabase } from '../lib/supabase';
import type { Announcement } from '../lib/types';
import { t } from '../lib/i18n';

export function ClientFeed() {
  const { session } = useSession();
  const [items, setItems] = useState<Announcement[]>([]);
  const [shopIds, setShopIds] = useState<string[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    if (!session) return;
    setRefreshing(true);
    const { data: subs } = await supabase.from('subscriptions').select('shop_id').eq('user_id', session.user.id);
    const ids = (subs ?? []).map((s) => s.shop_id as string);
    setShopIds(ids);
    if (ids.length) {
      const { data } = await supabase
        .from('announcements')
        .select('*, shops(id, name)')
        .in('shop_id', ids)
        .order('created_at', { ascending: false })
        .limit(100);
      setItems((data as Announcement[]) ?? []);
    } else {
      setItems([]);
    }
    setRefreshing(false);
    setLoaded(true);
  }, [session]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Annonces en direct : notification locale quand l'appli tourne
  useEffect(() => {
    if (!shopIds.length) return;
    const channel = supabase
      .channel('feed')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'announcements' }, async (payload) => {
        const a = payload.new as Announcement;
        if (!shopIds.includes(a.shop_id)) return;
        const { data: shop } = await supabase.from('shops').select('id, name').eq('id', a.shop_id).maybeSingle();
        setItems((prev) => [{ ...a, shops: shop }, ...prev]);
        showLocal(shop?.name ?? t('Nouvelle annonce'), a.body);
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [shopIds]);

  return (
    <FlatList
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: 16 }}
      data={items}
      keyExtractor={(a) => a.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
      ListHeaderComponent={
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
          <Button title={t('📷 Scanner un QR')} onPress={() => router.push('/scan')} style={{ flex: 1 }} />
          <Button title={t('Trouver un commerce')} variant="secondary" onPress={() => router.push('/(tabs)/shops')} style={{ flex: 1 }} />
        </View>
      }
      ListEmptyComponent={
        loaded ? (
          <Empty
            text={
              shopIds.length
                ? t('Pas encore d’annonce de vos commerçants.')
                : t('Abonnez-vous à vos commerçants (en scannant leur QR code ou depuis l’onglet Commerces) pour recevoir leurs annonces ici.')
            }
          />
        ) : undefined
      }
      renderItem={({ item }) => (
        <Pressable onPress={() => router.push(`/shop/${item.shop_id}`)}>
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
              <Text style={{ fontWeight: '700', color: colors.primary }}>{item.shops?.name ?? t('Commerce')}</Text>
              <Text style={styles.muted}>{timeAgo(item.created_at)}</Text>
            </View>
            <Text style={[styles.body, { fontSize: 16 }]}>{item.body}</Text>
          </Card>
        </Pressable>
      )}
    />
  );
}
