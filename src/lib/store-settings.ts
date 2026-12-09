import 'server-only';
import { configured, serviceClient } from './supabase/server';
import { paymentProvider } from './payments';

export async function checkoutMethods() {
  const empty = { cod: false, online: false };
  if (!configured()) return empty;
  try {
    const { data, error } = await serviceClient()
      .from('site_settings')
      .select('setting_value')
      .eq('setting_key', 'commerce')
      .single()
      .overrideTypes<{ setting_value: { cod?: boolean; prepaid?: boolean } }, { merge: false }>();
    if (error) return empty;
    return {
      cod: process.env.COD_ENABLED === 'true' && data.setting_value.cod === true,
      online:
        process.env.PREPAID_ENABLED === 'true' &&
        Boolean(paymentProvider()) &&
        data.setting_value.prepaid === true,
    };
  } catch {
    return empty;
  }
}
