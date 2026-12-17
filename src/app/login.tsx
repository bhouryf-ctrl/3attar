import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Button, colors, Input, styles } from '../components/ui';
import { supabase } from '../lib/supabase';
import type { Role } from '../lib/types';
import { LangPicker } from '../components/LangPicker';
import { t } from '../lib/i18n';

export default function Login() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<Role>('client');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const go = () => router.replace((next as any) || '/(tabs)');

  async function submit() {
    setError(null);
    setInfo(null);
    if (!email.trim() || password.length < 6) {
      setError(t('E-mail et mot de passe (6 caractères minimum) obligatoires.'));
      return;
    }
    setBusy(true);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        go();
      } else {
        if (!fullName.trim()) throw new Error(t('Indiquez votre nom.'));
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: fullName.trim(), role } },
        });
        if (error) throw error;
        if (data.session) {
          if (role === 'commercant') router.replace('/my-shop');
          else go();
        } else {
          setInfo(t('Compte créé. Confirmez votre adresse depuis l’e-mail reçu, puis connectez-vous.'));
          setMode('login');
        }
      }
    } catch (e: any) {
      setError(traduire(e?.message ?? String(e)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 72, maxWidth: 480, width: '100%', alignSelf: 'center' }}>
        <LangPicker />
        <Text style={{ fontSize: 40, fontWeight: '800', color: colors.primary }}>3attar</Text>
        <Text style={[styles.muted, { fontSize: 16, marginBottom: 28 }]}>
          {t('Les commerçants de votre quartier, à portée de message.')}
        </Text>

        {mode === 'signup' && (
          <>
            <Input label={t('Nom')} value={fullName} onChangeText={setFullName} placeholder={t('Votre nom ou celui de la boutique')} />
            <Text style={styles.label}>{t('Je suis')}</Text>
            <View style={{ flexDirection: 'row', marginBottom: 12 }}>
              {(['client', 'commercant'] as Role[]).map((r) => (
                <Pressable key={r} onPress={() => setRole(r)} style={[styles.chip, role === r && styles.chipActive]}>
                  <Text style={{ color: role === r ? '#fff' : colors.text, fontWeight: '600' }}>
                    {r === 'client' ? t('Client') : t('Commerçant')}
                  </Text>
                </Pressable>
              ))}
            </View>
          </>
        )}

        <Input label={t('E-mail')} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <Input label={t('Mot de passe')} value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />

        {error && <Text style={{ color: colors.danger, marginBottom: 12 }}>{error}</Text>}
        {info && <Text style={{ color: colors.primary, marginBottom: 12 }}>{info}</Text>}

        <Button title={mode === 'login' ? t('Se connecter') : t('Créer mon compte')} onPress={submit} loading={busy} />
        <Button
          variant="ghost"
          style={{ marginTop: 8 }}
          title={mode === 'login' ? t('Pas encore de compte ? S’inscrire') : t('Déjà inscrit ? Se connecter')}
          onPress={() => {
            setMode(mode === 'login' ? 'signup' : 'login');
            setError(null);
          }}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function traduire(msg: string): string {
  if (/invalid login credentials/i.test(msg)) return t('E-mail ou mot de passe incorrect.');
  if (/already registered/i.test(msg)) return t('Un compte existe déjà avec cet e-mail.');
  if (/email not confirmed/i.test(msg)) return t('Adresse e-mail pas encore confirmée.');
  return msg;
}
