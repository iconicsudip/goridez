'use client';

/**
 * "Fleet lens": a row of oval bubbles where the centred car is large and the neighbours shrink
 * away (fisheye feel). Drag / swipe, arrow keys, click a bubble to bring it to the centre, and a
 * gentle auto-advance. The centred car gets an info panel underneath.
 *
 * Smoothness: only transform + opacity animate; no backdrop-blur; sizes are container-relative
 * (cqw) so layout needs no JS measuring.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Fuel, Settings2, Users } from 'lucide-react';
import FloatingBackdrop from '@/components/FloatingBackdrop';
import { getCarDisplay, getCarSlug } from '@/lib/utils';
import { getCarPricing, inr } from '@/components/VehicleCard';

type Car = any;

// bubble scale and centre distance (in bubble widths) by |distance from centre|
const SCALE = [1, 0.7, 0.5, 0.36];
const DIST = [0, 0.96, 1.68, 2.22];
const GAP_OFFSCREEN = 2.55;
const ASPECT = 0.78; // bubble height / width

function pick(cars: Car[], max = 10): Car[] {
  const withImg = cars.filter((c) => c.image && c.availability !== false);
  const seen = new Set<string>();
  const first: Car[] = [];
  const rest: Car[] = [];
  for (const c of withImg) {
    const k = (c.category || '').toLowerCase();
    if (!seen.has(k)) { seen.add(k); first.push(c); } else rest.push(c);
  }
  return [...first, ...rest].slice(0, max);
}

export default function FleetLens({ cars = [] }: { cars?: Car[] }) {
  const items = useMemo(() => pick(cars), [cars]);
  const n = items.length;
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [drag, setDrag] = useState(0);
  const start = useRef<{ x: number; moved: boolean } | null>(null);

  useEffect(() => {
    if (paused || n < 2) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setActive((a) => (a + 1) % n), 3400);
    return () => clearInterval(t);
  }, [paused, n]);

  if (n === 0) return null;

  const go = (d: number) => setActive((a) => (a + d + n) % n);
  const car = items[active];
  const d = getCarDisplay(car);
  const { startingPrice } = getCarPricing(car);

  const onPointerDown = (e: React.PointerEvent) => {
    start.current = { x: e.clientX, moved: false };
    setPaused(true);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!start.current) return;
    const dx = e.clientX - start.current.x;
    if (Math.abs(dx) > 6) start.current.moved = true;
    setDrag(dx);
  };
  const onPointerUp = () => {
    if (!start.current) return;
    const dx = drag;
    if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
    setDrag(0);
    // let the click handler see `moved` first, then clear
    setTimeout(() => { start.current = null; }, 0);
    setPaused(false);
  };

  return (
    <section className="relative isolate overflow-hidden bg-gradient-to-b from-[#FFFBF3] via-[#FAF6F0] to-[#F3EBDD] pb-16 pt-20 md:pt-24">
      <FloatingBackdrop tone="light" variant="a" road={false} subtle />

      <div className="container relative z-10 mx-auto px-4">
        <div className="mb-2 flex flex-col items-center text-center">
          <span className="mb-3 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.25em] text-[#C89D5C]">
            <span className="h-px w-8 bg-[#C89D5C]" /> Meet the fleet <span className="h-px w-8 bg-[#C89D5C]" />
          </span>
          <h2 className="font-heading text-3xl font-black uppercase leading-[0.95] tracking-tight text-[#250903] md:text-5xl">
            Find your <span className="font-editorial font-normal italic text-[#551A0C]">ride</span>
          </h2>
        </div>

        {/* lens */}
        <div
          className="relative mx-auto mt-6 w-full max-w-[1200px] select-none outline-none"
          style={{ containerType: 'inline-size' }}
          tabIndex={0}
          role="region"
          aria-roledescription="carousel"
          aria-label="Featured vehicles"
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
            if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
          }}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => { setPaused(false); setDrag(0); start.current = null; }}
        >
          <div
            className="relative mx-auto touch-pan-y"
            style={{ ['--w' as any]: 'min(270px, 26cqw)', height: 'calc(var(--w) * 1.06)' }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <div
              className="absolute inset-0 will-change-transform"
              style={{ transform: `translate3d(${drag * 0.5}px,0,0)`, transition: drag ? 'none' : 'transform 600ms cubic-bezier(0.22,1,0.36,1)' }}
            >
              {items.map((c, i) => {
                // signed circular distance from the active item
                let r = i - active;
                if (r > n / 2) r -= n;
                if (r < -n / 2) r += n;
                const a = Math.abs(r);
                const visible = a <= 3;
                const sgn = r < 0 ? -1 : 1;
                const dist = a <= 3 ? DIST[a] : GAP_OFFSCREEN;
                const scale = a <= 3 ? SCALE[a] : 0.25;
                const dd = getCarDisplay(c);
                const isCenter = r === 0;

                const body = (
                  <>
                    {/* glossy oval bubble */}
                    <span
                      className={`relative block h-full w-full overflow-hidden rounded-[50%] bg-[radial-gradient(ellipse_at_50%_38%,#FFFFFF_0%,#F6EEE1_58%,#E8D6B6_100%)] ring-[3px] transition-shadow duration-500 ${
                        isCenter ? 'shadow-[0_28px_60px_-18px_rgba(85,26,12,0.55)] ring-[#C89D5C]' : 'shadow-[0_14px_30px_-14px_rgba(85,26,12,0.4)] ring-[#C89D5C]/45'
                      }`}
                    >
                      <Image
                        src={c.image}
                        alt={isCenter ? dd.full : ''}
                        fill
                        sizes="(max-width: 768px) 40vw, 270px"
                        className="scale-[1.3] object-contain p-[3%] mix-blend-multiply"
                        unoptimized
                        priority={i < 3}
                      />
                      <span aria-hidden className="absolute left-[14%] top-[8%] h-[22%] w-[38%] -rotate-[18deg] rounded-[50%] bg-white/55 blur-[1px]" />
                      {!isCenter && <span aria-hidden className="absolute inset-0 bg-[#551A0C]/[0.07]" />}
                    </span>
                    {a > 0 && a <= 2 && (
                      <span className="mx-auto mt-3 block max-w-[10em] truncate text-center font-heading text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#551A0C]/80">
                        {dd.name}
                      </span>
                    )}
                  </>
                );

                const common = {
                  className: `absolute left-1/2 top-[44%] block ${visible ? '' : 'pointer-events-none'}`,
                  style: {
                    width: 'var(--w)',
                    height: `calc(var(--w) * ${ASPECT})`,
                    marginLeft: 'calc(var(--w) * -0.5)',
                    marginTop: `calc(var(--w) * ${-ASPECT / 2})`,
                    transform: `translate3d(calc(var(--w) * ${(sgn * dist).toFixed(3)}), 0, 0) scale(${scale})`,
                    opacity: visible ? (a === 0 ? 1 : a === 1 ? 0.95 : a === 2 ? 0.8 : 0.55) : 0,
                    zIndex: 10 - a,
                    transition: drag ? 'opacity 400ms' : 'transform 650ms cubic-bezier(0.22,1,0.36,1), opacity 500ms',
                    willChange: 'transform, opacity',
                  } as React.CSSProperties,
                };

                return isCenter ? (
                  <Link
                    key={c.id}
                    href={`/cars/${getCarSlug(c)}`}
                    draggable={false}
                    aria-label={`View ${dd.full}`}
                    onClick={(e) => { if (start.current?.moved) e.preventDefault(); }}
                    {...common}
                  >
                    {body}
                  </Link>
                ) : (
                  <button
                    key={c.id}
                    type="button"
                    tabIndex={visible ? 0 : -1}
                    aria-label={`Show ${dd.full}`}
                    onClick={() => { if (!start.current?.moved) setActive(i); }}
                    {...common}
                  >
                    {body}
                  </button>
                );
              })}
            </div>
          </div>

          {/* arrows */}
          <button type="button" aria-label="Previous car" onClick={() => go(-1)} className="absolute left-0 top-[32%] z-20 hidden h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#C89D5C]/60 bg-white/90 text-[#551A0C] shadow-sm transition-colors hover:bg-[#551A0C] hover:text-[#DFB574] md:flex">
            <ArrowLeft size={18} />
          </button>
          <button type="button" aria-label="Next car" onClick={() => go(1)} className="absolute right-0 top-[32%] z-20 hidden h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#C89D5C]/60 bg-white/90 text-[#551A0C] shadow-sm transition-colors hover:bg-[#551A0C] hover:text-[#DFB574] md:flex">
            <ArrowRight size={18} />
          </button>
        </div>

        {/* centred car info */}
        <div key={car.id} className="mx-auto mt-8 flex max-w-xl animate-[fadeUp_500ms_ease-out_both] flex-col items-center text-center">
          <span className="text-[11px] font-bold uppercase tracking-[0.3em] text-[#C89D5C]">{d.brand || car.category}</span>
          <h3 className="mt-1 font-heading text-3xl font-black leading-tight tracking-tight text-[#250903] md:text-4xl">{d.name}</h3>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold text-[#551A0C]">
            <span className="flex items-center gap-1.5 rounded-full bg-[#F3EBE1] px-3 py-1.5"><Users size={12} /> {car.seatingCapacity || 5} seats</span>
            <span className="flex items-center gap-1.5 rounded-full bg-[#F3EBE1] px-3 py-1.5"><Fuel size={12} /> {car.fuelType || 'Petrol'}</span>
            <span className="flex items-center gap-1.5 rounded-full bg-[#F3EBE1] px-3 py-1.5"><Settings2 size={12} /> {(car.transmission || 'Manual').replace(' Gearbox', '')}</span>
          </div>
          <div className="mt-5 flex items-center gap-5">
            <div className="text-left">
              <span className="block text-[9px] font-bold uppercase tracking-widest text-[#8C6D53]">From</span>
              <span className="font-heading text-2xl font-black text-[#551A0C]">{inr(startingPrice)}</span>
            </div>
            <Link href={`/cars/${getCarSlug(car)}`} className="flex items-center gap-2 rounded-full bg-[#551A0C] px-6 py-3.5 text-[11px] font-bold uppercase tracking-widest text-[#DFB574] shadow-lg shadow-[#551A0C]/25 transition-transform hover:scale-105">
              Reserve <ArrowRight size={14} />
            </Link>
          </div>

          <div className="mt-7 flex items-center gap-2" role="tablist" aria-label="Vehicles">
            {items.map((c, i) => (
              <button
                key={c.id}
                role="tab"
                aria-selected={i === active}
                aria-label={getCarDisplay(c).full}
                onClick={() => setActive(i)}
                className={`h-1.5 cursor-pointer rounded-full transition-all duration-500 ${i === active ? 'w-9 bg-[#551A0C]' : 'w-1.5 bg-[#551A0C]/25 hover:bg-[#551A0C]/50'}`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
