'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  DEFAULT_CATEGORIES,
  MenuCategory,
  Product,
  VALID_TABLES,
  WA_NUMBER,
} from '@/app/data';
import {
  DEFAULT_STORE_SETTINGS,
  fetchMenuData,
  fetchStoreSettings,
  StoreSettings,
} from '@/lib/menu';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import KGamingLogo from '@/components/KGamingLogo';
import {
  AlertTriangle,
  ArrowRight,
  Minus,
  Plus,
  ShoppingBag,
  UtensilsCrossed,
} from 'lucide-react';

type TableState =
  | { status: 'checking' }
  | { status: 'invalid'; reason: 'missing' | 'unknown' }
  | { status: 'valid'; tableId: string };

const VALID_TABLE_SET = new Set<string>(VALID_TABLES);

export default function CustomerMenu() {
  const [tableState, setTableState] = useState<TableState>({ status: 'checking' });
  const [categories, setCategories] = useState<MenuCategory[]>(DEFAULT_CATEGORIES);
  const [activeCat, setActiveCat] = useState<string>(DEFAULT_CATEGORIES[0].id);
  const [products, setProducts] = useState<Product[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [loadingMenu, setLoadingMenu] = useState(true);
  const [menuError, setMenuError] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [justOrdered, setJustOrdered] = useState(false);
  const [note, setNote] = useState('');
  const [flashMsg, setFlashMsg] = useState('');

  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const rawTable = params.get('table')?.trim().toUpperCase();

    if (!rawTable) {
      setTableState({ status: 'invalid', reason: 'missing' });
      return;
    }

    if (VALID_TABLE_SET.has(rawTable)) {
      setTableState({ status: 'valid', tableId: rawTable });
    } else {
      setTableState({ status: 'invalid', reason: 'unknown' });
    }
  }, []);

  const loadMenu = useCallback(async () => {
    setLoadingMenu(true);
    setMenuError('');
    try {
      const data = await fetchMenuData();
      setCategories(data.categories);
      setProducts(data.products);
      setStoreSettings(data.settings);
      setActiveCat((prev) =>
        data.categories.some((c) => c.id === prev)
          ? prev
          : data.categories[0]?.id || DEFAULT_CATEGORIES[0].id
      );
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : 'Gagal memuat menu.');
    } finally {
      setLoadingMenu(false);
    }
  }, []);

  useEffect(() => {
    if (tableState.status !== 'valid') return;
    loadMenu();
  }, [tableState.status, loadMenu]);

  useEffect(() => {
    if (tableState.status !== 'valid' || !isSupabaseConfigured || !supabase) return;

    const channel = supabase
      .channel('public-menu-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_products' },
        () => {
          loadMenu();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_settings' },
        async () => {
          const nextSettings = await fetchStoreSettings();
          setStoreSettings(nextSettings);
        }
      )
      .subscribe();

    return () => {
      supabase?.removeChannel(channel);
    };
  }, [tableState.status, loadMenu]);

  useEffect(() => {
    setCart((prev) => {
      const availableIds = new Set(products.filter((p) => p.isAvailable).map((p) => p.id));
      let changed = false;
      const next: Record<string, number> = {};
      for (const [id, qty] of Object.entries(prev)) {
        if (availableIds.has(id) && qty > 0) {
          next[id] = qty;
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [products]);

  const totalItems = Object.values(cart).reduce((a, b) => a + b, 0);
  const totalPrice = products.reduce(
    (sum, p) => sum + (cart[p.id] || 0) * p.price,
    0
  );

  useEffect(() => {
    if (totalItems === 0 && isSheetOpen) {
      setIsSheetOpen(false);
    }
  }, [totalItems, isSheetOpen]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    };
  }, []);

  if (tableState.status === 'checking') {
    return (
      <div className="max-w-[480px] mx-auto min-h-screen bg-[var(--bg)] text-[var(--ink)] flex items-center justify-center p-6">
        <div className="text-sm text-[var(--muted)] font-mono">Memverifikasi meja...</div>
      </div>
    );
  }

  if (tableState.status === 'invalid') {
    return (
      <div className="max-w-[480px] mx-auto min-h-screen bg-[var(--bg)] text-[var(--ink)] flex flex-col items-center justify-center p-6 text-center">
        <div className="mb-8">
          <KGamingLogo size="lg" showSub />
        </div>
        <div className="w-full max-w-xs bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-6">
          <div className="w-11 h-11 mx-auto rounded-xl bg-[var(--danger)]/10 text-[var(--danger)] grid place-items-center mb-4">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <h1 className="font-extrabold text-xl tracking-tight mb-2">Scan QR Meja</h1>
          <p className="text-[var(--muted)] text-sm leading-relaxed">
            {tableState.reason === 'missing'
              ? 'Silakan scan QR Code resmi yang terpasang di meja rental K Gaming untuk mulai memesan.'
              : 'Kode meja tidak dikenali. Pastikan kamu memindai QR Code resmi di meja K Gaming.'}
          </p>
        </div>
      </div>
    );
  }

  const activeTableDisplay = tableState.tableId;
  const formatTableName = (code: string) => code.replace(/-/g, ' ');

  const updateCart = (id: string, delta: number) => {
    if (!storeSettings.isKitchenOpen) return;
    const prod = products.find((p) => p.id === id);
    if (delta > 0 && (!prod || !prod.isAvailable)) return;
    setJustOrdered(false);

    setCart((prev) => {
      const current = prev[id] || 0;
      const next = Math.max(0, current + delta);
      const updated = { ...prev };
      if (next === 0) {
        delete updated[id];
      } else {
        updated[id] = next;
      }
      return updated;
    });

    if (delta > 0 && prod) {
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
      setFlashMsg(`+ ${prod.name}`);
      flashTimerRef.current = setTimeout(() => {
        setFlashMsg('');
        flashTimerRef.current = null;
      }, 1800);
    }
  };

  const filteredProducts = products
    .filter((p) => p.categoryId === activeCat)
    .sort((a, b) => {
      if (a.isAvailable !== b.isAvailable) return a.isAvailable ? -1 : 1;
      return b.soldCount - a.soldCount;
    });

  const formatRp = (n: number) => 'Rp ' + Math.round(n).toLocaleString('id-ID');

  const handleCheckout = () => {
    if (!storeSettings.isKitchenOpen || totalItems <= 0 || totalPrice <= 0) return;

    const lines = products
      .filter((p) => cart[p.id] > 0)
      .map((p) => `- ${cart[p.id]}x ${p.name}`)
      .join('\n');

    if (!lines) return;

    const tableName = formatTableName(activeTableDisplay);
    const cleanNote = note.trim();
    const msgParts = [
      `*PESANAN BARU - K GAMING*`,
      `*Meja:* ${tableName}`,
      '',
      `*Pesanan:*`,
      lines,
    ];
    if (cleanNote) {
      msgParts.push('', `*Catatan:* ${cleanNote}`);
    }
    msgParts.push('', `*Total:* ${formatRp(totalPrice)}`);

    const msg = msgParts.join('\n');
    const waTarget = storeSettings.waNumber || WA_NUMBER;

    window.open(
      `https://wa.me/${waTarget}?text=${encodeURIComponent(msg)}`,
      '_blank',
      'noopener,noreferrer'
    );
    setJustOrdered(true);
  };

  const handleClearCart = () => {
    setCart({});
    setNote('');
    setJustOrdered(false);
    setIsSheetOpen(false);
  };

  return (
    <div className="max-w-[480px] mx-auto pb-32 min-h-screen bg-[var(--bg)] text-[var(--ink)]">
      {/* Header */}
      <header className="px-5 pt-5 pb-4 bg-[var(--surface)] border-b border-[var(--line)]">
        <div className="flex justify-between items-center">
          <KGamingLogo size="md" showSub />
          <div
            className="font-mono text-xs font-bold tracking-wide text-[var(--navy)] bg-[var(--thumb)] px-3 py-1.5 rounded-lg border border-[var(--line)]"
            id="tbl"
          >
            {formatTableName(activeTableDisplay)}
          </div>
        </div>

        <div className="mt-6">
          <h1 className="font-extrabold text-[26px] leading-tight tracking-tight text-[var(--ink)]">
            Mau pesan apa hari ini?
          </h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            Pesan langsung dari meja <span className="font-semibold text-[var(--ink)]">{formatTableName(activeTableDisplay)}</span>, kami antar ke tempatmu.
          </p>
        </div>

        {!loadingMenu && !storeSettings.isKitchenOpen && (
          <div className="mt-4 p-3.5 rounded-xl bg-[var(--danger)]/10 border border-[var(--danger)]/25">
            <div className="font-bold text-sm text-[var(--danger)]">
              Dapur Sedang Tutup
            </div>
            <p className="text-xs text-[var(--muted)] mt-0.5 leading-relaxed">
              Pemesanan F&amp;B sementara belum tersedia. Kamu tetap bisa melihat daftar menu di bawah.
            </p>
          </div>
        )}
      </header>

      {/* Category Tabs */}
      <nav className="sticky top-0 z-10 flex gap-2 px-5 py-3 bg-[var(--surface)]/95 backdrop-blur-md border-b border-[var(--line)] overflow-x-auto">
        {categories.map((c) => {
          const active = activeCat === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setActiveCat(c.id)}
              className={`px-4 py-1.5 rounded-full font-bold text-sm whitespace-nowrap transition-all ${
                active
                  ? 'bg-[var(--accent)] text-[var(--on-accent)] shadow-sm'
                  : 'text-[var(--muted)] hover:text-[var(--ink)] bg-[var(--bg)]'
              }`}
            >
              {c.name}
            </button>
          );
        })}
      </nav>

      {/* Product List */}
      <main className="px-5 py-2">
        {loadingMenu ? (
          <div className="py-12 text-center text-sm text-[var(--muted)]">Memuat menu...</div>
        ) : menuError ? (
          <div className="py-12 text-center space-y-3">
            <p className="text-sm text-[var(--danger)]">{menuError}</p>
            <button
              type="button"
              onClick={loadMenu}
              className="px-4 py-2 rounded-lg bg-[var(--ink)] text-[var(--bg)] text-sm font-semibold"
            >
              Coba lagi
            </button>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="py-12 text-center text-sm text-[var(--muted)]">
            Belum ada menu di kategori ini.
          </div>
        ) : (
          filteredProducts.map((p, idx) => {
            const qty = cart[p.id] || 0;
            const isPopular = p.isAvailable && idx === 0 && p.soldCount >= 50;

            return (
              <article
                key={p.id}
                className={`grid grid-cols-[72px_1fr_auto] gap-3.5 items-center py-3.5 border-b border-[var(--line)] ${
                  !p.isAvailable ? 'opacity-45' : ''
                }`}
              >
                <div className="w-[72px] h-[72px] rounded-xl bg-[var(--thumb)] border border-[var(--line)] grid place-items-center overflow-hidden shrink-0">
                  {p.imageUrl ? (
                    <img
                      src={p.imageUrl}
                      alt={p.name}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <UtensilsCrossed className="w-5 h-5 text-[var(--muted)]/60" />
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-[15px] leading-snug truncate">
                      {p.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="font-mono text-sm font-semibold text-[var(--ink)] tabular-nums">
                      {formatRp(p.price)}
                    </span>
                    {isPopular && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#F4B400]/20 text-[#9A6F00]">
                        Favorit
                      </span>
                    )}
                  </div>
                </div>

                {p.isAvailable && storeSettings.isKitchenOpen ? (
                  <div
                    className={`flex items-center rounded-lg border transition-colors ${
                      qty > 0
                        ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--on-accent)]'
                        : 'bg-[var(--surface)] border-[var(--line)] text-[var(--ink)]'
                    }`}
                  >
                    {qty > 0 ? (
                      <>
                        <button
                          type="button"
                          aria-label={`Kurangi ${p.name}`}
                          onClick={() => updateCart(p.id, -1)}
                          className="w-8 h-8 grid place-items-center active:scale-90 transition-transform"
                        >
                          <Minus className="w-3.5 h-3.5 stroke-[2.5]" />
                        </button>
                        <span className="min-w-[22px] text-center font-mono font-bold text-xs tabular-nums">
                          {qty}
                        </span>
                        <button
                          type="button"
                          aria-label={`Tambah ${p.name}`}
                          onClick={() => updateCart(p.id, 1)}
                          className="w-8 h-8 grid place-items-center active:scale-90 transition-transform"
                        >
                          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Tambah ${p.name}`}
                        onClick={() => updateCart(p.id, 1)}
                        className="w-9 h-9 grid place-items-center hover:border-[var(--accent)] active:scale-90 transition-transform"
                      >
                        <Plus className="w-4 h-4 stroke-[2.5]" />
                      </button>
                    )}
                  </div>
                ) : (
                  <span className="text-xs font-mono uppercase tracking-wide text-[var(--sold)] px-2 py-1 rounded bg-[var(--thumb)]">
                    {!storeSettings.isKitchenOpen ? 'Tutup' : 'Habis'}
                  </span>
                )}
              </article>
            );
          })
        )}
      </main>

      {/* Floating Cart Bar */}
      {totalItems > 0 && (
        <div className="fixed left-0 right-0 bottom-0 z-20 px-4 pb-5 pointer-events-none">
          <button
            type="button"
            onClick={() => setIsSheetOpen(true)}
            className="pointer-events-auto flex items-center justify-between w-full max-w-[440px] h-14 mx-auto px-4 bg-[var(--pink)] hover:bg-[var(--pink-hover)] text-white rounded-2xl shadow-lg shadow-[#E6007E]/25 transition-transform active:scale-[0.98]"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-flex items-center gap-1.5 font-mono font-bold bg-black/20 text-white text-xs px-2.5 py-1 rounded-md shrink-0 tabular-nums">
                <ShoppingBag className="w-3.5 h-3.5" />
                {totalItems}
              </span>
              <span className="text-sm font-semibold truncate">
                {flashMsg || 'Lihat Pesanan'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 ml-2">
              <span className="font-mono font-bold text-sm tabular-nums">
                {formatRp(totalPrice)}
              </span>
              <ArrowRight className="w-4 h-4" />
            </div>
          </button>
        </div>
      )}

      {/* Cart Sheet Modal */}
      {isSheetOpen && totalItems > 0 && (
        <div className="fixed inset-0 z-30 flex items-end justify-center">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setIsSheetOpen(false)}
          />
          <div className="relative w-full max-w-[480px] bg-[var(--surface)] border-t border-[var(--line)] rounded-t-2xl p-5 pb-7 z-40 max-h-[85vh] flex flex-col">
            <div className="w-10 h-1 bg-[var(--line)] rounded-full mx-auto mb-4" />
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-extrabold text-xl tracking-tight">Ringkasan Pesanan</h2>
              <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded-md bg-[var(--bg)] border border-[var(--line)]">
                {formatTableName(activeTableDisplay)}
              </span>
            </div>

            <div className="overflow-y-auto flex-1 divide-y divide-[var(--line)]">
              {products
                .filter((p) => cart[p.id] > 0)
                .map((p) => (
                  <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm truncate">{p.name}</div>
                      <div className="font-mono text-xs text-[var(--muted)] mt-0.5 tabular-nums">
                        {formatRp(p.price * cart[p.id])}
                      </div>
                    </div>
                    <div className="flex items-center bg-[var(--bg)] border border-[var(--line)] rounded-lg shrink-0">
                      <button
                        type="button"
                        aria-label={`Kurangi ${p.name}`}
                        onClick={() => updateCart(p.id, -1)}
                        className="w-8 h-8 grid place-items-center"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-6 text-center font-mono font-bold text-xs tabular-nums">
                        {cart[p.id]}
                      </span>
                      <button
                        type="button"
                        aria-label={`Tambah ${p.name}`}
                        onClick={() => updateCart(p.id, 1)}
                        className="w-8 h-8 grid place-items-center"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
            </div>

            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Catatan tambahan (misal: es dikit, mi setengah matang)..."
              className="w-full mt-4 p-3 bg-[var(--bg)] border border-[var(--line)] rounded-xl text-sm resize-none focus:outline-none focus:border-[var(--accent)]"
              rows={2}
            />

            <div className="flex justify-between items-baseline my-4">
              <span className="text-sm font-medium text-[var(--muted)]">Total Bayar</span>
              <span className="font-mono font-bold text-xl tabular-nums">
                {formatRp(totalPrice)}
              </span>
            </div>

            {justOrdered ? (
              <div className="p-3.5 rounded-xl bg-[var(--bg)] border border-[var(--line)] space-y-3">
                <div className="text-sm font-semibold">
                  Pesanan dibuka di WhatsApp. Kosongkan keranjang?
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleClearCart}
                    className="flex-1 py-3 bg-[var(--accent)] text-[var(--on-accent)] rounded-xl font-bold text-sm active:scale-[0.98] transition-transform"
                  >
                    Ya, Kosongkan
                  </button>
                  <button
                    type="button"
                    onClick={handleCheckout}
                    className="flex-1 py-3 bg-[var(--surface)] border border-[var(--line)] rounded-xl font-semibold text-sm active:scale-[0.98] transition-transform"
                  >
                    Kirim Ulang WA
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={totalItems === 0 || !storeSettings.isKitchenOpen}
                onClick={handleCheckout}
                className="w-full py-3.5 bg-[var(--pink)] hover:bg-[var(--pink-hover)] text-white rounded-xl font-bold text-sm active:scale-[0.98] transition-all disabled:opacity-40 shadow-md shadow-[#E6007E]/20"
              >
                {storeSettings.isKitchenOpen ? 'Pesan lewat WhatsApp' : 'Dapur Sedang Tutup'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
