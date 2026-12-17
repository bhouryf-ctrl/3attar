import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Button, Card, colors, Empty, Input, Loading, styles } from '../../components/ui';
import { openConversation } from '../../lib/conversations';
import { timeAgo } from '../../lib/links';
import { useSession } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import { categoryLabel, dt, type Announcement, type Product, type Shop } from '../../lib/types';
import { t } from '../../lib/i18n';

export default function ShopPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useSession();
  const [shop, setShop] = useState<Shop | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [items, setItems] = useState<Announcement[]>([]);
  const [subscribed, setSubscribed] = useState(false);
  const [followers, setFollowers] = useState<number | null>(null);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [checkout, setCheckout] = useState(false);
  const [mode, setMode] = useState<'retrait' | 'livraison'>('retrait');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const isOwner = !!shop && shop.owner_id === session?.user.id;

  const load = useCallback(async () => {
    const [s, p, a] = await Promise.all([
      supabase.from('shops').select('*').eq('id', id).maybeSingle(),
      supabase.from('products').select('*').eq('shop_id', id).order('name'),
      supabase.from('announcements').select('*').eq('shop_id', id).order('created_at', { ascending: false }).limit(5),
    ]);
    setShop(s.data as Shop | null);
    setProducts((p.data as Product[]) ?? []);
    setItems((a.data as Announcement[]) ?? []);
    if (session) {
      const { data: sub } = await supabase
        .from('subscriptions')
        .select('shop_id')
        .eq('shop_id', id)
        .eq('user_id', session.user.id)
        .maybeSingle();
      setSubscribed(!!sub);
      if (s.data && (s.data as Shop).owner_id === session.user.id) {
        const { count } = await supabase.from('subscriptions').select('*', { count: 'exact', head: true }).eq('shop_id', id);
        setFollowers(count ?? 0);
      }
    }
    setLoaded(true);
  }, [id, session]);

  useEffect(() => {
    load();
    // Stock mis à jour en direct
    const ch = supabase
      .channel(`products-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products', filter: `shop_id=eq.${id}` }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [id, load]);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    const list = t ? products.filter((p) => p.name.toLowerCase().includes(t)) : products;
    // Disponibles d'abord
    return [...list].sort((a, b) => Number(b.quantity > 0) - Number(a.quantity > 0));
  }, [products, q]);

  const cartLines = products.filter((p) => cart[p.id]).map((p) => ({ product: p, qty: cart[p.id] }));
  const cartCount = cartLines.reduce((s, l) => s + l.qty, 0);
  const cartTotal = cartLines.reduce((s, l) => s + (l.product.price ?? 0) * l.qty, 0);

  function change(p: Product, delta: number) {
    setCart((c) => {
      const next = Math.min(p.quantity, Math.max(0, (c[p.id] ?? 0) + delta));
      const copy = { ...c };
      if (next === 0) delete copy[p.id];
      else copy[p.id] = next;
      return copy;
    });
  }

  function needLogin() {
    router.push({ pathname: '/login', params: { next: `/shop/${id}` } });
  }

  async function toggle() {
    if (!session) return needLogin();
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
    if (!session) return needLogin();
    setBusy(true);
    const convId = await openConversation(id, session.user.id);
    setBusy(false);
    if (convId) router.push(`/chat/${convId}`);
  }

  async function order() {
    if (!session) return needLogin();
    setError(null);
    if (mode === 'livraison' && !address.trim()) return setError(t('Indiquez l’adresse de livraison.'));
    setBusy(true);
    const { data, error } = await supabase.rpc('place_order', {
      p_shop: id,
      p_items: cartLines.map((l) => ({ product_id: l.product.id, quantity: l.qty })),
      p_mode: mode,
      p_address: address.trim(),
      p_note: note.trim(),
    });
    setBusy(false);
    if (error) return setError(error.message);
    setCart({});
    setCheckout(false);
    setNote('');
    // Le client suit automatiquement le commerce où il commande
    if (!subscribed) {
      await supabase.from('subscriptions').insert({ shop_id: id, user_id: session.user.id });
      setSubscribed(true);
    }
    router.push(`/order/${data as string}`);
  }

  if (!loaded) return <Loading />;
  if (!shop) return <Empty text={t('Ce commerce n’existe plus.')} />;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Stack.Screen options={{ title: shop.name }} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: cartCount ? 100 : 24 }}>
        <Card>
          <Text style={styles.title}>{shop.name}</Text>
          <Text style={styles.muted}>
            {categoryLabel(shop.category)}
            {shop.address ? ` · ${shop.address}` : ''}
            {shop.city ? `, ${shop.city}` : ''}
          </Text>
          {shop.description ? <Text style={[styles.body, { marginTop: 8 }]}>{shop.description}</Text> : null}
          {followers !== null && <Text style={[styles.muted, { marginTop: 8 }]}>{t('{n} abonné(s)', { n: followers })}</Text>}
        </Card>

        {isOwner ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title={t('📦 Gérer le stock')} onPress={() => router.push('/(tabs)/stock')} style={{ flex: 1 }} />
            <Button title={t('QR code')} variant="secondary" onPress={() => router.push('/my-shop')} style={{ flex: 1 }} />
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button
              title={subscribed ? t('✓ Abonné') : t('🔔 S’abonner')}
              variant={subscribed ? 'secondary' : 'primary'}
              onPress={toggle}
              loading={busy && !checkout}
              style={{ flex: 1 }}
            />
            <Button title={t('💬 Poser une question')} variant="secondary" onPress={ask} style={{ flex: 1 }} />
          </View>
        )}

        {items[0] && (
          <Card style={{ marginTop: 12, backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }}>
            <Text style={{ fontWeight: '700', color: '#92400E' }}>📣 {items[0].body}</Text>
            <Text style={styles.muted}>{timeAgo(items[0].created_at)}</Text>
          </Card>
        )}

        <Text style={styles.h2}>{t('Produits')}</Text>
        {products.length > 6 && <Input value={q} onChangeText={setQ} placeholder={t('Rechercher un produit…')} />}
        {shown.length === 0 && (
          <Text style={[styles.muted, { marginBottom: 12 }]}>
            {products.length ? t('Aucun produit trouvé.') : t('Ce commerçant n’a pas encore mis ses produits en ligne. Posez-lui votre question !')}
          </Text>
        )}
        {shown.map((p) => {
          const inCart = cart[p.id] ?? 0;
          const available = p.quantity > 0;
          return (
            <Card key={p.id} style={{ flexDirection: 'row', alignItems: 'center', opacity: available ? 1 : 0.6 }}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.body, { fontWeight: '600' }]}>{p.name}</Text>
                <Text style={styles.muted}>
                  {p.price !== null ? `${dt(p.price)}${p.unit ? ` / ${p.unit}` : ''} · ` : ''}
                  <Text style={{ color: available ? colors.primary : colors.danger, fontWeight: '600' }}>
                    {available ? (isOwner ? t('{n} en stock', { n: p.quantity }) : t('Disponible')) : t('Épuisé')}
                  </Text>
                </Text>
              </View>
              {!isOwner && available && (
                inCart ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Round label="−" onPress={() => change(p, -1)} />
                    <Text style={{ minWidth: 26, textAlign: 'center', fontWeight: '700', fontSize: 16 }}>{inCart}</Text>
                    <Round label="+" onPress={() => change(p, 1)} disabled={inCart >= p.quantity} />
                  </View>
                ) : (
                  <Button title={t('Ajouter')} variant="secondary" onPress={() => change(p, 1)} style={{ paddingVertical: 8 }} />
                )
              )}
            </Card>
          );
        })}

        {items.length > 1 && (
          <>
            <Text style={styles.h2}>{t('Annonces précédentes')}</Text>
            {items.slice(1).map((a) => (
              <Card key={a.id}>
                <Text style={styles.body}>{a.body}</Text>
                <Text style={[styles.muted, { marginTop: 4 }]}>{timeAgo(a.created_at)}</Text>
              </Card>
            ))}
          </>
        )}
      </ScrollView>

      {cartCount > 0 && (
        <View style={{ position: 'absolute', left: 16, right: 16, bottom: 16 }}>
          <Button
            title={t('🛒 Commander {n} article(s)', { n: cartCount }) + (cartTotal > 0 ? ` · ${dt(cartTotal)}` : '')}
            onPress={() => {
              setError(null);
              setCheckout(true);
            }}
          />
        </View>
      )}

      <Modal visible={checkout} transparent animationType="slide" onRequestClose={() => setCheckout(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.35)' }}>
          <ScrollView
            style={{ maxHeight: '90%', backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20 }}
            contentContainerStyle={{ padding: 20 }}
          >
            <Text style={[styles.h2, { fontSize: 19 }]}>{t('Ma commande chez {name}', { name: shop.name })}</Text>
            {cartLines.map((l) => (
              <View key={l.product.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
                <Text style={[styles.body, { flex: 1 }]}>
                  {l.qty} × {l.product.name}
                </Text>
                {l.product.price !== null && <Text style={styles.body}>{dt(l.product.price * l.qty)}</Text>}
              </View>
            ))}
            {cartTotal > 0 && (
              <Text style={[styles.body, { fontWeight: '700', textAlign: 'right', marginTop: 6 }]}>{t('Total : {total}', { total: dt(cartTotal) })}</Text>
            )}

            <Text style={[styles.label, { marginTop: 14 }]}>{t('Comment ?')}</Text>
            <View style={{ flexDirection: 'row', marginBottom: 8 }}>
              {(['retrait', 'livraison'] as const).map((m) => (
                <Pressable key={m} onPress={() => setMode(m)} style={[styles.chip, mode === m && styles.chipActive]}>
                  <Text style={{ color: mode === m ? '#fff' : colors.text, fontWeight: '600' }}>
                    {m === 'retrait' ? t('🏪 Je passe la récupérer') : t('🛵 Livraison')}
                  </Text>
                </Pressable>
              ))}
            </View>
            {mode === 'livraison' && (
              <Input label={t('Adresse de livraison')} value={address} onChangeText={setAddress} placeholder={t('Immeuble, étage, rue…')} />
            )}
            <Input label={t('Note pour le commerçant (facultatif)')} value={note} onChangeText={setNote} multiline placeholder={t('Ex. pain bien cuit, je passe vers 18h')} />
            <Text style={[styles.muted, { marginBottom: 12 }]}>
              {t('Paiement à la remise. Le commerçant confirme la commande et vous êtes prévenu quand elle est prête.')}
            </Text>
            {error && <Text style={{ color: colors.danger, marginBottom: 10 }}>{error}</Text>}
            <Button title={t('Envoyer la commande')} onPress={order} loading={busy} />
            <Button title={t('Continuer mes achats')} variant="ghost" onPress={() => setCheckout(false)} style={{ marginTop: 4 }} />
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

function Round({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={{
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#E6F2F1',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Text style={{ fontSize: 19, color: colors.primary, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}
