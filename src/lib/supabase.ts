import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

// Valeurs publiques du projet Supabase « 3attar » (la clé publishable est faite pour être
// embarquée dans l'appli : la sécurité repose sur les règles RLS de la base).
// Les variables d'environnement EXPO_PUBLIC_* les remplacent si elles sont définies.
const DEFAULT_URL = 'https://ylayadusyhmrlmoflqae.supabase.co';
const DEFAULT_KEY = 'sb_publishable_zLaHz0qcRuUyaJXlfZoT3A_Ojq2mSss';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL || DEFAULT_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || DEFAULT_KEY;

export const supabaseConfigured = url.length > 0 && key.length > 0;

export const supabase = createClient(url || 'https://example.supabase.co', key || 'missing-key', {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web',
  },
});
