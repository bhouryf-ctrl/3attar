import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Text, TextInput, View } from 'react-native';
import { Button, colors, Empty, styles } from '../../components/ui';
import { useSession } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import type { Conversation, Message } from '../../lib/types';
import { locale, t } from '../../lib/i18n';

const QUICK_REPLIES = ['Oui, disponible ✅', 'Non, plus en stock ❌', 'J’ai un équivalent 👍', 'Arrivage demain 🚚'];

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useSession();
  const [conv, setConv] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const list = useRef<FlatList<Message>>(null);
  const me = session?.user.id;
  const iAmShop = conv?.shops?.owner_id === me;

  useEffect(() => {
    if (!id) return;
    supabase
      .from('conversations')
      .select('*, shops(id, name, owner_id), profiles(id, full_name)')
      .eq('id', id)
      .maybeSingle()
      .then(({ data }) => setConv(data as Conversation | null));
    supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', id)
      .order('created_at')
      .then(({ data }) => setMessages((data as Message[]) ?? []));

    const channel = supabase
      .channel(`chat-${id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${id}` },
        (payload) => {
          const m = payload.new as Message;
          setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [id]);

  async function send(body: string) {
    const t = body.trim();
    if (!t || !me) return;
    setSending(true);
    const { data, error } = await supabase
      .from('messages')
      .insert({ conversation_id: id, sender_id: me, body: t })
      .select('*')
      .single();
    setSending(false);
    if (!error && data) {
      setText('');
      setMessages((prev) => (prev.some((x) => x.id === data.id) ? prev : [...prev, data as Message]));
    }
  }

  const title = iAmShop ? conv?.profiles?.full_name || t('Client') : conv?.shops?.name || t('Discussion');

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <Stack.Screen options={{ title }} />
      <FlatList
        ref={list}
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 16, flexGrow: 1 }}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
        ListEmptyComponent={
          <Empty text={iAmShop ? t('Pas encore de message.') : t('Posez votre question : « Avez-vous du lait demi-écrémé ? »')} />
        }
        renderItem={({ item }) => {
          const mine = item.sender_id === me;
          return (
            <View
              style={{
                alignSelf: mine ? 'flex-end' : 'flex-start',
                backgroundColor: mine ? colors.primary : '#fff',
                borderColor: colors.border,
                borderWidth: mine ? 0 : 1,
                borderRadius: 16,
                paddingHorizontal: 14,
                paddingVertical: 9,
                marginBottom: 8,
                maxWidth: '80%',
              }}
            >
              <Text style={{ color: mine ? '#fff' : colors.text, fontSize: 16 }}>{item.body}</Text>
              <Text style={{ color: mine ? '#D1FAE5' : colors.muted, fontSize: 11, marginTop: 2, alignSelf: 'flex-end' }}>
                {new Date(item.created_at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}
              </Text>
            </View>
          );
        }}
      />
      {iAmShop && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12 }}>
          {QUICK_REPLIES.map((r) => (
            <Text key={r} onPress={() => send(t(r))} style={[styles.chip, { color: colors.text }]}>
              {t(r)}
            </Text>
          ))}
        </View>
      )}
      <View style={{ flexDirection: 'row', padding: 12, gap: 8, borderTopWidth: 1, borderColor: colors.border, backgroundColor: '#fff' }}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={t('Votre message…')}
          placeholderTextColor={colors.muted}
          style={[styles.input, { flex: 1 }]}
          multiline
        />
        <Button title={t('Envoyer')} onPress={() => send(text)} loading={sending} disabled={!text.trim()} />
      </View>
    </KeyboardAvoidingView>
  );
}
