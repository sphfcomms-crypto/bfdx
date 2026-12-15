import React from 'react';

/**
 * Glossy carnival cannonball emblem matched to the player's equipped projectile skin.
 */
export function CannonBallBadgeIcon({
  className = 'w-7 h-7',
  primaryHex = '#1E74F2',
  accentHex = '#FFD35A',
}: {
  className?: string;
  primaryHex?: string;
  accentHex?: string;
}) {
  return (
    <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
      <circle cx="14" cy="14" r="12" fill="#0B2247" />
      <circle cx="14" cy="14" r="10.5" fill={primaryHex} />
      <path d="M5.5 14.5 Q14 10 22.5 13.5" fill="none" stroke={accentHex} strokeWidth="2.4" strokeLinecap="round" />
      <ellipse cx="10.2" cy="9.2" rx="3.4" ry="2.1" transform="rotate(-24 10.2 9.2)" fill="#FFFFFF" opacity="0.88" />
    </svg>
  );
}

/**
 * Golden carnival Pier Ticket emblem used for Store rewards & balances.
 */
export function TicketEmblemIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M3 7.5a1.5 1.5 0 0 1 1.5-1.5h15A1.5 1.5 0 0 1 21 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16.5V14a2 2 0 0 0 0-4V7.5z"
        fill="#F8C33B"
        stroke="#8F5306"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M12 8.2l1.15 2.34 2.58.38-1.87 1.82.44 2.57L12 14.1l-2.3 1.21.44-2.57-1.87-1.82 2.58-.38L12 8.2z"
        fill="#FFF6D6"
      />
    </svg>
  );
}

/**
 * 3-state fairground star emblem (filled gold vs hollow recessed socket).
 */
export function StarEmblemIcon({
  filled,
  className = 'w-6 h-6',
}: {
  filled: boolean;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M12 2.4l2.82 5.71 6.3.92-4.56 4.44 1.08 6.27L12 16.78l-5.64 2.96 1.08-6.27L2.88 9.03l6.3-.92L12 2.4z"
        fill={filled ? '#F8C33B' : '#13315C'}
        stroke={filled ? '#9C5C08' : '#3C6BA6'}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {filled && (
        <path
          d="M12 4.3l1.85 3.9 4.2.6"
          fill="none"
          stroke="#FFF7D6"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

/**
 * Custom fairground crest & typography lockup for Bellglass Arcade.
 */
export function BellglassWordmarkSvg({ className = 'w-full max-w-[300px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 72" className={className} role="img" aria-label="Bellglass Arcade">
      {/* Mini carnival cannon & star-block crest */}
      <g transform="translate(8, 8)">
        <rect x="2" y="2" width="52" height="52" rx="14" fill="#144CA8" stroke="#F5BA3B" strokeWidth="3" />
        <rect x="13" y="28" width="16" height="16" rx="3" fill="#F27C1E" stroke="#7A2B04" strokeWidth="1.5" />
        <path
          d="M21 31.5l1.3 2.7 3 .4-2.2 2.1.5 3-2.6-1.4-2.6 1.4.5-3-2.2-2.1 3-.4z"
          fill="#FFF0B8"
        />
        <circle cx="37" cy="21" r="7.5" fill="#3592FF" stroke="#0B2247" strokeWidth="1.5" />
        <ellipse cx="34.8" cy="18.2" rx="2.4" ry="1.4" transform="rotate(-25 34.8 18.2)" fill="#FFFFFF" />
      </g>

      <text
        x="74"
        y="37"
        fill="#FFFFFF"
        fontFamily="Fredoka, Plus Jakarta Sans, sans-serif"
        fontSize="30"
        fontWeight="700"
        letterSpacing="-0.01em"
      >
        Bellglass
      </text>
      <text
        x="76"
        y="57"
        fill="#F8C846"
        fontFamily="Plus Jakarta Sans, sans-serif"
        fontSize="12"
        fontWeight="700"
        letterSpacing="0.2em"
      >
        ARCADE
      </text>
    </svg>
  );
}
