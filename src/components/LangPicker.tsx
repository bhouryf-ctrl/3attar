import { Pressable, Text, View } from 'react-native';
import { LANGS, useLang } from '../lib/i18n';
import { colors, styles } from './ui';

/** Choix de la langue : français ou tunisien. */
export function LangPicker() {
  const { lang, setLang } = useLang();
  return (
    <View style={{ flexDirection: 'row', marginBottom: 8 }}>
      {LANGS.map((l) => (
        <Pressable
          key={l.key}
          accessibilityRole="button"
          accessibilityState={{ selected: lang === l.key }}
          onPress={() => setLang(l.key)}
          style={[styles.chip, lang === l.key && styles.chipActive]}
        >
          <Text style={{ color: lang === l.key ? '#fff' : colors.text, fontWeight: '600' }}>{l.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
