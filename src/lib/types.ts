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

export const categoryLabel = (key: string) => CATEGORIES.find((c) => c.key === key)?.label ?? key;
