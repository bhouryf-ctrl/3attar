import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { Card, colors, Empty, styles } from '../../components/ui';
import { timeAgo } from '../../lib/links';
import { useSession } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import type { Conversation } from '../../lib/types';
import { t } from '../../lib/i18n';

export default function Messages() {
  const { session, myShop } = useSession();
  const [convs, setConvs] = useState<Conversation[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    // La sécurité (RLS) ne renvoie que les conversations dont on fait partie
    const { data } = await supabase
      .from('conversations')
      .select('*, shops(id, name, owner_id), profiles(id, full_name)')
      .order('last_message_at', { ascending: false });
    setConvs((data as Conversation[]) ?? []);
    setRefreshing(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <FlatList
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: 16 }}
      data={convs}
      keyExtractor={(c) => c.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
      ListEmptyComponent={
        <Empty
          text={
            myShop
              ? t('Les questions de vos clients apparaîtront ici.')
              : t('Ouvrez la page d’un commerce et touchez « Poser une question » pour lui écrire.')
          }
        />
      }
      renderItem={({ item }) => {
        const iAmShop = item.shops?.owner_id === session?.user.id;
        const title = iAmShop ? item.profiles?.full_name || t('Client') : item.shops?.name || t('Commerce');
        return (
          <Pressable onPress={() => router.push(`/chat/${item.id}`)}>
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={[styles.body, { fontWeight: '700' }]}>{title}</Text>
                <Text style={styles.muted}>{timeAgo(item.last_message_at)}</Text>
              </View>
              <Text style={styles.muted}>{iAmShop ? t('Client de votre boutique') : t('Commerçant')}</Text>
            </Card>
          </Pressable>
        );
      }}
    />
  );
}
