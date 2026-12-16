import { ClientFeed } from '../../components/ClientFeed';
import { MerchantHome } from '../../components/MerchantHome';
import { useSession } from '../../lib/session';

export default function Home() {
  const { profile } = useSession();
  return profile?.role === 'commercant' ? <MerchantHome /> : <ClientFeed />;
}
