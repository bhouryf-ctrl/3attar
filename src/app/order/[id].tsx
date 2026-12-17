import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { StatusBadge } from '../../components/StatusBadge';
import { Button, Card, colors, Empty, Loading, styles } from '../../components/ui';
import { openConversation } from '../../lib/conversations';
import { useSession } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import { dt, type Order, type OrderStatus } from '../../lib/types';
import { locale, t } from '../../lib/i18n';

const STEPS: OrderStatus[] = ['nouvelle', 'acceptee', 'prete', 'terminee'];
const STEP_LABEL: Record<string, string> = { nouvelle: 'Envoyée', acceptee: 'Acceptée', prete: 'Prête', terminee: 'Terminée' };

export default function OrderPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useSession();
  const [order, setOrder] = useState<Order | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('orders')
      .select('*, shops(id, name, owner_id), profiles(id, full_name), order_items(*)')
      .eq('id', id)
      .maybeSingle();
    setOrder(data as Order | null);
    setLoaded(true);
  }, [id]);

  useEffect(() => {
    load();
    const ch = supabase
      .channel(`order-${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${id}` }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [id, load]);

  async function setStatus(status: OrderStatus) {
    setBusy(status);
    setError(null);
    const { error } = await supabase.rpc('set_order_status', { p_order: id, p_status: status });
    setBusy(null);
    if (error) setError(error.message);
    else load();
  }

  async function chat() {
    if (!order || !session) return;
    const conv = await openConversation(order.shop_id, order.client_id);
    if (conv) router.push(`/chat/${conv}`);
  }

  if (!loaded) return <Loading />;
  if (!order) return <Empty text={t('Commande introuvable.')} />;

  const isOwner = order.shops?.owner_id === session?.user.id;
  const stepIndex = STEPS.indexOf(order.status);
  const closed = order.status === 'refusee' || order.status === 'annulee';

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16 }}>
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={[styles.title, { fontSize: 19, flex: 1 }]}>
            {isOwner ? order.profiles?.full_name || t('Client') : order.shops?.name}
          </Text>
          <StatusBadge status={order.status} />
        </View>
        <Text style={[styles.muted, { marginTop: 4 }]}>
          {t('Passée le {date}', {
            date: new Date(order.created_at).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
          })}
        </Text>

        {!closed && (
          <View style={{ flexDirection: 'row', marginTop: 14 }}>
            {STEPS.map((s, i) => (
              <View key={s} style={{ flex: 1, alignItems: 'center' }}>
                <View
                  style={{
                    width: 14,
                    height: 14,
                    borderRadius: 7,
                    backgroundColor: i <= stepIndex ? colors.primary : colors.border,
                  }}
                />
                <Text style={{ fontSize: 11, marginTop: 4, color: i <= stepIndex ? colors.primary : colors.muted }}>
                  {t(STEP_LABEL[s])}
                </Text>
              </View>
            ))}
          </View>
        )}
      </Card>

      <Card>
        <Text style={styles.h2}>{t('Articles')}</Text>
        {(order.order_items ?? []).map((it) => (
          <View key={it.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 }}>
            <Text style={[styles.body, { flex: 1 }]}>
              {it.quantity} × {it.name}
              {it.unit ? ` (${it.unit})` : ''}
            </Text>
            {it.price !== null && <Text style={styles.body}>{dt(it.price * it.quantity)}</Text>}
          </View>
        ))}
        {order.total > 0 && (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderColor: colors.border, marginTop: 8, paddingTop: 8 }}>
            <Text style={[styles.body, { fontWeight: '700' }]}>{t('Total')}</Text>
            <Text style={[styles.body, { fontWeight: '700' }]}>{dt(order.total)}</Text>
          </View>
        )}
      </Card>

      <Card>
        <Text style={styles.body}>
          {order.mode === 'livraison' ? t('🛵 Livraison : {address}', { address: order.address }) : t('🏪 Retrait en boutique')}
        </Text>
        {order.note ? <Text style={[styles.muted, { marginTop: 6 }]}>{t('Note : {note}', { note: order.note })}</Text> : null}
        <Text style={[styles.muted, { marginTop: 6 }]}>{t('Paiement à la remise de la commande.')}</Text>
      </Card>

      {error && <Text style={{ color: colors.danger, marginBottom: 10 }}>{error}</Text>}

      {isOwner && order.status === 'nouvelle' && (
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
          <Button title={t('✅ Accepter')} onPress={() => setStatus('acceptee')} loading={busy === 'acceptee'} style={{ flex: 1 }} />
          <Button title={t('Refuser')} variant="secondary" onPress={() => setStatus('refusee')} loading={busy === 'refusee'} style={{ flex: 1 }} />
        </View>
      )}
      {isOwner && order.status === 'acceptee' && (
        <Button title={t('🛍️ Commande prête')} onPress={() => setStatus('prete')} loading={busy === 'prete'} style={{ marginBottom: 8 }} />
      )}
      {isOwner && order.status === 'prete' && (
        <Button title={t('Remise au client (terminer)')} onPress={() => setStatus('terminee')} loading={busy === 'terminee'} style={{ marginBottom: 8 }} />
      )}
      {!isOwner && order.status === 'nouvelle' && (
        <Button title={t('Annuler ma commande')} variant="secondary" onPress={() => setStatus('annulee')} loading={busy === 'annulee'} style={{ marginBottom: 8 }} />
      )}
      {isOwner && order.status === 'nouvelle' && (
        <Text style={[styles.muted, { marginBottom: 8 }]}>{t('Accepter retire les articles de votre stock.')}</Text>
      )}

      <Button title={isOwner ? t('💬 Écrire au client') : t('💬 Écrire au commerçant')} variant="ghost" onPress={chat} />
    </ScrollView>
  );
}
