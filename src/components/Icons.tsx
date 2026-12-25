import type { NodeKind } from '../game/types';

export function BrandCrest({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="21" stroke="#f2c14e" strokeWidth="1.5" strokeOpacity="0.6" />
      <path
        d="M24 5L29 19L43 24L29 29L24 43L19 29L5 24L19 19L24 5Z"
        fill="#16243a"
        stroke="#f2c14e"
        strokeWidth="2"
      />
      <path
        d="M24 12L27.5 20.5L36 24L27.5 27.5L24 36L20.5 27.5L12 24L20.5 20.5L24 12Z"
        fill="#f2c14e"
      />
      <circle cx="24" cy="24" r="3.5" fill="#fff6d6" />
    </svg>
  );
}

export function HeartSocket({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6 shrink-0" aria-hidden="true">
      <path
        d="M12 2.5L20 12L12 21.5L4 12L12 2.5Z"
        fill={filled ? '#f2c14e' : 'rgba(14, 23, 38, 0.8)'}
        stroke={filled ? '#fff0b8' : 'rgba(242, 193, 78, 0.35)'}
        strokeWidth="1.8"
      />
      {filled ? (
        <>
          <path d="M12 6.2L16.2 12L12 17.8L7.8 12L12 6.2Z" fill="#d98c2b" />
          <path d="M12 6.2L14.8 12L12 11.2L9.2 12L12 6.2Z" fill="#fff5d1" fillOpacity="0.88" />
        </>
      ) : (
        <path
          d="M8.5 8.5L15.5 15.5M15.5 8.5L8.5 15.5"
          stroke="rgba(240, 90, 90, 0.45)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

export function NodeLegendIcon({ kind }: { kind: NodeKind }) {
  if (kind === 'gold') {
    return (
      <svg viewBox="0 0 36 36" className="w-9 h-9 shrink-0" aria-hidden="true">
        <circle cx="18" cy="18" r="15" fill="#1d293b" stroke="#f2c14e" strokeWidth="2.2" />
        <path d="M18 6L21 15L30 18L21 21L18 30L15 21L6 18L15 15L18 6Z" fill="#f2c14e" />
        <circle cx="18" cy="18" r="3.5" fill="#fff5d1" />
      </svg>
    );
  }
  if (kind === 'azure') {
    return (
      <svg viewBox="0 0 36 36" className="w-9 h-9 shrink-0" aria-hidden="true">
        <polygon points="18,3 31,10.5 31,25.5 18,33 5,25.5 5,10.5" fill="#244e87" stroke="#5b9bff" strokeWidth="2.4" />
        <text x="18" y="23" textAnchor="middle" fill="#f7f3e8" fontSize="15" fontWeight="700">২</text>
      </svg>
    );
  }
  if (kind === 'iron') {
    return (
      <svg viewBox="0 0 36 36" className="w-9 h-9 shrink-0" aria-hidden="true">
        <polygon
          points="12,3 24,3 33,12 33,24 24,33 12,33 3,24 3,12"
          fill="#4b2d1b"
          stroke="#e7a45c"
          strokeWidth="2.8"
        />
        <text x="18" y="23" textAnchor="middle" fill="#fff3db" fontSize="15" fontWeight="700">৩</text>
      </svg>
    );
  }
  if (kind === 'trap') {
    return (
      <svg viewBox="0 0 36 36" className="w-9 h-9 shrink-0" aria-hidden="true">
        <polygon
          points="18,2 22,10 31,6 27,15 34,18 27,21 31,30 22,26 18,34 14,26 5,30 9,21 2,18 9,15 5,6 14,10"
          fill="#3a161c"
          stroke="#f05a5a"
          strokeWidth="2"
        />
        <path d="M13 13L23 23M23 13L13 23" stroke="#ffd5d5" strokeWidth="2.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'decoy') {
    return (
      <svg viewBox="0 0 36 36" className="w-9 h-9 shrink-0" aria-hidden="true">
        <polygon points="18,2 34,18 18,34 2,18" fill="#1f0d24" stroke="#ff4d7d" strokeWidth="2.4" />
        <text x="18" y="23" textAnchor="middle" fill="#ff9bb4" fontSize="18" fontWeight="700">×</text>
      </svg>
    );
  }
  if (kind === 'bonus') {
    return (
      <svg viewBox="0 0 36 36" className="w-9 h-9 shrink-0" aria-hidden="true">
        <polygon points="18,3 22,14 33,18 22,22 18,33 14,22 3,18 14,14" fill="#2ec4b6" stroke="#d3fffb" strokeWidth="1.8" />
        <circle cx="18" cy="18" r="3.2" fill="#fff9df" />
      </svg>
    );
  }
  if (kind === 'heart') {
    return (
      <svg viewBox="0 0 36 36" className="w-9 h-9 shrink-0" aria-hidden="true">
        <circle cx="18" cy="18" r="14" fill="#521e3a" stroke="#ff7ca8" strokeWidth="2.2" />
        <path d="M18 10V26M10 18H26" stroke="#ff9dc0" strokeWidth="3.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'ghost') {
    return (
      <svg viewBox="0 0 36 36" className="w-9 h-9 shrink-0" aria-hidden="true">
        <circle cx="18" cy="18" r="14" fill="#183646" stroke="#88f0ec" strokeWidth="2" strokeDasharray="4 3" />
        <path d="M21 10A8 8 0 1 0 21 26A6.2 6.2 0 1 1 21 10Z" fill="#c2fffa" />
      </svg>
    );
  }
  if (kind === 'shift') {
    return (
      <svg viewBox="0 0 36 36" className="w-9 h-9 shrink-0" aria-hidden="true">
        <circle cx="18" cy="18" r="14" fill="#2a2c16" stroke="#f2c14e" strokeWidth="2.2" />
        <path d="M18 4A14 14 0 0 1 18 32" fill="#43131b" stroke="#ff5959" strokeWidth="2.2" />
        <text x="12.5" y="22.5" textAnchor="middle" fill="#fff5d1" fontSize="13" fontWeight="700">✓</text>
        <text x="23.5" y="22.5" textAnchor="middle" fill="#ffd0d0" fontSize="13" fontWeight="700">×</text>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 36 36" className="w-9 h-9 shrink-0" aria-hidden="true">
      <circle cx="12" cy="18" r="9.5" fill="#2c1e4a" stroke="#c792ff" strokeWidth="2" />
      <circle cx="24" cy="18" r="9.5" fill="#1b182b" stroke="#c792ff" strokeOpacity="0.6" strokeWidth="1.6" />
      <text x="12" y="22.5" textAnchor="middle" fill="#f7f3e8" fontSize="12" fontWeight="700">১</text>
      <text x="24" y="22.5" textAnchor="middle" fill="#d3c5e8" fontSize="12" fontWeight="700">২</text>
    </svg>
  );
}
