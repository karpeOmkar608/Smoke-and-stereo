'use client';
import { createContext, useContext, useEffect, useState, useRef, type ReactNode } from 'react';
import type { CartLine } from '@/types/commerce';
import { browserClient } from '@/lib/supabase/client';

type Store = {
  lines: CartLine[];
  wishlist: string[];
  add: (line: CartLine) => void;
  quantity: (sku: string, n: number) => void;
  clear: () => void;
  toggleWish: (sku: string) => void;
  notify: (text: string) => void;
};
const Context = createContext<Store | null>(null);
const cap = (line: CartLine) => Math.max(1, Math.min(10, line.maxQuantity ?? 10));
function cartLines(input: unknown): CartLine[] {
  if (!Array.isArray(input)) return [];
  return input.filter(
    (line): line is CartLine =>
      line &&
      typeof line.sku === 'string' &&
      typeof line.name === 'string' &&
      typeof line.variant === 'string' &&
      Number.isSafeInteger(line.price) &&
      Number.isInteger(line.quantity) &&
      line.price >= 0 &&
      line.quantity > 0 &&
      line.quantity <= 10 &&
      (line.maxQuantity === undefined ||
        (Number.isInteger(line.maxQuantity) && line.maxQuantity > 0 && line.maxQuantity <= 10)),
  );
}
function mergeCart(saved: CartLine[], guest: CartLine[]) {
  const lines = new Map(saved.map((line) => [line.sku, line]));
  for (const line of guest)
    lines.set(line.sku, {
      ...line,
      quantity: Math.min(cap(line), Math.max(line.quantity, lines.get(line.sku)?.quantity ?? 0)),
    });
  return [...lines.values()].slice(0, 30);
}
function readLocal(key: string) {
  try {
    return JSON.parse(localStorage.getItem(key) || '[]') as unknown;
  } catch {
    return [];
  }
}
export function StoreProvider({ children, demo = false }: { children: ReactNode; demo?: boolean }) {
  const bagKey = demo ? 'ss-demo-bag' : 'ss-bag';
  const wishlistKey = demo ? 'ss-demo-wishlist' : 'ss-wishlist';
  const oldOwnerKey = demo ? 'ss-demo-bag-owner' : 'ss-bag-owner';
  const [lines, setLines] = useState<CartLine[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [toast, setToast] = useState('');
  const [syncedUser, setSyncedUser] = useState<string | null>(null);
  const activeUser = useRef<string | null>(null);
  const [authReady, setAuthReady] = useState(demo || !process.env.NEXT_PUBLIC_SUPABASE_URL);
  const connected = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );

  useEffect(() => {
    try {
      if (localStorage.getItem(oldOwnerKey)) {
        localStorage.removeItem(bagKey);
        localStorage.removeItem(wishlistKey);
        localStorage.removeItem(oldOwnerKey);
      }
      setLines(cartLines(readLocal(bagKey)));
      const local = readLocal(wishlistKey);
      if (Array.isArray(local))
        setWishlist(local.filter((entry): entry is string => typeof entry === 'string'));
    } catch {}
    setHydrated(true);
  }, [bagKey, wishlistKey, oldOwnerKey]);

  useEffect(() => {
    if (!hydrated || (!authReady && connected) || activeUser.current) return;
    try {
      localStorage.setItem(bagKey, JSON.stringify(lines));
      localStorage.setItem(wishlistKey, JSON.stringify(wishlist));
    } catch {}
  }, [lines, wishlist, hydrated, authReady, connected, bagKey, wishlistKey]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (demo || !hydrated || !connected) return;
    const db = browserClient();
    let active = true;
    const channel = db.auth.onAuthStateChange((event, session) => {
      const next = session?.user.id ?? null;
      const previous = activeUser.current;
      if (!next) {
        activeUser.current = null;
        if (previous || event === 'SIGNED_OUT') {
          setLines(cartLines(readLocal(bagKey)));
          const local = readLocal(wishlistKey);
          setWishlist(
            Array.isArray(local)
              ? local.filter((entry): entry is string => typeof entry === 'string')
              : [],
          );
          setSyncedUser(null);
        }
        setAuthReady(true);
        return;
      }
      if (previous === next) return;
      activeUser.current = next;
      setAuthReady(false);
      setSyncedUser(null);
      if (previous) {
        setLines([]);
        setWishlist([]);
      }
      setTimeout(async () => {
        try {
          const [cart, wishes] = await Promise.all([
            db.from('saved_carts').select('items').eq('user_id', next).maybeSingle(),
            db.from('wishlist').select('external_sku').eq('user_id', next),
          ]);
          if (!active || activeUser.current !== next) return;
          if (cart.error || wishes.error) throw new Error('Account items are unavailable');
          const local = readLocal(wishlistKey);
          const guestWishes =
            previous || !Array.isArray(local)
              ? []
              : local.filter((entry): entry is string => typeof entry === 'string');
          const savedWishes = (wishes.data || []).map((item) => item.external_sku);
          const missing = [...new Set(guestWishes)].filter((sku) => !savedWishes.includes(sku));
          if (missing.length) {
            const { error } = await db.from('wishlist').upsert(
              missing.map((sku) => ({ user_id: next, external_sku: sku })),
              { onConflict: 'user_id,external_sku', ignoreDuplicates: true },
            );
            if (error) throw error;
          }
          const saved = cartLines(cart.data?.items);
          const merged = mergeCart(saved, previous ? [] : cartLines(readLocal(bagKey)));
          if (JSON.stringify(saved) !== JSON.stringify(merged)) {
            const { error } = await db.from('saved_carts').upsert({ user_id: next, items: merged });
            if (error) throw error;
          }
          if (!active || activeUser.current !== next) return;
          localStorage.removeItem(bagKey);
          localStorage.removeItem(wishlistKey);
          setLines(merged);
          setWishlist([...new Set([...savedWishes, ...missing])]);
          setSyncedUser(next);
          setAuthReady(true);
        } catch {
          if (!active || activeUser.current !== next) return;
          setToast('Saved items could not be synchronized. Refresh to try again.');
        }
      }, 0);
    });
    return () => {
      active = false;
      channel.data.subscription.unsubscribe();
    };
  }, [demo, hydrated, connected, bagKey, wishlistKey]);

  useEffect(() => {
    if (demo || !hydrated || !syncedUser) return;
    const timer = setTimeout(async () => {
      if (activeUser.current !== syncedUser) return;
      try {
        const { error } = await browserClient()
          .from('saved_carts')
          .upsert({ user_id: syncedUser, items: lines, updated_at: new Date().toISOString() });
        if (error) throw error;
      } catch {
        setToast('Bag sync is unavailable. Try again before leaving this page.');
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [lines, hydrated, syncedUser, demo]);

  async function toggleWish(sku: string) {
    const user = activeUser.current;
    if (user && syncedUser !== user) {
      setToast('Wait for your saved items to load.');
      return;
    }
    const remove = wishlist.includes(sku);
    setWishlist((items) =>
      remove ? items.filter((entry) => entry !== sku) : [...new Set([...items, sku])],
    );
    if (!user) return;
    try {
      const db = browserClient();
      const result = remove
        ? await db.from('wishlist').delete().eq('user_id', user).eq('external_sku', sku)
        : await db
            .from('wishlist')
            .upsert(
              { user_id: user, external_sku: sku },
              { onConflict: 'user_id,external_sku', ignoreDuplicates: true },
            );
      if (result.error) throw result.error;
    } catch {
      if (activeUser.current !== user) return;
      setWishlist((items) =>
        remove ? [...new Set([...items, sku])] : items.filter((entry) => entry !== sku),
      );
      setToast('Wishlist sync failed. Try again.');
    }
  }
  const add = (line: CartLine) => {
    if (activeUser.current && activeUser.current !== syncedUser) {
      setToast('Wait for your saved bag to load.');
      return;
    }
    setLines((items) => {
      const original = items.find((item) => item.sku === line.sku);
      if (!original) return [...items, line].slice(0, 30);
      return items.map((item) =>
        item.sku === line.sku
          ? { ...line, quantity: Math.min(cap(line), item.quantity + line.quantity) }
          : item,
      );
    });
    setToast('Added to your bag.');
  };
  return (
    <Context.Provider
      value={{
        lines,
        wishlist,
        add,
        notify: setToast,
        toggleWish,
        quantity: (sku, n) =>
          setLines((items) =>
            n <= 0
              ? items.filter((item) => item.sku !== sku)
              : items.map((item) =>
                  item.sku === sku ? { ...item, quantity: Math.min(cap(item), n) } : item,
                ),
          ),
        clear: () => {
          setLines([]);
          if (!activeUser.current) {
            try {
              localStorage.removeItem(bagKey);
            } catch {}
          }
        },
      }}
    >
      {children}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </Context.Provider>
  );
}
export function useStore() {
  const store = useContext(Context);
  if (!store) throw new Error('Store provider missing');
  return store;
}
