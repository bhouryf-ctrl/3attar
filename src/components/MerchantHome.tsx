import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSession } from '../lib/session';
import { supabase } from '../lib/supabase';
import type { Product } from '../lib/types';
import { Button, Card, colors, Input, styles } from './ui';
import { t } from '../lib/i18n';

const QUICK = ['🥖 Le pain est arrivé !', '🥛 Le lait est arrivé', '🍅 Arrivage de légumes frais', '🕐 Fermeture exceptionnelle aujourd’hui'];

/** Accueil du commerçant : chiffres du jour, alertes de stock et envoi d'annonces (notifications aux abonnés). */
export function MerchantHome() {
  const { myShop } = useSession();
  const [newOrders, setNewOrders] = useState(0);
  const [activeOrders, setActiveOrders] = useState(0);
  const [followers, setFollowers] = useState(0);
  const [lowStock, setLowStock] = useState<Product[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!myShop) return;
    setRefreshing(true);
    const [n, a, f, p] = await Promise.all([
      supabase.from('orders').select('*', { count: 'exact', head: true }).eq('shop_id', myShop.id).eq('status', 'nouvelle'),
      supabase.from('orders').select('*', { count: 'exact', head: true }).eq('shop_id', myShop.id).in('status', ['acceptee', 'prete']),
      supabase.from('subscriptions').select('*', { count: 'exact', head: true }).eq('shop_id', myShop.id),
      supabase.from('products').select('*').eq('shop_id', myShop.id).lte('quantity', 5).order('quantity'),
    ]);
    setNewOrders(n.count ?? 0);
    setActiveOrders(a.count ?? 0);
    setFollowers(f.count ?? 0);
    setLowStock((p.data as Product[]) ?? []);
    setRefreshing(false);
  }, [myShop]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function publish(body: string) {
    if (!myShop || !body.trim()) return;
    setBusy(true);
    const { error } = await supabase.from('announcements').insert({ shop_id: myShop.id, body: body.trim() });
    setBusy(false);
    setMsg(error ? error.message : t('Annonce envoyée à vos {n} abonné(s) ✅', { n: followers }));
    if (!error) setText('');
  }

  if (!myShop) {
    return (
      <View style={[styles.screen, { justifyContent: 'center' }]}>
        <Text style={[styles.title, { textAlign: 'center' }]}>{t('Bienvenue !')}</Text>
        <Text style={[styles.body, { textAlign: 'center', marginVertical: 16 }]}>
          {t('Créez votre boutique pour gérer votre stock, recevoir des commandes et prévenir vos clients.')}
        </Text>
        <Button title={t('Créer ma boutique')} onPress={() => router.push('/my-shop')} />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
    >
      <Text style={[styles.title, { marginBottom: 12 }]}>{myShop.name}</Text>

      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 2 }}>
        <Stat value={newOrders} label={t('Nouvelles commandes')} highlight={newOrders > 0} onPress={() => router.push('/(tabs)/orders')} />
        <Stat value={activeOrders} label={t('En préparation')} onPress={() => router.push('/(tabs)/orders')} />
        <Stat value={followers} label={t('Abonnés')} />
      </View>

      <Card style={{ marginTop: 10 }}>
        <Text style={styles.h2}>{t('📣 Prévenir mes clients')}</Text>
        <Text style={[styles.muted, { marginBottom: 10 }]}>{t('Vos abonnés reçoivent une notification.')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {QUICK.map((q) => (
            <Pressable key={q} onPress={() => publish(t(q))} style={styles.chip} disabled={busy}>
              <Text style={{ color: colors.text }}>{t(q)}</Text>
            </Pressable>
          ))}
        </View>
        <Input value={text} onChangeText={setText} placeholder={t('Ou écrivez votre annonce…')} multiline />
        <Button title={t('Envoyer l’annonce')} onPress={() => publish(text)} loading={busy} disabled={!text.trim()} />
        {msg && <Text style={{ color: colors.primary, marginTop: 10, fontWeight: '600' }}>{msg}</Text>}
      </Card>

      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={styles.h2}>{t('📦 Stock faible')}</Text>
          <Text style={{ color: colors.primary, fontWeight: '600' }} onPress={() => router.push('/(tabs)/stock')}>
            {t('Tout le stock ›')}
          </Text>
        </View>
        {lowStock.length === 0 ? (
          <Text style={styles.muted}>{t('Rien à signaler.')}</Text>
        ) : (
          lowStock.map((p) => (
            <View key={p.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
              <Text style={styles.body}>{p.name}</Text>
              <Text style={{ fontWeight: '700', color: p.quantity === 0 ? colors.danger : '#B45309' }}>
                {p.quantity === 0 ? t('Épuisé') : t('{n} restant(s)', { n: p.quantity })}
              </Text>
            </View>
          ))
        )}
      </Card>

      <Button title={t('QR code et infos de la boutique')} variant="secondary" onPress={() => router.push('/my-shop')} />
    </ScrollView>
  );
}

function Stat({ value, label, highlight, onPress }: { value: number; label: string; highlight?: boolean; onPress?: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        flex: 1,
        backgroundColor: highlight ? colors.accent : '#fff',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: highlight ? colors.accent : colors.border,
        padding: 12,
      }}
    >
      <Text style={{ fontSize: 26, fontWeight: '800', color: highlight ? '#fff' : colors.text }}>{value}</Text>
      <Text style={{ fontSize: 12, color: highlight ? '#fff' : colors.muted }}>{label}</Text>
    </Pressable>
  );
}
