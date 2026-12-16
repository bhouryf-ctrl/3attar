import { supabase } from './supabase';

/** Retrouve ou crée la conversation entre un commerce et un client. */
export async function openConversation(shopId: string, clientId: string): Promise<string | null> {
  const { data: existing } = await supabase
    .from('conversations')
    .select('id')
    .eq('shop_id', shopId)
    .eq('client_id', clientId)
    .maybeSingle();
  if (existing) return existing.id as string;
  const { data, error } = await supabase
    .from('conversations')
    .insert({ shop_id: shopId, client_id: clientId })
    .select('id')
    .single();
  if (error) return null;
  return data.id as string;
}
