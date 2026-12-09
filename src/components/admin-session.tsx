'use client';
import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { browserClient } from '@/lib/supabase/client';
import { LogOut, Menu, SunMoon } from 'lucide-react';

export function AdminLogin({ denied }: { denied: boolean }) {
  const [reset, setReset] = useState(false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const { register, handleSubmit } = useForm<{ email: string; password: string }>({
    shouldUnregister: true,
  });
  return (
    <form
      className="studio-form"
      onSubmit={handleSubmit(async ({ email, password }) => {
        setBusy(true);
        setStatus('');
        try {
          const db = browserClient();
          if (reset) {
            const { error } = await db.auth.resetPasswordForEmail(email, {
              redirectTo: window.location.origin + '/auth/callback?next=/account/reset-password',
            });
            if (error) throw error;
            setStatus('If this account exists, check its inbox for the reset link.');
          } else {
            const { error } = await db.auth.signInWithPassword({ email, password });
            if (error) throw error;
            window.location.assign('/admin/dashboard');
          }
        } catch {
          setStatus(
            reset
              ? 'Password reset is unavailable. Try again shortly.'
              : 'Sign-in failed. Check your credentials and try again.',
          );
        } finally {
          setBusy(false);
        }
      })}
    >
      {denied && !status && (
        <p className="studio-error studio-span" role="alert">
          An active administrator account is required.
        </p>
      )}
      <label className="studio-span">
        Email
        <input
          type="email"
          autoComplete="email"
          {...register('email', { required: true })}
          required
        />
      </label>
      {!reset && (
        <label className="studio-span">
          Password
          <input
            type="password"
            {...register('password', { required: !reset })}
            autoComplete="current-password"
            required
          />
        </label>
      )}
      <div className="studio-controls studio-span">
        <button disabled={busy}>
          {busy ? 'Please wait…' : reset ? 'Send reset link' : 'Sign in'}
        </button>
        <button
          type="button"
          onClick={() => {
            setReset(!reset);
            setStatus('');
          }}
        >
          {reset ? 'Back to sign in' : 'Reset password'}
        </button>
      </div>
      {status && (
        <p role="status" className="studio-span">
          {status}
        </p>
      )}
    </form>
  );
}
export type StudioNav = { group: string; label: string; href: string }[];
export function AdminShell({
  nav,
  current,
  role,
  children,
}: {
  nav: StudioNav;
  current: string;
  role: string;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(true);
  const [theme, setTheme] = useState<'auto' | 'light' | 'dark'>('auto');
  const [error, setError] = useState('');
  return (
    <div className="studio" data-theme={theme} data-nav={expanded ? 'open' : 'closed'}>
      <header className="studio-header">
        <button
          aria-label="Toggle admin navigation"
          aria-expanded={expanded}
          aria-controls="studio-navigation"
          onClick={() => setExpanded(!expanded)}
        >
          <Menu size={19} />
        </button>
        <Link href="/admin">Smoke & Stereo Admin</Link>
        <span className="studio-role">{role.replaceAll('_', ' ')}</span>
        <button
          aria-label="Toggle light and dark mode"
          onClick={() =>
            setTheme(
              theme === 'dark' ||
                (theme === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches)
                ? 'light'
                : 'dark',
            )
          }
        >
          <SunMoon size={19} />
        </button>
        <button
          aria-label="Log out"
          onClick={async () => {
            try {
              const { error } = await browserClient().auth.signOut();
              if (error) throw error;
              window.location.assign('/admin/login');
            } catch {
              setError('Could not sign out. Try again.');
            }
          }}
        >
          <LogOut size={18} />
        </button>
      </header>
      {error && (
        <p className="studio-error" role="alert">
          {error}
        </p>
      )}
      <div className="studio-layout">
        <nav id="studio-navigation" aria-label="Admin navigation">
          {Array.from(new Set(nav.map(({ group }) => group))).map((group) => (
            <section key={group}>
              <h2>{group}</h2>
              {nav
                .filter((entry) => entry.group === group)
                .map(({ href, label }) => (
                  <Link href={href} key={href} aria-current={current === href ? 'page' : undefined}>
                    {label}
                  </Link>
                ))}
            </section>
          ))}
          <Link href="/">View storefront</Link>
        </nav>
        <div className="studio-main">{children}</div>
      </div>
    </div>
  );
}
