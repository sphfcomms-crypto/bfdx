import React from 'react';
import type { ChapterDef, StageDef } from '../data/types';

interface StagePreviewCardProps {
  stage: StageDef;
  chapter: ChapterDef;
  className?: string;
}

/**
 * Full-bleed SVG preview rendering the stage's actual starting platform(s) and stack layout
 * over golden sand, turquoise water, and coastal sky.
 */
export function StagePreviewCard({ stage, chapter, className = '' }: StagePreviewCardProps) {
  const maxTopY = stage.pieces.reduce((m, p) => Math.max(m, p.y + p.h * 0.5), 2.8);
  const scaleY = Math.min(36, 144 / Math.max(3.5, maxTopY + 0.35));
  const scaleX = Math.min(60, scaleY * 1.58);
  const mapX = (wx: number) => 160 + wx * scaleX;
  const mapY = (wy: number) => 166 - wy * scaleY;

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-[#F5BA3B]/30 ${className}`}
      style={{ backgroundColor: chapter.palette.skyTop }}
    >
      <svg
        viewBox="0 0 320 180"
        preserveAspectRatio="xMidYMax meet"
        className="w-full h-full block"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`sky-${stage.id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={chapter.palette.skyTop} />
            <stop offset="100%" stopColor={chapter.palette.skyBottom} />
          </linearGradient>
        </defs>

        {/* Coastal sky, warm sun halo, turquoise bay, sailboat & golden sand */}
        <rect x="-120" y="0" width="560" height="180" fill={`url(#sky-${stage.id})`} />
        <circle cx="268" cy="34" r="14" fill="#FFF7D6" opacity="0.65" />
        <circle cx="268" cy="34" r="22" fill="#FFF7D6" opacity="0.22" />
        <ellipse cx="64" cy="36" rx="26" ry="10" fill="#FFFFFF" opacity="0.75" />
        <ellipse cx="222" cy="48" rx="24" ry="9" fill="#FFFFFF" opacity="0.65" />
        <rect x="-120" y="96" width="560" height="24" fill={chapter.palette.sea} />
        <line x1="22" y1="104" x2="64" y2="104" stroke="#E8FCFF" strokeWidth="1.4" opacity="0.55" strokeLinecap="round" />
        <line x1="205" y1="109" x2="256" y2="109" stroke="#E8FCFF" strokeWidth="1.4" opacity="0.5" strokeLinecap="round" />
        {/* Tiny distant sailboat */}
        <polygon points="44,96 52,96 47,82" fill="#FFFFFF" opacity="0.88" />
        <rect x="41" y="96" width="13" height="2.5" rx="1" fill="#F2945B" opacity="0.9" />
        <rect x="-120" y="118" width="560" height="3" fill="#F2FBFF" opacity="0.7" />
        <rect x="-120" y="120" width="560" height="60" fill={chapter.palette.sand} />
        <line x1="-120" y1="121" x2="440" y2="121" stroke="#B67E34" strokeWidth="1.5" opacity="0.35" />

        {/* Striped platforms */}
        {stage.platforms.map((pl) => {
          const pw = pl.w * scaleX;
          const ph = pl.h * scaleY;
          const px = mapX(pl.x) - pw / 2;
          const py = mapY(pl.y);
          const baseColor = pl.stripeColor === 'red' ? '#DF392D' : '#1854B8';
          const stripeCount = Math.max(4, Math.round(pw / 18));
          const sw = pw / stripeCount;

          return (
            <g key={pl.id}>
              <ellipse cx={mapX(pl.x)} cy={py + ph + 1} rx={pw * 0.54} ry="4" fill="rgba(80,45,10,0.22)" />
              <rect x={px} y={py} width={pw} height={ph} rx="2" fill={baseColor} />
              {Array.from({ length: stripeCount }, (_, idx) =>
                idx % 2 === 1 ? (
                  <rect
                    key={idx}
                    x={px + idx * sw}
                    y={py + 4}
                    width={sw}
                    height={ph - 4}
                    fill="#FFF5E1"
                  />
                ) : null,
              )}
              <rect x={px - 2} y={py} width={pw + 4} height="5" rx="1.5" fill="#F7E4BF" stroke="#E5A935" strokeWidth="1" />
            </g>
          );
        })}

        {/* Stack pieces sorted bottom-to-top */}
        {[...stage.pieces]
          .sort((a, b) => a.y - b.y)
          .map((p) => {
            const cx = mapX(p.x);
            const cy = mapY(p.y);
            const pw = Math.max(10, p.w * scaleX);
            const ph = Math.max(10, p.h * scaleY);

            if (p.kind === 'star_block') {
              return (
                <g key={p.id}>
                  <rect
                    x={cx - pw / 2}
                    y={cy - ph / 2}
                    width={pw}
                    height={ph}
                    rx="4"
                    fill="#F27C1E"
                    stroke="#B34408"
                    strokeWidth="1.4"
                  />
                  <polygon
                    points={`${cx},${cy - ph * 0.28} ${cx + pw * 0.09},${cy - ph * 0.07} ${cx + pw * 0.3},${cy - ph * 0.05} ${cx + pw * 0.14},${cy + ph * 0.09} ${cx + pw * 0.18},${cy + ph * 0.3} ${cx},${cy + ph * 0.18} ${cx - pw * 0.18},${cy + ph * 0.3} ${cx - pw * 0.14},${cy + ph * 0.09} ${cx - pw * 0.3},${cy - ph * 0.05} ${cx - pw * 0.09},${cy - ph * 0.07}`}
                    fill="#FFF0B8"
                  />
                </g>
              );
            }

            if (p.kind === 'tin_can') {
              const band = p.colorVariant === 'teal' ? '#1795A8' : '#DF392D';
              return (
                <g key={p.id}>
                  <rect
                    x={cx - pw / 2}
                    y={cy - ph / 2}
                    width={pw}
                    height={ph}
                    rx="3"
                    fill={band}
                    stroke="#C8D3DF"
                    strokeWidth="1.2"
                  />
                  <rect x={cx - pw / 2} y={cy - ph / 2} width={pw} height="3.5" rx="1.5" fill="#E6EDF5" />
                  <rect x={cx - pw / 2} y={cy + ph / 2 - 3.5} width={pw} height="3.5" rx="1.5" fill="#E6EDF5" />
                  <rect x={cx - pw / 2 + 1} y={cy - 3} width={pw - 2} height="6" fill="#FFE485" opacity="0.85" />
                </g>
              );
            }

            if (p.kind === 'cone_cap') {
              const fill = p.colorVariant === 'gold' ? '#F2B233' : '#E43D30';
              return (
                <g key={p.id}>
                  <polygon
                    points={`${cx},${cy - ph / 2} ${cx + pw / 2},${cy + ph / 2} ${cx - pw / 2},${cy + ph / 2}`}
                    fill={fill}
                    stroke="#8A2418"
                    strokeWidth="1.2"
                  />
                  <line
                    x1={cx - pw * 0.3}
                    y1={cy + ph * 0.12}
                    x2={cx + pw * 0.3}
                    y2={cy + ph * 0.12}
                    stroke="#FFF6E3"
                    strokeWidth="3"
                  />
                </g>
              );
            }

            // wood_base or wood_beam
            return (
              <rect
                key={p.id}
                x={cx - pw / 2}
                y={cy - ph / 2}
                width={pw}
                height={ph}
                rx="3"
                fill="#C98948"
                stroke="#7E491B"
                strokeWidth="1.3"
              />
            );
          })}
      </svg>

      {/* Bottom accent stripe */}
      <div
        className="absolute bottom-0 inset-x-0 h-1"
        style={{ backgroundColor: stage.cardAccent }}
      />
    </div>
  );
}
