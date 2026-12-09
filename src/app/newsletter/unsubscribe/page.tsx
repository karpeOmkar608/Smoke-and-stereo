import { notFound } from 'next/navigation';
import { NewsletterUnsubscribe } from '@/components/newsletter-unsubscribe';
import { orderToken } from '@/lib/order-access';
export const metadata = {
  title: 'Unsubscribe',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};
export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const token = orderToken.safeParse((await searchParams).token);
  if (!token.success) notFound();
  return (
    <div className="section empty-state">
      <h1>NEWSLETTER PREFERENCES.</h1>
      <NewsletterUnsubscribe token={token.data} />
    </div>
  );
}
