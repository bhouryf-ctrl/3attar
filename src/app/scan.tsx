import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { Button, colors, Screen, styles } from '../components/ui';
import { shopIdFromScan } from '../lib/links';
import { t } from '../lib/i18n';

export default function Scan() {
  const [permission, requestPermission] = useCameraPermissions();
  const [error, setError] = useState<string | null>(null);
  const done = useRef(false);

  if (Platform.OS === 'web') {
    return (
      <Screen>
        <Text style={styles.body}>
          {t('Sur ordinateur, scannez le QR code avec l’appareil photo de votre téléphone : il ouvrira directement la page d’abonnement.')}
        </Text>
      </Screen>
    );
  }

  if (!permission) return <Screen />;
  if (!permission.granted) {
    return (
      <Screen style={{ justifyContent: 'center' }}>
        <Text style={[styles.body, { marginBottom: 16, textAlign: 'center' }]}>
          {t('L’appareil photo sert à scanner le QR code affiché chez votre commerçant.')}
        </Text>
        <Button title={t('Autoriser l’appareil photo')} onPress={requestPermission} />
      </Screen>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView
        style={{ flex: 1 }}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={({ data }) => {
          if (done.current) return;
          const id = shopIdFromScan(data);
          if (!id) {
            setError(t('Ce QR code n’est pas celui d’un commerce 3attar.'));
            return;
          }
          done.current = true;
          router.replace(`/s/${id}`);
        }}
      />
      <View style={{ position: 'absolute', bottom: 40, left: 16, right: 16 }}>
        <Text
          style={{
            color: '#fff',
            textAlign: 'center',
            fontSize: 16,
            backgroundColor: error ? colors.danger : 'rgba(0,0,0,0.55)',
            padding: 12,
            borderRadius: 12,
            overflow: 'hidden',
          }}
        >
          {error ?? t('Visez le QR code du commerçant')}
        </Text>
      </View>
    </View>
  );
}
