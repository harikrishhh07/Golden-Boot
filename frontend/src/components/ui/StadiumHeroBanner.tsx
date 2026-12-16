import type { ReactNode } from 'react';

interface StadiumHeroBannerProps {
  eyebrow: string;
  title: string;
  description: string;
  imageAlt?: string;
  rightSlot?: ReactNode;
}

/**
 * Shared floodlit stadium hero banner matching the Golden Boots Pitch Edition shell.
 */
export function StadiumHeroBanner({
  eyebrow,
  title,
  description,
  imageAlt = 'Floodlit Golden Boots football pitch',
  rightSlot,
}: StadiumHeroBannerProps) {
  return (
    <section className="relative overflow-hidden rounded-xl border border-outline-variant bg-surface-container-low">
      <img
        src="/images/pitch-hero.jpg"
        alt={imageAlt}
        width={1600}
        height={900}
        fetchPriority="high"
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="relative flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-surface via-surface/90 to-surface/40 p-6">
        <div className="flex max-w-xl flex-col gap-1">
          <span className="font-label text-[11px] font-medium uppercase tracking-wider text-primary">
            {eyebrow}
          </span>
          <h2 className="font-headline text-[28px] font-bold leading-9 tracking-tight text-on-surface">
            {title}
          </h2>
          <p className="text-sm leading-relaxed text-on-surface-variant">{description}</p>
        </div>
        {rightSlot !== undefined ? <div className="shrink-0">{rightSlot}</div> : null}
      </div>
    </section>
  );
}
