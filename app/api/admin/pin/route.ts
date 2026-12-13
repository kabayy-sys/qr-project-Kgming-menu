import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const MAX_ATTEMPTS = 3;
const LOCKOUT_MS = 5 * 60 * 1000; // 5 menit

interface AttemptRecord {
  count: number;
  lockedUntil: number;
}

// In-memory rate-limit per IP (didukung juga oleh lockout di sisi client)
const attemptStore = new Map<string, AttemptRecord>();

function getClientKey(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'unknown';
}

export async function POST(req: NextRequest) {
  try {
    const key = getClientKey(req);
    const now = Date.now();
    const record = attemptStore.get(key) || { count: 0, lockedUntil: 0 };

    if (record.lockedUntil > now) {
      const remainingSeconds = Math.ceil((record.lockedUntil - now) / 1000);
      return NextResponse.json(
        {
          error: 'Terlalu banyak percobaan PIN salah. Akses dikunci sementara.',
          locked: true,
          lockedUntil: record.lockedUntil,
          remainingSeconds,
          attemptsLeft: 0,
        },
        { status: 429 }
      );
    }

    // Reset jika lockout sebelumnya sudah habis
    if (record.lockedUntil > 0 && record.lockedUntil <= now) {
      record.count = 0;
      record.lockedUntil = 0;
    }

    const body = await req.json().catch(() => ({}));
    const pin = typeof body?.pin === 'string' ? body.pin.trim() : '';

    if (!/^\d{4}$/.test(pin)) {
      return NextResponse.json(
        { error: 'PIN harus berupa 4 angka.' },
        { status: 400 }
      );
    }

    const expectedPin = process.env.ADMIN_PIN || '2019';

    if (pin !== expectedPin) {
      const nextCount = record.count + 1;
      if (nextCount >= MAX_ATTEMPTS) {
        const lockedUntil = now + LOCKOUT_MS;
        attemptStore.set(key, { count: nextCount, lockedUntil });
        return NextResponse.json(
          {
            error: 'PIN salah 3 kali. Akses admin dikunci selama 5 menit.',
            locked: true,
            lockedUntil,
            remainingSeconds: Math.ceil(LOCKOUT_MS / 1000),
            attemptsLeft: 0,
          },
          { status: 429 }
        );
      }

      attemptStore.set(key, { count: nextCount, lockedUntil: 0 });
      const attemptsLeft = MAX_ATTEMPTS - nextCount;
      return NextResponse.json(
        {
          error: `PIN salah. Sisa percobaan: ${attemptsLeft} kali.`,
          locked: false,
          attemptsLeft,
        },
        { status: 401 }
      );
    }

    // PIN benar — bersihkan hitungan gagal
    attemptStore.delete(key);

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
    const adminEmail = process.env.ADMIN_SUPABASE_EMAIL?.trim();
    const adminPassword = process.env.ADMIN_SUPABASE_PASSWORD;

    if (!supabaseUrl || !supabaseKey || !adminEmail || !adminPassword) {
      return NextResponse.json(
        { error: 'Konfigurasi server admin belum lengkap.' },
        { status: 500 }
      );
    }

    const serverSupabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data, error } = await serverSupabase.auth.signInWithPassword({
      email: adminEmail,
      password: adminPassword,
    });

    if (error || !data.session) {
      return NextResponse.json(
        { error: 'Gagal membuat sesi admin Supabase.' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    });
  } catch {
    return NextResponse.json(
      { error: 'Terjadi kesalahan saat memverifikasi PIN.' },
      { status: 500 }
    );
  }
}
