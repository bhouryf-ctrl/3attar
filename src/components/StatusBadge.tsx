import { Text } from 'react-native';
import { STATUS, type OrderStatus } from '../lib/types';
import { t } from '../lib/i18n';

export function StatusBadge({ status }: { status: OrderStatus }) {
  const s = STATUS[status];
  return (
    <Text
      style={{
        color: s.color,
        backgroundColor: s.bg,
        paddingHorizontal: 10,
        paddingVertical: 3,
        borderRadius: 10,
        overflow: 'hidden',
        fontSize: 13,
        fontWeight: '600',
      }}
    >
      {t(s.label)}
    </Text>
  );
}
