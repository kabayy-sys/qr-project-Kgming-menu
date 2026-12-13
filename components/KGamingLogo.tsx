import React from 'react';

interface KGamingLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showSub?: boolean;
}

export default function KGamingLogo({ size = 'md', showSub = false }: KGamingLogoProps) {
  const imgClass =
    size === 'sm'
      ? 'h-9 w-9'
      : size === 'lg'
      ? 'h-16 w-16'
      : 'h-11 w-11';
  const titleSize =
    size === 'sm'
      ? 'text-[15px]'
      : size === 'lg'
      ? 'text-xl'
      : 'text-[17px]';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`${imgClass} rounded-xl bg-white border border-[var(--line)] overflow-hidden shrink-0 shadow-sm p-0.5`}
      >
        <img
          src="/K-GAMING-LOGO.jpeg"
          alt="K Gaming x Cafe"
          className="w-full h-full object-contain"
        />
      </div>

      <div className="leading-none">
        <div className={`font-extrabold tracking-tight ${titleSize} flex items-center gap-1`}>
          <span className="text-[var(--accent)]">K GAMING</span>
          <span className="text-[var(--muted)] font-bold text-xs">×</span>
          <span className="text-[var(--pink)]">CAFE</span>
        </div>
        {showSub && (
          <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[var(--muted)] mt-1">
            Order dari Meja
          </div>
        )}
      </div>
    </div>
  );
}
