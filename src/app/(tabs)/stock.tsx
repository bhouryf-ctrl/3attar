import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, Text, View } from 'react-native';
import { Button, Card, colors, Empty, Input, styles } from '../../components/ui';
import { useSession } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import { dt, type Product } from '../../lib/types';
import { t } from '../../lib/i18n';

type Draft = { id?: string; name: string; price: string; unit: string; quantity: string };
const EMPTY: Draft = { name: '', price: '', unit: '', quantity: '0' };

export default function Stock() {
  const { myShop } = useSession();
  const [products, setProducts] = useState<Product[]>([]);
  const [q, setQ] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!myShop) return;
    const { data } = await supabase.from('products').select('*').eq('shop_id', myShop.id).order('name');
    setProducts((data as Product[]) ?? []);
  }, [myShop]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? products.filter((p) => p.name.toLowerCase().includes(t)) : products;
  }, [products, q]);

  async function adjust(p: Product, delta: number) {
    const quantity = Math.max(0, p.quantity + delta);
    setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, quantity } : x)));
    await supabase.from('products').update({ quantity, updated_at: new Date().toISOString() }).eq('id', p.id);
  }

  async function save() {
    if (!myShop || !draft) return;
    const name = draft.name.trim();
    const price = draft.price.trim() ? Number(draft.price.replace(',', '.')) : null;
    const quantity = parseInt(draft.quantity || '0', 10);
    if (!name) return setError(t('Le nom est obligatoire.'));
    if (price !== null && (isNaN(price) || price < 0)) return setError(t('Prix invalide.'));
    if (isNaN(quantity) || quantity < 0) return setError(t('Quantité invalide.'));
    setBusy(true);
    const fields = { name, price, unit: draft.unit.trim(), quantity, updated_at: new Date().toISOString() };
    const { error } = draft.id
      ? await supabase.from('products').update(fields).eq('id', draft.id)
      : await supabase.from('products').insert({ ...fields, shop_id: myShop.id });
    setBusy(false);
    if (error) return setError(error.message);
    setDraft(null);
    load();
  }

  async function remove() {
    if (!draft?.id) return;
    setBusy(true);
    await supabase.from('products').delete().eq('id', draft.id);
    setBusy(false);
    setDraft(null);
    load();
  }

  if (!myShop) {
    return (
      <View style={styles.screen}>
        <Empty text={t('Créez d’abord votre boutique.')} />
        <Button title={t('Créer ma boutique')} onPress={() => router.push('/my-shop')} style={{ marginTop: 16 }} />
      </View>
    );
  }

  const outOfStock = products.filter((p) => p.quantity === 0).length;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <FlatList
        contentContainerStyle={{ padding: 16, paddingBottom: 96 }}
        data={filtered}
        keyExtractor={(p) => p.id}
        ListHeaderComponent={
          <View>
            <Input value={q} onChangeText={setQ} placeholder={t('Rechercher un produit…')} />
            <Text style={[styles.muted, { marginBottom: 8 }]}>
              {t('{n} produit(s)', { n: products.length })}
              {outOfStock ? t(' · {n} épuisé(s)', { n: outOfStock }) : ''}
              {t('. Touchez un produit pour le modifier.')}
            </Text>
          </View>
        }
        ListEmptyComponent={<Empty text={t('Aucun produit. Ajoutez ce que vous avez en stock : vos clients pourront le voir et le commander.')} />}
        renderItem={({ item }) => (
          <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Pressable
              style={{ flex: 1 }}
              onPress={() => {
                setError(null);
                setDraft({
                  id: item.id,
                  name: item.name,
                  price: item.price === null ? '' : String(item.price),
                  unit: item.unit,
                  quantity: String(item.quantity),
                });
              }}
            >
              <Text style={[styles.body, { fontWeight: '600' }]}>{item.name}</Text>
              <Text style={styles.muted}>
                {item.price !== null ? dt(item.price) : t('Prix non indiqué')}
                {item.unit ? ` / ${item.unit}` : ''}
              </Text>
            </Pressable>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Step label="−" onPress={() => adjust(item, -1)} />
              <Text
                style={{
                  minWidth: 40,
                  textAlign: 'center',
                  fontSize: 17,
                  fontWeight: '700',
                  color: item.quantity === 0 ? colors.danger : colors.text,
                }}
              >
                {item.quantity}
              </Text>
              <Step label="+" onPress={() => adjust(item, 1)} />
            </View>
          </Card>
        )}
      />

      <View style={{ position: 'absolute', left: 16, right: 16, bottom: 16 }}>
        <Button
          title={t('+ Ajouter un produit')}
          onPress={() => {
            setError(null);
            setDraft({ ...EMPTY });
          }}
        />
      </View>

      <Modal visible={!!draft} transparent animationType="slide" onRequestClose={() => setDraft(null)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.35)' }}>
          <View style={{ backgroundColor: colors.bg, padding: 20, borderTopLeftRadius: 20, borderTopRightRadius: 20 }}>
            <Text style={[styles.h2, { fontSize: 19 }]}>{draft?.id ? t('Modifier le produit') : t('Nouveau produit')}</Text>
            {draft && (
              <>
                <Input label={t('Nom')} value={draft.name} onChangeText={(name) => setDraft({ ...draft, name })} placeholder={t('Ex. Lait 1 L')} />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Input
                      label={t('Prix (DT)')}
                      value={draft.price}
                      onChangeText={(price) => setDraft({ ...draft, price })}
                      keyboardType="decimal-pad"
                      placeholder="1,350"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Input label={t('Unité')} value={draft.unit} onChangeText={(unit) => setDraft({ ...draft, unit })} placeholder={t('kg, pièce…')} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Input
                      label={t('En stock')}
                      value={draft.quantity}
                      onChangeText={(quantity) => setDraft({ ...draft, quantity: quantity.replace(/[^0-9]/g, '') })}
                      keyboardType="number-pad"
                    />
                  </View>
                </View>
              </>
            )}
            {error && <Text style={{ color: colors.danger, marginBottom: 8 }}>{error}</Text>}
            <Button title={t('Enregistrer')} onPress={save} loading={busy} />
            {draft?.id && <Button title={t('Supprimer ce produit')} variant="ghost" onPress={remove} style={{ marginTop: 4 }} />}
            <Button title={t('Annuler')} variant="ghost" onPress={() => setDraft(null)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Step({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={{
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: '#E6F2F1',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontSize: 20, color: colors.primary, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}
