export const metadata = {
  title: 'Online payment',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};
export default function PaymentResult() {
  return (
    <div className="section empty-state">
      <h1>CHECK YOUR ORDER.</h1>
      <p>
        Return to your original order tab to refresh the payment status. The order updates after we
        verify the gateway’s records.
      </p>
    </div>
  );
}
