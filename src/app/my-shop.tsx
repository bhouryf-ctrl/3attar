import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { Button, Card, colors, Input, styles } from '../components/ui';
import { shopJoinLink } from '../lib/links';
import { useSession } from '../lib/session';
import { supabase } from '../lib/supabase';
import { CATEGORIES } from '../lib/types';
import { t } from '../lib/i18n';

const QUICK = ['🥖 Le pain est arrivé !', '🥛 Le lait est arrivé', '🍅 Arrivage de légumes frais', '🕐 Fermeture exceptionnelle aujourd’hui'];

export default function MyShop() {
  const { session, profile, myShop, refresh } = useSession();
  const [name, setName] = useState('');
  const [category, setCategory] = useState('epicerie');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [description, setDescription] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (myShop) {
      setName(myShop.name);
      setCategory(myShop.category);
      setAddress(myShop.address);
      setCity(myShop.city);
      setDescription(myShop.description);
    }
  }, [myShop]);

  if (profile && profile.role !== 'commercant') {
    return (
      <View style={[styles.screen]}>
        <Text style={styles.body}>{t('Cette page est réservée aux comptes commerçants.')}</Text>
      </View>
    );
  }

  async function save() {
    if (!session || !name.trim()) {
      setMsg(t('Le nom de la boutique est obligatoire.'));
      return;
    }
    setBusy(true);
    setMsg(null);
    const fields = { name: name.trim(), category, address: address.trim(), city: city.trim(), description: description.trim() };
    const { error } = myShop
      ? await supabase.from('shops').update(fields).eq('id', myShop.id)
      : await supabase.from('shops').insert({ ...fields, owner_id: session.user.id });
    setBusy(false);
    if (error) setMsg(error.message);
    else {
      await refresh();
      setEditing(false);
      setMsg(t('Boutique enregistrée.'));
    }
  }

  async function publish(body: string) {
    if (!myShop || !body.trim()) return;
    setBusy(true);
    const { error } = await supabase.from('announcements').insert({ shop_id: myShop.id, body: body.trim() });
    setBusy(false);
    if (error) setMsg(error.message);
    else {
      setAnnouncement('');
      setMsg(t('Annonce envoyée à vos abonnés ✅'));
    }
  }

  const showForm = !myShop || editing;
  const link = myShop ? shopJoinLink(myShop.id) : '';

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
      {msg && <Text style={{ color: colors.primary, marginBottom: 12, fontWeight: '600' }}>{msg}</Text>}

      {myShop && !editing && (
        <>
          <Card>
            <Text style={styles.h2}>{t('Envoyer une annonce')}</Text>
            <Text style={[styles.muted, { marginBottom: 10 }]}>{t('Tous vos abonnés reçoivent une notification.')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {QUICK.map((q) => (
                <Pressable key={q} onPress={() => publish(t(q))} style={styles.chip} disabled={busy}>
                  <Text style={{ color: colors.text }}>{t(q)}</Text>
                </Pressable>
              ))}
            </View>
            <Input value={announcement} onChangeText={setAnnouncement} placeholder={t('Ou écrivez votre annonce…')} multiline />
            <Button title={t('Publier')} onPress={() => publish(announcement)} loading={busy} disabled={!announcement.trim()} />
          </Card>

          <Card style={{ alignItems: 'center' }}>
            <Text style={styles.h2}>{t('QR code de la boutique')}</Text>
            <Text style={[styles.muted, { textAlign: 'center', marginBottom: 12 }]}>
              {t('Affichez-le dans votre commerce : en le scannant, vos clients s’abonnent directement.')}
            </Text>
            <View style={{ padding: 12, backgroundColor: '#fff' }}>
              <QRCode value={link} size={220} />
            </View>
            <Text style={{ fontSize: 18, fontWeight: '700', marginTop: 8, color: colors.text }}>{myShop.name}</Text>
            <Text style={[styles.muted, { marginTop: 4 }]} selectable>
              {link}
            </Text>
            {Platform.OS !== 'web' && (
              <Button
                title={t('Partager le lien')}
                variant="secondary"
                style={{ marginTop: 12, alignSelf: 'stretch' }}
                onPress={() => Share.share({ message: t('Abonnez-vous à {name} sur 3attar : {link}', { name: myShop.name, link }) })}
              />
            )}
          </Card>

          <Button title={t('Voir ma page publique')} variant="secondary" onPress={() => router.push(`/shop/${myShop.id}`)} />
          <Button title={t('Modifier les informations')} variant="ghost" style={{ marginTop: 8 }} onPress={() => setEditing(true)} />
        </>
      )}

      {showForm && (
        <Card>
          <Text style={styles.h2}>{myShop ? t('Modifier la boutique') : t('Créer ma boutique')}</Text>
          <Input label={t('Nom de la boutique')} value={name} onChangeText={setName} placeholder={t('Ex. Épicerie Ben Salah')} />
          <Text style={styles.label}>{t('Catégorie')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 }}>
            {CATEGORIES.map((c) => (
              <Pressable key={c.key} onPress={() => setCategory(c.key)} style={[styles.chip, category === c.key && styles.chipActive]}>
                <Text style={{ color: category === c.key ? '#fff' : colors.text }}>{t(c.label)}</Text>
              </Pressable>
            ))}
          </View>
          <Input label={t('Adresse')} value={address} onChangeText={setAddress} placeholder={t('Rue, quartier')} />
          <Input label={t('Ville')} value={city} onChangeText={setCity} placeholder={t('Ex. Tunis, Sfax, Sousse…')} />
          <Input label={t('Description')} value={description} onChangeText={setDescription} multiline placeholder={t('Horaires, spécialités…')} />
          <Button title={t('Enregistrer')} onPress={save} loading={busy} />
          {myShop && <Button title={t('Annuler')} variant="ghost" onPress={() => setEditing(false)} style={{ marginTop: 8 }} />}
        </Card>
      )}
    </ScrollView>
  );
}
