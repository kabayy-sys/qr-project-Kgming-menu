'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import type { Session } from '@supabase/supabase-js';
import { DEFAULT_CATEGORIES, MenuCategory, Product } from '@/app/data';
import {
  createMenuProduct,
  DEFAULT_STORE_SETTINGS,
  deleteMenuProduct,
  fetchMenuData,
  StoreSettings,
  toggleMenuProductAvailability,
  updateMenuProduct,
  updateStoreSettings,
  uploadMenuImage,
} from '@/lib/menu';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import TableQrModal from '@/components/TableQrModal';
import KGamingLogo from '@/components/KGamingLogo';
import {
  Plus,
  Pencil,
  Camera,
  LogOut,
  Lock,
  Delete,
  ShieldAlert,
  QrCode,
  Settings,
  UtensilsCrossed,
} from 'lucide-react';

const MAX_PIN_ATTEMPTS = 3;
const LOCKOUT_DURATION_MS = 5 * 60 * 1000; // 5 menit
const STORAGE_LOCK_KEY = 'kgaming_admin_lock_until';
const STORAGE_ATTEMPTS_KEY = 'kgaming_admin_pin_attempts';

function formatCountdown(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function AdminMenu() {
  // Auth & PIN state
  const [session, setSession] = useState<Session | null>(null);
  const [authChecking, setAuthChecking] = useState(isSupabaseConfigured);
  const [pin, setPin] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockRemainingSec, setLockRemainingSec] = useState(0);

  // Data state
  const [categories, setCategories] = useState<MenuCategory[]>(DEFAULT_CATEGORIES);
  const [products, setProducts] = useState<Product[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [isDemoMode, setIsDemoMode] = useState(!isSupabaseConfigured);
  const [loadingMenu, setLoadingMenu] = useState(true);
  const [filter, setFilter] = useState<string>('all');
  const [toast, setToast] = useState<string>('');

  // Modal QR & Settings state
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [waInput, setWaInput] = useState(DEFAULT_STORE_SETTINGS.waNumber);
  const [savingSettings, setSavingSettings] = useState(false);

  // Sheet state
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form state
  const [fName, setFName] = useState('');
  const [fPrice, setFPrice] = useState('');
  const [fCat, setFCat] = useState<string>(DEFAULT_CATEGORIES[0].id);
  const [fOk, setFOk] = useState(true);
  const [fImgPreview, setFImgPreview] = useState('');
  const [fImgFile, setFImgFile] = useState<File | null>(null);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const formatRp = (n: number) => 'Rp ' + Math.round(n).toLocaleString('id-ID');

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(msg);
    toastTimerRef.current = setTimeout(() => {
      setToast('');
      toastTimerRef.current = null;
    }, 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Cek sesi Supabase Auth
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthChecking(false);
      return;
    }

    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setAuthChecking(false);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const loadMenu = useCallback(async () => {
    setLoadingMenu(true);
    try {
      const data = await fetchMenuData();
      setCategories(data.categories);
      setProducts(data.products);
      setStoreSettings(data.settings);
      setWaInput(data.settings.waNumber);
      setIsDemoMode(data.isDemo);
      setFCat((prev) =>
        data.categories.some((c) => c.id === prev)
          ? prev
          : data.categories[0]?.id || DEFAULT_CATEGORIES[0].id
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat data menu');
    } finally {
      setLoadingMenu(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (authChecking) return;
    if (isSupabaseConfigured && !session) return;
    loadMenu();
  }, [authChecking, session, loadMenu]);

  // Pulihkan status lockout dari localStorage agar tidak bisa di-bypass lewat refresh
  useEffect(() => {
    try {
      const savedLock = Number(localStorage.getItem(STORAGE_LOCK_KEY) || '0');
      const savedAttempts = Number(localStorage.getItem(STORAGE_ATTEMPTS_KEY) || '0');
      const now = Date.now();
      if (savedLock > now) {
        setLockRemainingSec(Math.ceil((savedLock - now) / 1000));
        setFailedAttempts(MAX_PIN_ATTEMPTS);
      } else {
        localStorage.removeItem(STORAGE_LOCK_KEY);
        if (savedAttempts > 0 && savedAttempts < MAX_PIN_ATTEMPTS) {
          setFailedAttempts(savedAttempts);
        } else {
          localStorage.removeItem(STORAGE_ATTEMPTS_KEY);
        }
      }
    } catch {
      // Abaikan jika localStorage tidak tersedia
    }
  }, []);

  // Countdown timer saat terkunci
  useEffect(() => {
    if (lockRemainingSec <= 0) return;
    const interval = setInterval(() => {
      setLockRemainingSec((prev) => {
        if (prev <= 1) {
          try {
            localStorage.removeItem(STORAGE_LOCK_KEY);
            localStorage.removeItem(STORAGE_ATTEMPTS_KEY);
          } catch {}
          setFailedAttempts(0);
          setLoginError('');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [lockRemainingSec]);

  const submitPin = useCallback(
    async (enteredPin: string) => {
      if (!supabase || loggingIn || lockRemainingSec > 0) return;

      setLoginError('');
      setLoggingIn(true);
      try {
        const res = await fetch('/api/admin/pin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: enteredPin }),
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          setPin('');
          if (res.status === 429 || data.locked) {
            const lockUntil =
              typeof data.lockedUntil === 'number' && data.lockedUntil > Date.now()
                ? data.lockedUntil
                : Date.now() + LOCKOUT_DURATION_MS;
            const remaining = Math.max(1, Math.ceil((lockUntil - Date.now()) / 1000));
            setLockRemainingSec(remaining);
            setFailedAttempts(MAX_PIN_ATTEMPTS);
            try {
              localStorage.setItem(STORAGE_LOCK_KEY, String(lockUntil));
              localStorage.setItem(STORAGE_ATTEMPTS_KEY, String(MAX_PIN_ATTEMPTS));
            } catch {}
            setLoginError(
              data.error || 'PIN salah 3 kali. Akses admin dikunci selama 5 menit.'
            );
          } else {
            const nextAttempts = Math.min(
              MAX_PIN_ATTEMPTS,
              typeof data.attemptsLeft === 'number'
                ? MAX_PIN_ATTEMPTS - data.attemptsLeft
                : failedAttempts + 1
            );
            setFailedAttempts(nextAttempts);
            if (nextAttempts >= MAX_PIN_ATTEMPTS) {
              const lockUntil = Date.now() + LOCKOUT_DURATION_MS;
              setLockRemainingSec(Math.ceil(LOCKOUT_DURATION_MS / 1000));
              try {
                localStorage.setItem(STORAGE_LOCK_KEY, String(lockUntil));
                localStorage.setItem(STORAGE_ATTEMPTS_KEY, String(MAX_PIN_ATTEMPTS));
              } catch {}
              setLoginError('PIN salah 3 kali. Akses admin dikunci selama 5 menit.');
            } else {
              try {
                localStorage.setItem(STORAGE_ATTEMPTS_KEY, String(nextAttempts));
              } catch {}
              const left = MAX_PIN_ATTEMPTS - nextAttempts;
              setLoginError(data.error || `PIN salah. Sisa percobaan: ${left} kali.`);
            }
          }
          return;
        }

        const { error: sessionErr } = await supabase.auth.setSession({
          access_token: data.access_token,
          refresh_token: data.refresh_token,
        });

        if (sessionErr) {
          setPin('');
          setLoginError('Gagal mengaktifkan sesi admin. Coba lagi.');
          return;
        }

        // Sukses: reset semua counter
        setPin('');
        setFailedAttempts(0);
        setLockRemainingSec(0);
        try {
          localStorage.removeItem(STORAGE_LOCK_KEY);
          localStorage.removeItem(STORAGE_ATTEMPTS_KEY);
        } catch {}
      } catch {
        setPin('');
        setLoginError('Gagal terhubung ke server. Periksa koneksi internet Anda.');
      } finally {
        setLoggingIn(false);
      }
    },
    [failedAttempts, lockRemainingSec, loggingIn]
  );

  const handleDigitPress = useCallback(
    (digit: string) => {
      if (loggingIn || lockRemainingSec > 0) return;
      setLoginError('');
      setPin((prev) => {
        if (prev.length >= 4) return prev;
        const next = prev + digit;
        if (next.length === 4) {
          setTimeout(() => submitPin(next), 80);
        }
        return next;
      });
    },
    [lockRemainingSec, loggingIn, submitPin]
  );

  const handleBackspace = useCallback(() => {
    if (loggingIn || lockRemainingSec > 0) return;
    setPin((prev) => prev.slice(0, -1));
  }, [lockRemainingSec, loggingIn]);

  // Dukungan input keyboard saat di layar PIN
  useEffect(() => {
    if (authChecking || !isSupabaseConfigured || session) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) {
        handleDigitPress(e.key);
      } else if (e.key === 'Backspace') {
        handleBackspace();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authChecking, session, handleDigitPress, handleBackspace]);

  const handleLogout = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    showToast('Berhasil keluar');
  };

  const handleToggleKitchen = async () => {
    const nextOpen = !storeSettings.isKitchenOpen;
    setStoreSettings((prev) => ({ ...prev, isKitchenOpen: nextOpen }));

    if (isDemoMode) {
      showToast(nextOpen ? 'Dapur dibuka (Mode Demo)' : 'Dapur ditutup (Mode Demo)');
      return;
    }

    try {
      const updated = await updateStoreSettings({ isKitchenOpen: nextOpen });
      setStoreSettings(updated);
      showToast(nextOpen ? 'Dapur dibuka untuk pemesanan' : 'Dapur ditutup sementara');
    } catch (err) {
      setStoreSettings((prev) => ({ ...prev, isKitchenOpen: !nextOpen }));
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status dapur');
    }
  };

  const handleSaveWaNumber = async () => {
    if (savingSettings) return;
    let digits = waInput.replace(/\D/g, '');
    if (digits.startsWith('0')) {
      digits = '62' + digits.slice(1);
    }
    if (digits.length < 10) {
      showToast('Masukkan nomor WhatsApp yang valid (mis. 0821... atau 62821...)');
      return;
    }

    setSavingSettings(true);
    try {
      if (isDemoMode) {
        setStoreSettings((prev) => ({ ...prev, waNumber: digits }));
        setWaInput(digits);
        showToast('Nomor WA disimpan (Mode Demo)');
        setIsSettingsOpen(false);
        return;
      }
      const updated = await updateStoreSettings({ waNumber: digits });
      setStoreSettings(updated);
      setWaInput(updated.waNumber);
      showToast('Nomor WhatsApp diperbarui');
      setIsSettingsOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan nomor WA');
    } finally {
      setSavingSettings(false);
    }
  };

  const toggleStatus = async (product: Product) => {
    const nextOk = !product.isAvailable;

    // Optimistic update
    setProducts((prev) =>
      prev.map((p) => (p.id === product.id ? { ...p, isAvailable: nextOk } : p))
    );

    if (isDemoMode) {
      showToast(`${product.name} ditandai ${nextOk ? 'tersedia' : 'habis'}`);
      return;
    }

    try {
      await toggleMenuProductAvailability(product.id, nextOk);
      showToast(`${product.name} ditandai ${nextOk ? 'tersedia' : 'habis'}`);
    } catch (err) {
      // Rollback jika gagal
      setProducts((prev) =>
        prev.map((p) =>
          p.id === product.id ? { ...p, isAvailable: product.isAvailable } : p
        )
      );
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status menu');
    }
  };

  const openSheet = (p?: Product) => {
    setConfirmDelete(false);
    setFImgFile(null);
    if (p) {
      setEditingProduct(p);
      setFName(p.name);
      setFPrice(p.price.toLocaleString('id-ID'));
      setFCat(p.categoryId);
      setFOk(p.isAvailable);
      setFImgPreview(p.imageUrl || '');
    } else {
      setEditingProduct(null);
      setFName('');
      setFPrice('');
      setFCat(categories[0]?.id || DEFAULT_CATEGORIES[0].id);
      setFOk(true);
      setFImgPreview('');
    }
    setIsSheetOpen(true);
  };

  const handleSave = async () => {
    const priceNum = parseInt(fPrice.replace(/\D/g, ''), 10) || 0;
    if (!fName.trim() || priceNum <= 0 || saving) return;

    setSaving(true);
    try {
      let finalImageUrl = fImgPreview;

      if (fImgFile && !isDemoMode) {
        finalImageUrl = await uploadMenuImage(fImgFile);
      }

      if (isDemoMode) {
        if (editingProduct) {
          setProducts((prev) =>
            prev.map((p) =>
              p.id === editingProduct.id
                ? {
                    ...p,
                    name: fName.trim(),
                    price: priceNum,
                    categoryId: fCat,
                    isAvailable: fOk,
                    imageUrl: finalImageUrl,
                  }
                : p
            )
          );
          showToast('Perubahan disimpan (Mode Demo)');
        } else {
          const newP: Product = {
            id: 'p' + Date.now(),
            name: fName.trim(),
            price: priceNum,
            categoryId: fCat,
            isAvailable: fOk,
            soldCount: 0,
            emoji: '🍽️',
            tint: '#E6E9F5',
            imageUrl: finalImageUrl,
          };
          setProducts((prev) => [newP, ...prev]);
          showToast(`${newP.name} ditambahkan (Mode Demo)`);
        }
        setIsSheetOpen(false);
        return;
      }

      if (editingProduct) {
        const updated = await updateMenuProduct(
          editingProduct.id,
          {
            name: fName.trim(),
            price: priceNum,
            categoryId: fCat,
            isAvailable: fOk,
            imageUrl: finalImageUrl || null,
          },
          editingProduct.imageUrl
        );
        setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        showToast('Perubahan disimpan');
      } else {
        const created = await createMenuProduct({
          name: fName.trim(),
          price: priceNum,
          categoryId: fCat,
          isAvailable: fOk,
          imageUrl: finalImageUrl || null,
          emoji: '🍽️',
          tint: '#E6E9F5',
        });
        setProducts((prev) => [created, ...prev]);
        showToast(`${created.name} ditambahkan`);
      }

      setIsSheetOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan menu');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingProduct || saving) return;

    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }

    setSaving(true);
    try {
      if (!isDemoMode) {
        await deleteMenuProduct(editingProduct.id, editingProduct.imageUrl);
      }
      setProducts((prev) => prev.filter((p) => p.id !== editingProduct.id));
      showToast(`${editingProduct.name} dihapus`);
      setIsSheetOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus menu');
    } finally {
      setSaving(false);
      setConfirmDelete(false);
    }
  };

  // Loading auth state
  if (authChecking) {
    return (
      <div className="max-w-[480px] mx-auto min-h-screen bg-[var(--bg)] text-[var(--ink)] flex items-center justify-center p-6">
        <div className="text-sm text-[var(--muted)]">Memeriksa sesi admin...</div>
      </div>
    );
  }

  // Layar PIN jika Supabase aktif & belum login
  if (isSupabaseConfigured && !session) {
    const isLocked = lockRemainingSec > 0;
    const attemptsLeft = Math.max(0, MAX_PIN_ATTEMPTS - failedAttempts);

    return (
      <div className="max-w-[400px] mx-auto min-h-screen bg-[var(--bg)] text-[var(--ink)] flex flex-col justify-center p-6">
        <div className="flex justify-center mb-6">
          <KGamingLogo size="lg" showSub />
        </div>
        <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-6 shadow-xl text-center">
          <div
            className={`w-12 h-12 mx-auto rounded-xl grid place-items-center mb-3 ${
              isLocked
                ? 'bg-[var(--danger)]/15 text-[var(--danger)]'
                : 'bg-[var(--accent)]/12 text-[var(--accent)]'
            }`}
          >
            {isLocked ? <ShieldAlert className="w-6 h-6" /> : <Lock className="w-5 h-5" />}
          </div>

          <h1 className="font-extrabold text-xl tracking-tight">Masuk Panel Admin</h1>
          <p className="text-xs text-[var(--muted)] mt-1">
            {isLocked
              ? 'Terlalu banyak percobaan PIN salah.'
              : 'Masukkan 4 digit PIN untuk kelola menu'}
          </p>

          {isLocked ? (
            <div className="my-5 p-4 rounded-xl bg-[var(--danger)]/10 border border-[var(--danger)]/20">
              <div className="text-[11px] font-mono font-semibold text-[var(--danger)] uppercase tracking-wider">
                Akses Dikunci Sementara
              </div>
              <div className="font-mono font-bold text-4xl text-[var(--danger)] mt-1.5 tabular-nums">
                {formatCountdown(lockRemainingSec)}
              </div>
              <p className="text-xs text-[var(--muted)] mt-2">
                Tunggu hingga timer habis untuk mencoba kembali.
              </p>
            </div>
          ) : (
            <>
              {/* Indikator 4 digit PIN */}
              <div className="flex justify-center gap-4 my-6">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className={`w-3.5 h-3.5 rounded-full transition-all duration-150 ${
                      i < pin.length
                        ? 'bg-[var(--accent)] scale-110'
                        : 'bg-[var(--line)]'
                    }`}
                  />
                ))}
              </div>

              <div className="min-h-[20px] mb-4">
                {loggingIn ? (
                  <p className="text-xs font-mono text-[var(--muted)]">Memverifikasi PIN...</p>
                ) : loginError ? (
                  <p className="text-xs font-semibold text-[var(--danger)]">{loginError}</p>
                ) : failedAttempts > 0 ? (
                  <p className="text-xs text-[var(--muted)]">
                    Sisa percobaan: {attemptsLeft} kali
                  </p>
                ) : null}
              </div>

              {/* Keypad angka */}
              <div className="grid grid-cols-3 gap-2.5 max-w-[252px] mx-auto">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    disabled={loggingIn || isLocked}
                    onClick={() => handleDigitPress(d)}
                    className="py-3 rounded-xl bg-[var(--bg)] border border-[var(--line)] font-mono font-bold text-lg active:scale-95 transition-all hover:border-[var(--accent)] disabled:opacity-40"
                  >
                    {d}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={loggingIn || pin.length === 0}
                  onClick={() => setPin('')}
                  className="py-3 rounded-xl text-xs font-semibold text-[var(--muted)] hover:bg-[var(--bg)] active:scale-95 transition-transform disabled:opacity-30"
                >
                  Hapus
                </button>
                <button
                  type="button"
                  disabled={loggingIn || isLocked}
                  onClick={() => handleDigitPress('0')}
                  className="py-3 rounded-xl bg-[var(--bg)] border border-[var(--line)] font-mono font-bold text-lg active:scale-95 transition-all hover:border-[var(--accent)] disabled:opacity-40"
                >
                  0
                </button>
                <button
                  type="button"
                  aria-label="Hapus satu digit"
                  disabled={loggingIn || pin.length === 0}
                  onClick={handleBackspace}
                  className="py-3 rounded-xl grid place-items-center text-[var(--muted)] hover:bg-[var(--bg)] active:scale-95 transition-transform disabled:opacity-30"
                >
                  <Delete className="w-5 h-5" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  const filtered = products
    .filter((p) => filter === 'all' || p.categoryId === filter)
    .sort((a, b) => b.soldCount - a.soldCount);

  const offCount = products.filter((p) => !p.isAvailable).length;

  return (
    <div className="max-w-[640px] mx-auto pb-24 min-h-screen bg-[var(--bg)] text-[var(--ink)]">
      {/* Banner mode demo jika env Supabase belum diset */}
      {isDemoMode && (
        <div className="bg-amber-500/15 border-b border-amber-500/30 px-5 py-2.5 text-xs text-amber-700 dark:text-amber-300">
          Mode Demo Lokal: Environment variable Supabase belum dikonfigurasi, perubahan tidak tersimpan permanen.
        </div>
      )}

      {/* Intro */}
      <section className="px-5 pt-5 pb-2">
        <div className="flex justify-between items-center">
          <KGamingLogo size="sm" />
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-[11px] uppercase tracking-wider font-semibold text-[var(--muted)] bg-[var(--surface)] border border-[var(--line)] px-2.5 py-1 rounded-md">
              Admin
            </span>
            {isSupabaseConfigured && session && (
              <button
                type="button"
                onClick={handleLogout}
                title="Keluar"
                className="w-8 h-8 rounded-lg grid place-items-center text-[var(--muted)] hover:bg-[var(--line)] hover:text-[var(--ink)] transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
        <div className="flex justify-between items-end mt-7">
          <div>
            <h1 className="font-extrabold text-[28px] leading-tight tracking-tight">
              Kelola menu
            </h1>
            <p className="text-[var(--muted)] mt-1 text-sm">
              {products.length} menu{offCount ? `, ${offCount} habis` : ', semua tersedia'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => openSheet()}
            className="flex items-center gap-1.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] px-4 py-2.5 rounded-xl font-bold text-sm active:scale-95 transition-all"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" /> Tambah
          </button>
        </div>

        {/* Bar Kontrol Operasional: Status Dapur, QR Meja, Nomor WA */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-[1fr_auto_auto] gap-2.5">
          <div className="flex items-center justify-between bg-[var(--surface)] border border-[var(--line)] rounded-xl px-4 py-2.5">
            <div className="flex items-center gap-2.5">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  storeSettings.isKitchenOpen ? 'bg-emerald-500' : 'bg-[var(--danger)]'
                }`}
              />
              <div>
                <div className="text-xs font-bold">
                  {storeSettings.isKitchenOpen ? 'Dapur Buka' : 'Dapur Tutup'}
                </div>
                <div className="text-[11px] text-[var(--muted)]">
                  {storeSettings.isKitchenOpen
                    ? 'Pelanggan bisa memesan'
                    : 'Pemesanan dinonaktifkan'}
                </div>
              </div>
            </div>
            <button
              type="button"
              aria-label="Ubah status dapur"
              onClick={handleToggleKitchen}
              className={`relative w-11 h-6 rounded-full transition-colors ${
                storeSettings.isKitchenOpen ? 'bg-emerald-500' : 'bg-[var(--line)]'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                  storeSettings.isKitchenOpen ? 'translate-x-5' : ''
                }`}
              />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsQrModalOpen(true)}
            className="flex items-center justify-center gap-2 bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] rounded-xl px-4 py-2.5 text-xs font-bold active:scale-95 transition-all"
          >
            <QrCode className="w-4 h-4 text-[var(--accent)]" /> QR Meja
          </button>

          <button
            type="button"
            onClick={() => {
              setWaInput(storeSettings.waNumber);
              setIsSettingsOpen(true);
            }}
            className="flex items-center justify-center gap-2 bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] rounded-xl px-4 py-2.5 text-xs font-bold active:scale-95 transition-all"
          >
            <Settings className="w-4 h-4 text-[var(--muted)]" /> Nomor WA
          </button>
        </div>
      </section>

      {/* Tabs */}
      <nav className="sticky top-0 z-10 flex gap-2 px-5 py-3 mt-3 bg-[var(--surface)]/95 backdrop-blur-md border-y border-[var(--line)] overflow-x-auto">
        {[{ id: 'all', name: 'Semua' }, ...categories].map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setFilter(c.id)}
            className={`px-4 py-1.5 rounded-full font-bold text-sm whitespace-nowrap transition-all ${
              filter === c.id
                ? 'bg-[var(--accent)] text-[var(--on-accent)] shadow-sm'
                : 'text-[var(--muted)] hover:text-[var(--ink)] bg-[var(--bg)]'
            }`}
          >
            {c.name}
          </button>
        ))}
      </nav>

      {/* List */}
      <main className="px-5 mt-1">
        {loadingMenu ? (
          <div className="py-12 text-center text-sm text-[var(--muted)]">Memuat daftar menu...</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-[var(--muted)]">
            Belum ada menu. Klik &ldquo;Tambah&rdquo; untuk membuat menu baru.
          </div>
        ) : (
          filtered.map((p) => (
            <div
              key={p.id}
              className={`grid grid-cols-[60px_1fr_auto_auto] gap-3.5 items-center py-3 border-b border-[var(--line)] ${
                !p.isAvailable ? 'opacity-45' : ''
              }`}
            >
              <div className="w-[60px] h-[60px] rounded-xl bg-[var(--thumb)] border border-[var(--line)] grid place-items-center overflow-hidden">
                {p.imageUrl ? (
                  <img
                    src={p.imageUrl}
                    alt={p.name}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <UtensilsCrossed className="w-4 h-4 text-[var(--muted)]/60" />
                )}
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-[15px] truncate">{p.name}</div>
                <div className="font-mono text-xs text-[var(--muted)] mt-0.5 tabular-nums">
                  {formatRp(p.price)} • {p.soldCount} terjual
                </div>
              </div>
              <button
                type="button"
                aria-label={`Ubah ${p.name}`}
                onClick={() => openSheet(p)}
                className="w-9 h-9 rounded-lg grid place-items-center text-[var(--muted)] hover:bg-[var(--line)] hover:text-[var(--ink)] transition-colors"
              >
                <Pencil className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label={`Ubah ketersediaan ${p.name}`}
                onClick={() => toggleStatus(p)}
                className={`relative w-11 h-6 rounded-full transition-colors ${
                  p.isAvailable ? 'bg-[var(--accent)]' : 'bg-[var(--line)]'
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                    p.isAvailable ? 'translate-x-5' : ''
                  }`}
                />
              </button>
            </div>
          ))
        )}
      </main>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[var(--ink)] text-[var(--bg)] px-5 py-3 rounded-2xl shadow-xl font-medium text-sm max-w-[90vw] text-center">
          {toast}
        </div>
      )}

      {/* Sheet Modal */}
      {isSheetOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => !saving && setIsSheetOpen(false)}
          />
          <div className="relative w-full max-w-[480px] bg-[var(--surface)] border-t border-[var(--line)] rounded-t-2xl p-6 pb-8 z-50 max-h-[90vh] flex flex-col">
            <div className="w-10 h-1 bg-[var(--line)] rounded-full mx-auto mb-4" />
            <h2 className="font-extrabold text-xl tracking-tight mb-5">
              {editingProduct ? 'Ubah menu' : 'Tambah menu'}
            </h2>

            <div className="overflow-y-auto flex-1 space-y-4 pb-4">
              <label className="flex items-center gap-4 cursor-pointer">
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      if (file.size > 3 * 1024 * 1024) {
                        showToast('Ukuran foto maksimal 3 MB');
                        return;
                      }
                      setFImgFile(file);
                      const reader = new FileReader();
                      reader.onload = () => setFImgPreview(reader.result as string);
                      reader.readAsDataURL(file);
                    }
                  }}
                />
                <div className="w-20 h-20 rounded-xl border border-dashed border-[var(--sold)] bg-[var(--thumb)] grid place-items-center overflow-hidden text-[var(--muted)]">
                  {fImgPreview ? (
                    <img src={fImgPreview} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <Camera className="w-6 h-6" />
                  )}
                </div>
                <div>
                  <div className="font-semibold text-sm">
                    {fImgPreview ? 'Ganti foto' : 'Unggah foto'}
                  </div>
                  <div className="text-xs text-[var(--muted)] mt-0.5">JPG/PNG/WebP, maks. 3 MB</div>
                </div>
              </label>

              <div>
                <label className="block text-xs font-semibold text-[var(--muted)] mb-1.5">
                  Nama menu
                </label>
                <input
                  type="text"
                  value={fName}
                  onChange={(e) => setFName(e.target.value)}
                  placeholder="Contoh: Nasi Goreng Sosis"
                  className="w-full p-3 bg-[var(--bg)] border border-[var(--line)] rounded-xl text-sm focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--muted)] mb-1.5">
                  Kategori
                </label>
                <div className="flex bg-[var(--bg)] border border-[var(--line)] p-1 rounded-xl">
                  {categories.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setFCat(c.id)}
                      className={`flex-1 py-2 font-semibold text-sm rounded-lg transition-colors ${
                        fCat === c.id
                          ? 'bg-[var(--surface)] text-[var(--ink)]'
                          : 'text-[var(--muted)]'
                      }`}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--muted)] mb-1.5">
                  Harga
                </label>
                <div className="flex items-center bg-[var(--bg)] border border-[var(--line)] rounded-xl px-3 focus-within:border-[var(--accent)]">
                  <span className="font-mono text-[var(--muted)] text-sm mr-2">Rp</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={fPrice}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '');
                      setFPrice(val ? parseInt(val, 10).toLocaleString('id-ID') : '');
                    }}
                    placeholder="0"
                    className="w-full py-3 bg-transparent font-mono text-sm font-semibold focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-between items-center pt-2">
                <div>
                  <div className="font-semibold text-sm">Tersedia</div>
                  <div className="text-xs text-[var(--muted)]">Matikan saat stok habis</div>
                </div>
                <button
                  type="button"
                  onClick={() => setFOk(!fOk)}
                  className={`relative w-11 h-6 rounded-full transition-colors ${
                    fOk ? 'bg-[var(--accent)]' : 'bg-[var(--line)]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                      fOk ? 'translate-x-5' : ''
                    }`}
                  />
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !fName.trim() || !fPrice}
              className="w-full mt-2 py-3.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] rounded-xl font-bold text-sm active:scale-[0.98] transition-all disabled:opacity-40"
            >
              {saving
                ? 'Menyimpan...'
                : editingProduct
                ? 'Simpan perubahan'
                : 'Tambah menu'}
            </button>

            {editingProduct && (
              <button
                type="button"
                disabled={saving}
                onClick={handleDelete}
                className={`w-full py-3 mt-2 font-semibold text-sm rounded-xl transition-colors ${
                  confirmDelete
                    ? 'bg-[var(--danger)] text-white'
                    : 'text-[var(--danger)] hover:bg-[var(--danger)]/10'
                }`}
              >
                {confirmDelete ? 'Yakin hapus? Klik sekali lagi' : 'Hapus menu'}
              </button>
            )}
          </div>
        </div>
      )}
      {/* Modal QR Meja */}
      <TableQrModal isOpen={isQrModalOpen} onClose={() => setIsQrModalOpen(false)} />

      {/* Modal Pengaturan Nomor WA */}
      {isSettingsOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => !savingSettings && setIsSettingsOpen(false)}
          />
          <div className="relative w-full max-w-[440px] bg-[var(--surface)] border border-[var(--line)] rounded-t-2xl sm:rounded-2xl p-6 pb-8 z-50">
            <div className="w-10 h-1 bg-[var(--line)] rounded-full mx-auto mb-4 sm:hidden" />
            <h2 className="font-extrabold text-xl tracking-tight mb-1">Nomor WhatsApp</h2>
            <p className="text-xs text-[var(--muted)] mb-5">
              Semua pesanan pelanggan akan dikirim ke nomor WhatsApp ini secara otomatis.
            </p>

            <label className="block text-xs font-semibold text-[var(--muted)] mb-1.5">
              Nomor WA Kasir / Dapur
            </label>
            <input
              type="tel"
              value={waInput}
              onChange={(e) => setWaInput(e.target.value)}
              placeholder="Contoh: 082152425391 atau 6282152425391"
              className="w-full p-3 bg-[var(--bg)] border border-[var(--line)] rounded-xl font-mono text-sm focus:outline-none focus:border-[var(--accent)]"
            />
            <p className="text-[11px] text-[var(--muted)] mt-2">
              Awalan 0 akan otomatis diubah menjadi 62.
            </p>

            <div className="flex gap-2.5 mt-5">
              <button
                type="button"
                disabled={savingSettings}
                onClick={() => setIsSettingsOpen(false)}
                className="flex-1 py-3 bg-[var(--bg)] border border-[var(--line)] rounded-xl font-semibold text-sm"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingSettings}
                onClick={handleSaveWaNumber}
                className="flex-1 py-3 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] rounded-xl font-bold text-sm active:scale-[0.98] transition-all disabled:opacity-40"
              >
                {savingSettings ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
