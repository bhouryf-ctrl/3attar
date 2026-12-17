import { t } from './i18n';

export type Role = 'client' | 'commercant';

export type Profile = {
  id: string;
  full_name: string;
  role: Role;
  push_token: string | null;
};

export type Shop = {
  id: string;
  owner_id: string;
  name: string;
  category: string;
  address: string;
  city: string;
  description: string;
};

export type Announcement = {
  id: string;
  shop_id: string;
  body: string;
  created_at: string;
  shops?: Pick<Shop, 'id' | 'name'> | null;
};

export type Conversation = {
  id: string;
  shop_id: string;
  client_id: string;
  last_message_at: string;
  shops?: Pick<Shop, 'id' | 'name' | 'owner_id'> | null;
  profiles?: Pick<Profile, 'id' | 'full_name'> | null;
};

export type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

export const CATEGORIES: { key: string; label: string }[] = [
  { key: 'epicerie', label: 'Épicerie' },
  { key: 'boulangerie', label: 'Boulangerie' },
  { key: 'boucherie', label: 'Boucherie' },
  { key: 'fruits-legumes', label: 'Fruits et légumes' },
  { key: 'patisserie', label: 'Pâtisserie' },
  { key: 'pharmacie', label: 'Pharmacie' },
  { key: 'autre', label: 'Autre' },
];

export const categoryLabel = (key: string) => t(CATEGORIES.find((c) => c.key === key)?.label ?? key);

export type Product = {
  id: string;
  shop_id: string;
  name: string;
  price: number | null;
  unit: string;
  quantity: number;
};

export type OrderStatus = 'nouvelle' | 'acceptee' | 'prete' | 'terminee' | 'refusee' | 'annulee';

export type OrderItem = {
  id: string;
  order_id: string;
  product_id: string | null;
  name: string;
  unit: string;
  price: number | null;
  quantity: number;
};

export type Order = {
  id: string;
  shop_id: string;
  client_id: string;
  status: OrderStatus;
  mode: 'retrait' | 'livraison';
  address: string;
  note: string;
  total: number;
  created_at: string;
  updated_at: string;
  shops?: Pick<Shop, 'id' | 'name' | 'owner_id'> | null;
  profiles?: Pick<Profile, 'id' | 'full_name'> | null;
  order_items?: OrderItem[];
};

export const STATUS: Record<OrderStatus, { label: string; color: string; bg: string }> = {
  nouvelle: { label: 'Nouvelle', color: '#92400E', bg: '#FEF3C7' },
  acceptee: { label: 'Acceptée', color: '#1E40AF', bg: '#DBEAFE' },
  prete: { label: 'Prête', color: '#065F46', bg: '#D1FAE5' },
  terminee: { label: 'Terminée', color: '#374151', bg: '#E5E7EB' },
  refusee: { label: 'Refusée', color: '#991B1B', bg: '#FEE2E2' },
  annulee: { label: 'Annulée', color: '#6B7280', bg: '#F3F4F6' },
};

export const ACTIVE_STATUSES: OrderStatus[] = ['nouvelle', 'acceptee', 'prete'];

/** Prix en dinars tunisiens, 3 décimales (millimes). */
export const dt = (n: number | null | undefined) =>
  n === null || n === undefined ? '' : `${Number(n).toFixed(3).replace('.', ',')} DT`;
