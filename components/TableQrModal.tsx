'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { VALID_TABLES } from '@/app/data';
import { Download, Printer, X } from 'lucide-react';

interface TableQrModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface QrItem {
  tableId: string;
  label: string;
  url: string;
  dataUrl: string;
}

async function buildPrintableCardPng(item: QrItem): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 980;
  const ctx = canvas.getContext('2d');
  if (!ctx) return item.dataUrl;

  // Latar belakang putih cerah siap cetak & laminating
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Garis atas dua warna khas logo K Gaming x Cafe (Teal + Magenta)
  ctx.fillStyle = '#1EA89C';
  ctx.fillRect(0, 0, canvas.width / 2, 14);
  ctx.fillStyle = '#E6007E';
  ctx.fillRect(canvas.width / 2, 0, canvas.width / 2, 14);

  // Logo resmi K Gaming x Cafe di bagian atas
  try {
    const logoImg = new Image();
    await new Promise<void>((resolve, reject) => {
      logoImg.onload = () => resolve();
      logoImg.onerror = () => reject(new Error('Gagal memuat logo'));
      logoImg.src = '/K-GAMING-LOGO.jpeg';
    });
    const logoSize = 210;
    ctx.drawImage(logoImg, (canvas.width - logoSize) / 2, 26, logoSize, logoSize);
  } catch {
    ctx.fillStyle = '#1E2438';
    ctx.font = '800 42px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('K GAMING x CAFE', canvas.width / 2, 130);
  }

  // Badge nama meja (Teal K Gaming)
  ctx.fillStyle = '#1EA89C';
  const badgeW = 320;
  const badgeH = 64;
  const badgeX = (canvas.width - badgeW) / 2;
  const badgeY = 248;
  ctx.beginPath();
  ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 32);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 32px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`MEJA ${item.label}`, canvas.width / 2, badgeY + 43);

  // Gambar QR di tengah
  const qrImg = new Image();
  await new Promise<void>((resolve, reject) => {
    qrImg.onload = () => resolve();
    qrImg.onerror = () => reject(new Error('Gagal memuat QR'));
    qrImg.src = item.dataUrl;
  });

  const qrSize = 470;
  ctx.drawImage(qrImg, (canvas.width - qrSize) / 2, 342, qrSize, qrSize);

  // Footer
  ctx.fillStyle = '#1E2438';
  ctx.font = '700 24px system-ui, -apple-system, sans-serif';
  ctx.fillText('Scan untuk pesan makanan & minuman', canvas.width / 2, 868);

  ctx.fillStyle = '#646F84';
  ctx.font = '500 18px monospace';
  ctx.fillText(item.url.replace(/^https?:\/\//, ''), canvas.width / 2, 912);

  // Garis bawah tipis
  ctx.fillStyle = '#E6007E';
  ctx.fillRect(0, canvas.height - 10, canvas.width / 2, 10);
  ctx.fillStyle = '#1EA89C';
  ctx.fillRect(canvas.width / 2, canvas.height - 10, canvas.width / 2, 10);

  return canvas.toDataURL('image/png');
}

export default function TableQrModal({ isOpen, onClose }: TableQrModalProps) {
  const [items, setItems] = useState<QrItem[]>([]);
  const [origin, setOrigin] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const base = window.location.origin;
    setOrigin(base);

    let cancelled = false;
    Promise.all(
      VALID_TABLES.map(async (tableId) => {
        const url = `${base}/?table=${encodeURIComponent(tableId)}`;
        const dataUrl = await QRCode.toDataURL(url, {
          width: 512,
          margin: 2,
          color: { dark: '#1E2438', light: '#FFFFFF' },
          errorCorrectionLevel: 'M',
        });
        return {
          tableId,
          label: tableId.replace(/-/g, ' '),
          url,
          dataUrl,
        };
      })
    ).then((res) => {
      if (!cancelled) setItems(res);
    });

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleDownload = async (item: QrItem) => {
    const cardUrl = await buildPrintableCardPng(item);
    const a = document.createElement('a');
    a.href = cardUrl;
    a.download = `QR-KGaming-${item.tableId}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handlePrintAll = () => {
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) return;
    const logoUrl = `${window.location.origin}/K-GAMING-LOGO.jpeg`;

    const cardsHtml = items
      .map(
        (item) => `
        <div class="card">
          <div class="topbar"><span></span><span></span></div>
          <img class="logo" src="${logoUrl}" alt="K Gaming x Cafe" />
          <div class="badge">MEJA ${item.label}</div>
          <img class="qr" src="${item.dataUrl}" alt="QR ${item.label}" />
          <div class="foot">Scan kamera HP untuk pesan makanan &amp; minuman</div>
        </div>`
      )
      .join('');

    win.document.write(`<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>QR Meja K Gaming x Cafe</title>
  <style>
    * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
    body { margin: 16px; background: #fff; color: #1E2438; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 18px; }
    .card {
      border: 2px solid #E2E8EE;
      border-radius: 18px;
      overflow: hidden;
      text-align: center;
      padding-bottom: 16px;
      page-break-inside: avoid;
      background: #fff;
    }
    .topbar { display: flex; height: 6px; }
    .topbar span:first-child { flex: 1; background: #1EA89C; }
    .topbar span:last-child { flex: 1; background: #E6007E; }
    .logo { width: 96px; height: 96px; object-fit: contain; display: block; margin: 10px auto 4px; }
    .badge {
      display: inline-block;
      margin: 4px auto 8px;
      padding: 6px 20px;
      border-radius: 999px;
      background: #1EA89C;
      color: #fff;
      font-weight: 800;
      font-size: 14px;
    }
    .qr { width: 185px; height: 185px; display: block; margin: 4px auto; }
    .foot { font-size: 11px; color: #646F84; margin-top: 6px; font-weight: 600; }
    @media print {
      body { margin: 8mm; }
      .grid { gap: 12px; }
    }
  </style>
</head>
<body>
  <div class="grid">${cardsHtml}</div>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`);
    win.document.close();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative w-full max-w-[600px] bg-[var(--surface)] border border-[var(--line)] rounded-t-2xl sm:rounded-2xl p-5 z-50 max-h-[90vh] flex flex-col shadow-2xl">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="font-extrabold text-xl tracking-tight">QR Code Meja</h2>
            <p className="font-mono text-[11px] text-[var(--muted)] mt-0.5">
              {origin.replace(/^https?:\/\//, '')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-9 h-9 rounded-lg grid place-items-center text-[var(--muted)] hover:bg-[var(--line)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <button
          type="button"
          disabled={items.length === 0}
          onClick={handlePrintAll}
          className="w-full mb-4 py-3 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] rounded-xl font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-all disabled:opacity-40"
        >
          <Printer className="w-4 h-4" /> Print Semua Kartu QR (Siap Laminating)
        </button>

        <div className="overflow-y-auto flex-1 grid grid-cols-2 gap-3 pb-2">
          {items.map((item) => (
            <div
              key={item.tableId}
              className="bg-[var(--bg)] border border-[var(--line)] rounded-xl p-3 flex flex-col items-center text-center"
            >
              <div className="font-mono font-bold text-xs uppercase tracking-wider mb-2 text-[var(--navy)]">
                Meja {item.label}
              </div>
              <div className="bg-white p-2 rounded-lg border border-[var(--line)]">
                <img
                  src={item.dataUrl}
                  alt={`QR Meja ${item.label}`}
                  className="w-32 h-32 block"
                />
              </div>
              <button
                type="button"
                onClick={() => handleDownload(item)}
                className="mt-3 w-full py-2 px-3 rounded-lg bg-[var(--surface)] border border-[var(--line)] text-xs font-semibold flex items-center justify-center gap-1.5 hover:border-[var(--accent)] active:scale-95 transition-all"
              >
                <Download className="w-3.5 h-3.5" /> Download PNG
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
