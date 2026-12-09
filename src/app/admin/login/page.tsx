import { AdminLogin } from '@/components/admin-session';
export const metadata = { title: 'Admin sign in', robots: { index: false, follow: false } };
export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const { denied } = await searchParams;
  return (
    <div className="studio">
      <div className="studio-login studio-panel">
        <h1>Admin sign in</h1>
        <AdminLogin denied={denied === '1'} />
      </div>
    </div>
  );
}
