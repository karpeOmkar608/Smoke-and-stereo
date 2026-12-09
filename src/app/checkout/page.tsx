import { Checkout, type CheckoutAddress } from '@/components/checkout';
import { isDemoMode } from '@/lib/demo-mode';
import { checkoutMethods } from '@/lib/store-settings';
import { sessionClient } from '@/lib/supabase/server';
export const dynamic = 'force-dynamic';
export default async function CheckoutPage() {
  const demo = isDemoMode();
  const methods = demo ? { cod: true, online: false } : await checkoutMethods();
  const enabled = methods.cod || methods.online;
  let addresses: CheckoutAddress[] = [];
  let email: string | undefined;
  if (enabled && !demo) {
    const db = await sessionClient();
    const {
      data: { user },
    } = await db.auth.getUser();
    if (user) {
      email = user.email;
      const { data } = await db
        .from('saved_addresses')
        .select('id,label,address,city,state,pincode,phone')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(30);
      addresses = data ?? [];
    }
  }
  return (
    <>
      <div className="page-heading">
        <span className="eyebrow muted">ALMOST IN YOUR ROTATION</span>
        <h1>CHECKOUT.</h1>
      </div>
      <div className="page-content">
        <Checkout
          enabled={enabled}
          shipping={demo ? 0 : null}
          demo={demo}
          methods={methods}
          addresses={addresses}
          email={email}
        />
      </div>
    </>
  );
}
