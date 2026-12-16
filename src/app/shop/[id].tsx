import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { Button, Card, colors, Empty, Loading, styles } from '../../components/ui';
import { timeAgo } from '../../lib/links';
import { useSession } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import { categoryLabel, type Announcement, type Shop } from '../../lib/types';

export async function openConversation(shopId: string, userId: string): Promise<string | null> {
  const { data: existing } = await supabase
    .from('conversations')
    .select('id')
    .eq('shop_id', shopId)
    .eq('client_id', userId)
    .maybeSingle();
  if (existing) return existing.id as string;
  const { data, error } = await supabase
    .from('conversations')
    .insert({ shop_id: shopId, client_id: userId })
    .select('id')
    .single();
  if (error) return null;
  return data.id as string;
}

export default function ShopPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useSession();
  const [shop, setShop] = useState<Shop | null>(null);
  const [items, setItems] = useState<Announcement[]>([]);
  const [subscribed, setSubscribed] = useState(false);
  const [followers, setFollowers] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const isOwner = !!shop && shop.owner_id === session?.user.id;

  const load = useCallback(async () => {
    const { data: s } = await supabase.from('shops').select('*').eq('id', id).maybeSingle();
    setShop(s as Shop | null);
    const { data: a } = await supabase
      .from('announcements')
      .select('*')
      .eq('shop_id', id)
      .order('created_at', { ascending: false })
      .limit(50);
    setItems((a as Announcement[]) ?? []);
    if (session) {
      const { data: sub } = await supabase
        .from('subscriptions')
        .select('shop_id')
        .eq('shop_id', id)
        .eq('user_id', session.user.id)
        .maybeSingle();
      setSubscribed(!!sub);
      if (s && (s as Shop).owner_id === session.user.id) {
        const { count } = await supabase.from('subscriptions').select('*', { count: 'exact', head: true }).eq('shop_id', id);
        setFollowers(count ?? 0);
      }
    }
    setLoaded(true);
  }, [id, session]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggle() {
    if (!session) return router.push({ pathname: '/login', params: { next: `/shop/${id}` } });
    setBusy(true);
    if (subscribed) {
      await supabase.from('subscriptions').delete().eq('shop_id', id).eq('user_id', session.user.id);
      setSubscribed(false);
    } else {
      await supabase.from('subscriptions').insert({ shop_id: id, user_id: session.user.id });
      setSubscribed(true);
    }
    setBusy(false);
  }

  async function ask() {
    if (!session) return router.push({ pathname: '/login', params: { next: `/shop/${id}` } });
    setBusy(true);
    const convId = await openConversation(id, session.user.id);
    setBusy(false);
    if (convId) router.push(`/chat/${convId}`);
  }

  if (!loaded) return <Loading />;
  if (!shop) return <Empty text="Ce commerce n’existe plus." />;

  return (
    <>
      <Stack.Screen options={{ title: shop.name }} />
      <FlatList
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={{ padding: 16 }}
        data={items}
        keyExtractor={(a) => a.id}
        ListHeaderComponent={
          <View>
            <Card>
              <Text style={styles.title}>{shop.name}</Text>
              <Text style={styles.muted}>
                {categoryLabel(shop.category)}
                {shop.address ? ` · ${shop.address}` : ''}
                {shop.city ? `, ${shop.city}` : ''}
              </Text>
              {shop.description ? <Text style={[styles.body, { marginTop: 8 }]}>{shop.description}</Text> : null}
              {followers !== null && <Text style={[styles.muted, { marginTop: 8 }]}>{followers} abonné(s)</Text>}
            </Card>
            {isOwner ? (
              <Button title="Gérer ma boutique" onPress={() => router.push('/my-shop')} />
            ) : (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button
                  title={subscribed ? '✓ Abonné' : '🔔 S’abonner'}
                  variant={subscribed ? 'secondary' : 'primary'}
                  onPress={toggle}
                  loading={busy}
                  style={{ flex: 1 }}
                />
                <Button title="💬 Poser une question" variant="secondary" onPress={ask} style={{ flex: 1 }} />
              </View>
            )}
            <Text style={styles.h2}>Annonces</Text>
          </View>
        }
        ListEmptyComponent={<Empty text="Aucune annonce pour le moment." />}
        renderItem={({ item }) => (
          <Card>
            <Text style={[styles.body, { fontSize: 16 }]}>{item.body}</Text>
            <Text style={[styles.muted, { marginTop: 4 }]}>{timeAgo(item.created_at)}</Text>
          </Card>
        )}
      />
    </>
  );
}
