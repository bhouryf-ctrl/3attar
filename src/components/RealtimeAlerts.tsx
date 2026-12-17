import { useEffect } from 'react';
import { showLocal } from '../lib/notifications';
import { useSession } from '../lib/session';
import { supabase } from '../lib/supabase';
import { STATUS, type Message, type Order } from '../lib/types';
import { t } from '../lib/i18n';

/**
 * Alertes en direct pendant que l'appli tourne (même en arrière-plan) :
 * nouvelle commande et nouveau message pour le commerçant, changement d'état
 * de commande et réponse du commerçant pour le client.
 * Les règles d'accès de la base ne transmettent que ce qui concerne l'utilisateur.
 */
export function RealtimeAlerts() {
  const { session, myShop } = useSession();
  const me = session?.user.id;
  const shopId = myShop?.id;

  useEffect(() => {
    if (!me) return;
    const channel = supabase
      .channel(`alerts-${me}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (p) => {
        const m = p.new as Message;
        if (m.sender_id !== me) showLocal(t('💬 Nouveau message'), m.body);
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orders' }, (p) => {
        const o = p.new as Order;
        if (shopId && o.shop_id === shopId) showLocal(t('🛒 Nouvelle commande'), o.mode === 'livraison' ? t('À livrer') : t('Retrait en boutique'));
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders' }, (p) => {
        const o = p.new as Order;
        if (o.client_id === me && o.status !== 'annulee') showLocal(t('Votre commande'), t(STATUS[o.status].label));
        if (shopId && o.shop_id === shopId && o.status === 'annulee') showLocal(t('Commande annulée'), t('Le client a annulé sa commande'));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [me, shopId]);

  return null;
}
