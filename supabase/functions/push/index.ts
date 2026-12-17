// 3attar : envoi des notifications push (appli fermée) via Firebase Cloud Messaging.
//
// Appelée par la base (pg_net) à chaque annonce, message ou commande, avec seulement
// { kind, id }. La fonction retrouve elle-même les destinataires et leurs jetons :
// un appel extérieur ne peut donc rien envoyer d'autre qu'une vraie notification,
// et chaque événement n'est envoyé qu'une fois (table push_events).
//
// Secret à ajouter dans Supabase (Edge Functions → Secrets) :
//   FIREBASE_SERVICE_ACCOUNT = contenu du fichier JSON du compte de service Firebase
import { createClient } from 'npm:@supabase/supabase-js@2';

type Kind = 'announcement' | 'message' | 'order_new' | 'order_status';
type Push = { tokens: (string | null | undefined)[]; title: string; body: string; data: Record<string, string> };

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

// Textes des notifications de commande, dans la langue du destinataire (fr ou tn = tunisien)
const STATUS_TEXT: Record<string, Record<string, string>> = {
  fr: {
    acceptee: 'Votre commande est acceptée ✅',
    prete: 'Votre commande est prête 🛍️',
    terminee: 'Commande terminée, merci !',
    refusee: 'Votre commande a été refusée ❌',
    annulee: 'Commande annulée par le client',
  },
  tn: {
    acceptee: 'الكوموند متاعك تقبلت ✅',
    prete: 'الكوموند متاعك حاضرة 🛍️',
    terminee: 'الكوموند كملت، يعيشك!',
    refusee: 'الكوموند متاعك ترفضت ❌',
    annulee: 'الحريف بطّل الكوموند',
  },
};
const TXT: Record<string, Record<string, string>> = {
  fr: { newOrder: '🛒 Nouvelle commande', aClient: 'Un client', delivery: 'livraison', pickup: 'retrait' },
  tn: { newOrder: '🛒 كوموند جديدة', aClient: 'حريف', delivery: 'توصيل', pickup: 'من الحانوت' },
};
const lng = (l: unknown) => (l === 'tn' ? 'tn' : 'fr');

// ---------- Jeton d'accès Google (compte de service) ----------

let cached: { token: string; exp: number } | null = null;

function b64url(data: ArrayBuffer | string): string {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function googleAccessToken(sa: { client_email: string; private_key: string }): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.exp - 60 > now) return cached.token;
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    }),
  );
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${claims}`));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${header}.${claims}.${b64url(sig)}`,
    }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`Jeton Google refusé : ${JSON.stringify(json)}`);
  cached = { token: json.access_token, exp: now + (json.expires_in ?? 3600) };
  return cached.token;
}

// ---------- Destinataires de chaque événement ----------

async function build(kind: Kind, id: string): Promise<{ key: string; push: Push } | null> {
  if (kind === 'announcement') {
    const { data: a } = await db.from('announcements').select('id, body, shop_id, shops(name)').eq('id', id).maybeSingle();
    if (!a) return null;
    const { data: subs } = await db.from('subscriptions').select('profiles(push_token)').eq('shop_id', a.shop_id);
    return {
      key: `announcement:${id}`,
      push: {
        tokens: (subs ?? []).map((s: any) => s.profiles?.push_token),
        title: (a as any).shops?.name ?? '3attar',
        body: a.body,
        data: { shopId: a.shop_id },
      },
    };
  }

  if (kind === 'message') {
    const { data: m } = await db
      .from('messages')
      .select('id, body, sender_id, conversation_id, conversations(client_id, shops(name, owner_id))')
      .eq('id', id)
      .maybeSingle();
    if (!m) return null;
    const conv = (m as any).conversations;
    const ownerId = conv?.shops?.owner_id;
    const fromShop = m.sender_id === ownerId;
    const recipient = fromShop ? conv.client_id : ownerId;
    const [{ data: to }, { data: from }] = await Promise.all([
      db.from('profiles').select('push_token, lang').eq('id', recipient).maybeSingle(),
      db.from('profiles').select('full_name').eq('id', m.sender_id).maybeSingle(),
    ]);
    return {
      key: `message:${id}`,
      push: {
        tokens: [to?.push_token],
        title: fromShop ? conv.shops.name : from?.full_name || TXT[lng(to?.lang)].aClient,
        body: m.body,
        data: { conversationId: m.conversation_id },
      },
    };
  }

  // Commandes
  const { data: o } = await db
    .from('orders')
    .select('id, status, mode, client_id, profiles(full_name), shops(name, owner_id)')
    .eq('id', id)
    .maybeSingle();
  if (!o) return null;
  const shop = (o as any).shops;

  if (kind === 'order_new') {
    const { data: owner } = await db.from('profiles').select('push_token, lang').eq('id', shop.owner_id).maybeSingle();
    const tx = TXT[lng(owner?.lang)];
    const client = (o as any).profiles?.full_name || tx.aClient;
    return {
      key: `order_new:${id}`,
      push: {
        tokens: [owner?.push_token],
        title: tx.newOrder,
        body: `${client} (${o.mode === 'livraison' ? tx.delivery : tx.pickup})`,
        data: { orderId: id },
      },
    };
  }

  if (!STATUS_TEXT.fr[o.status]) return null;
  const recipient = o.status === 'annulee' ? shop.owner_id : o.client_id;
  const { data: to } = await db.from('profiles').select('push_token, lang').eq('id', recipient).maybeSingle();
  const text = STATUS_TEXT[lng(to?.lang)][o.status];
  return {
    key: `order_status:${id}:${o.status}`,
    push: { tokens: [to?.push_token], title: shop.name, body: text, data: { orderId: id } },
  };
}

// ---------- Envoi ----------

async function send(push: Push, sa: any): Promise<{ sent: number; failed: number }> {
  const tokens = [...new Set(push.tokens.filter((t): t is string => !!t && !t.startsWith('ExponentPushToken')))];
  if (!tokens.length) return { sent: 0, failed: 0 };
  const access = await googleAccessToken(sa);
  let sent = 0;
  let failed = 0;
  await Promise.all(
    tokens.map(async (token) => {
      const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: {
            token,
            notification: { title: push.title, body: push.body },
            data: push.data,
            android: { priority: 'HIGH', notification: { channel_id: 'default', sound: 'default' } },
          },
        }),
      });
      if (res.ok) return sent++;
      failed++;
      const err = await res.text();
      // Jeton périmé (appli désinstallée…) : on l'efface
      if (res.status === 404 || err.includes('UNREGISTERED')) {
        await db.from('profiles').update({ push_token: null }).eq('push_token', token);
      } else {
        console.error('FCM', res.status, err);
      }
    }),
  );
  return { sent, failed };
}

Deno.serve(async (req) => {
  try {
    const { kind, id } = await req.json();
    if (!['announcement', 'message', 'order_new', 'order_status'].includes(kind) || typeof id !== 'string') {
      return new Response('Requête invalide', { status: 400 });
    }
    const raw = Deno.env.get('FIREBASE_SERVICE_ACCOUNT');
    if (!raw) return Response.json({ skipped: 'FIREBASE_SERVICE_ACCOUNT manquant' });

    const ev = await build(kind as Kind, id);
    if (!ev) return Response.json({ skipped: 'événement introuvable' });

    // Une seule fois par événement
    const { error: dup } = await db.from('push_events').insert({ key: ev.key });
    if (dup) return Response.json({ skipped: 'déjà envoyé' });

    const result = await send(ev.push, JSON.parse(raw));
    return Response.json(result);
  } catch (e) {
    console.error(e);
    return new Response(String(e), { status: 500 });
  }
});
