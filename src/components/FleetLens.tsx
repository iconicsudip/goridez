'use client';

/**
 * "Fleet lens": a 3D cylindrical rotator of the signature glossy pearl-gold oval car bubbles.
 * Bubbles orbit smoothly and continuously around a vertical 3D cylinder axis; hovering eases
 * the nearest car to dead-center, dragging spins the cylinder directly with momentum, and
 * clicking any side bubble, arrow, or pagination dot rotates along the shortest arc.
 *
 * Smoothness: continuous rotation and per-bubble depth shading run via refs in
 * requestAnimationFrame (zero 60fps React re-renders); React state only updates when the
 * front-most active vehicle changes.
 */

import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Fuel, Settings2, Users } from 'lucide-react';
import FloatingBackdrop from '@/components/FloatingBackdrop';
import { getCarDisplay, getCarSlug } from '@/lib/utils';
import { toCutoutUrl } from '@/lib/cutoutUrl';
import { getCarPricing, inr } from '@/components/VehicleCard';

interface FleetCar {
  id: string;
  make: string;
  model: string;
  image?: string | null;
  availability?: boolean;
  category?: string | null;
  seatingCapacity?: number | null;
  fuelType?: string | null;
  transmission?: string | null;
  [key: string]: unknown;
}

type StageStyle = CSSProperties & { '--w': string; '--r': string };

const ASPECT = 0.78; // oval bubble height / width
const TILT_DEG = -6; // subtle tilt so the 3D cylindrical ring depth reads cleanly
const AUTO_DEG_PER_SEC = 11;

function pick(cars: FleetCar[], max = 10): FleetCar[] {
  const withImg = cars.filter((c) => c.image && c.availability !== false);
  const seen = new Set<string>();
  const first: FleetCar[] = [];
  const rest: FleetCar[] = [];
  for (const c of withImg) {
    const k = (c.category || '').toLowerCase();
    if (!seen.has(k)) { seen.add(k); first.push(c); } else rest.push(c);
  }
  return [...first, ...rest].slice(0, max);
}

function normalizeDeg(deg: number): number {
  let d = deg % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

export default function FleetLens({ cars = [] }: { cars?: FleetCar[] }) {
  const items = useMemo(() => pick(cars), [cars]);
  const n = items.length;
  const stepDeg = n > 0 ? 360 / n : 360;

  // Cylinder radius (in bubble widths) so adjacent oval bubbles orbit cleanly without crowding
  const radiusRatio = useMemo(() => {
    if (n <= 1) return 0;
    return Math.max(1.28, 1.18 / (2 * Math.sin(Math.PI / Math.max(n, 3))));
  }, [n]);

  const [active, setActive] = useState(0);
  const activeRef = useRef(0);

  // Refs driving the 60fps 3D cylindrical rotation without triggering React re-renders
  const drumRef = useRef<HTMLDivElement | null>(null);
  const slotRefs = useRef<(HTMLDivElement | null)[]>([]);
  const faceRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const shadeRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const labelRefs = useRef<(HTMLSpanElement | null)[]>([]);

  const angleRef = useRef(0);
  const targetAngleRef = useRef<number | null>(null);
  const holdUntilRef = useRef(0);
  const hoveredRef = useRef(false);
  const reducedMotionRef = useRef(false);

  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startAngle: number;
    lastX: number;
    lastTime: number;
    velocityDegPerSec: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    if (n === 0) return;
    if (activeRef.current >= n) {
      activeRef.current = 0;
      angleRef.current = 0;
      targetAngleRef.current = null;
      setActive(0);
    }
  }, [n]);

  const applyTransforms = useCallback((angle: number) => {
    const drum = drumRef.current;
    if (drum) {
      drum.style.transform = `translate3d(0, 0, calc(var(--r) * -1)) rotateX(${TILT_DEG}deg) rotateY(${angle.toFixed(3)}deg)`;
    }

    for (let i = 0; i < n; i++) {
      const relDeg = normalizeDeg(i * stepDeg + angle);
      const relRad = (relDeg * Math.PI) / 180;
      const cos = Math.cos(relRad); // 1 at front, 0 at cylinder horizon, -1 at back
      const absDeg = Math.abs(relDeg);

      // Crisp at front, softly translucent as orbs sweep around the rear half of the cylinder
      const opacity =
        cos >= 0
          ? 0.56 + 0.44 * Math.pow(cos, 0.75)
          : 0.16 + 0.4 * Math.pow(Math.max(0, 1 + cos), 1.6);

      const face = faceRefs.current[i];
      if (face) {
        face.style.opacity = opacity.toFixed(3);
      }

      const shade = shadeRefs.current[i];
      if (shade) {
        const shadeAlpha = Math.min(0.45, Math.max(0, (1 - cos) * 0.28));
        shade.style.opacity = shadeAlpha.toFixed(3);
      }

      const slot = slotRefs.current[i];
      if (slot) {
        slot.style.pointerEvents = cos > 0.2 ? 'auto' : 'none';
      }

      const label = labelRefs.current[i];
      if (label) {
        let labelOpacity = 0;
        if (absDeg > 14 && absDeg < 82) {
          const fadeIn = Math.min(1, (absDeg - 14) / 16);
          const fadeOut = Math.min(1, (82 - absDeg) / 22);
          labelOpacity = Math.min(fadeIn, fadeOut) * 0.9;
        }
        label.style.opacity = labelOpacity.toFixed(3);
      }
    }

    if (n > 0) {
      const nearestIndex = ((Math.round(-angle / stepDeg) % n) + n) % n;
      if (nearestIndex !== activeRef.current) {
        activeRef.current = nearestIndex;
        setActive(nearestIndex);
      }
    }
  }, [n, stepDeg]);

  useEffect(() => {
    if (n === 0) return;

    const mq = typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    reducedMotionRef.current = !!mq?.matches;
    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
    };
    mq?.addEventListener('change', onMotionChange);

    applyTransforms(angleRef.current);

    if (n < 2) {
      return () => mq?.removeEventListener('change', onMotionChange);
    }

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      if (!dragRef.current?.active) {
        if (targetAngleRef.current !== null) {
          const diff = targetAngleRef.current - angleRef.current;
          if (Math.abs(diff) < 0.05) {
            angleRef.current = targetAngleRef.current;
            if (!hoveredRef.current && now >= holdUntilRef.current) {
              targetAngleRef.current = null;
            }
          } else {
            const factor = 1 - Math.exp(-7.5 * dt);
            angleRef.current += diff * factor;
          }
        } else if (!hoveredRef.current && !reducedMotionRef.current && now >= holdUntilRef.current) {
          angleRef.current -= AUTO_DEG_PER_SEC * dt;
        }

        applyTransforms(angleRef.current);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      mq?.removeEventListener('change', onMotionChange);
    };
  }, [n, applyTransforms]);

  const rotateBySteps = useCallback((deltaSteps: number, holdMs = 2400) => {
    if (n < 2) return;
    const baseAngle = targetAngleRef.current ?? Math.round(angleRef.current / stepDeg) * stepDeg;
    targetAngleRef.current = baseAngle - deltaSteps * stepDeg;
    holdUntilRef.current = performance.now() + holdMs;
  }, [n, stepDeg]);

  const rotateToIndex = useCallback((targetIndex: number, holdMs = 2600) => {
    if (n < 2) return;
    const currentIndex = ((Math.round(-angleRef.current / stepDeg) % n) + n) % n;
    let delta = targetIndex - currentIndex;
    if (delta > n / 2) delta -= n;
    if (delta < -n / 2) delta += n;
    const baseAngle = Math.round(angleRef.current / stepDeg) * stepDeg;
    targetAngleRef.current = baseAngle - delta * stepDeg;
    holdUntilRef.current = performance.now() + holdMs;
  }, [n, stepDeg]);

  if (n === 0) return null;

  const car = items[active] || items[0];
  const d = getCarDisplay(car);
  const { startingPrice } = getCarPricing(car);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (n < 2) return;
    targetAngleRef.current = null;
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startAngle: angleRef.current,
      lastX: e.clientX,
      lastTime: performance.now(),
      velocityDegPerSec: 0,
      moved: false,
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || !drag.active) return;

    const dx = e.clientX - drag.startX;
    if (Math.abs(dx) > 6 && !drag.moved) {
      drag.moved = true;
      try { e.currentTarget.setPointerCapture(drag.pointerId); } catch { }
    }

    const now = performance.now();
    const dt = Math.max(0.008, (now - drag.lastTime) / 1000);
    const sensitivity = Math.max(0.18, Math.min(0.36, 120 / Math.max(320, e.currentTarget.clientWidth)));
    const nextAngle = drag.startAngle + dx * sensitivity;

    drag.velocityDegPerSec = ((e.clientX - drag.lastX) * sensitivity) / dt;
    drag.lastX = e.clientX;
    drag.lastTime = now;

    angleRef.current = nextAngle;
    applyTransforms(nextAngle);
  };

  const onPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || !drag.active) return;

    drag.active = false;
    try { e.currentTarget.releasePointerCapture(drag.pointerId); } catch { }

    if (drag.moved) {
      const projected =
        angleRef.current +
        Math.max(-stepDeg * 1.4, Math.min(stepDeg * 1.4, drag.velocityDegPerSec * 0.16));
      targetAngleRef.current = Math.round(projected / stepDeg) * stepDeg;
      holdUntilRef.current = performance.now() + 2200;
    }

    setTimeout(() => { dragRef.current = null; }, 0);
  };

  const handleMouseEnter = () => {
    hoveredRef.current = true;
    if (!dragRef.current?.active && n >= 2) {
      targetAngleRef.current = Math.round(angleRef.current / stepDeg) * stepDeg;
    }
  };

  const handleMouseLeave = () => {
    hoveredRef.current = false;
    if (!dragRef.current?.active && performance.now() >= holdUntilRef.current) {
      targetAngleRef.current = null;
    }
  };

  return (
    <section className="relative isolate overflow-hidden border-t border-[#C89D5C]/20 bg-gradient-to-b from-[#170502] via-[#1F0904] to-[#120401] pb-16 pt-20 text-white md:pt-24">
      <FloatingBackdrop tone="dark" variant="a" road={false} subtle />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_50%_42%,rgba(200,157,92,0.18)_0%,rgba(85,26,12,0.22)_42%,transparent_72%)]"
      />

      <div className="container relative z-10 mx-auto px-4">
        <div className="mb-2 flex flex-col items-center text-center">
          <span className="mb-3 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.25em] text-[#C89D5C]">
            <span className="h-px w-8 bg-[#C89D5C]" /> Meet the fleet <span className="h-px w-8 bg-[#C89D5C]" />
          </span>
          <h2 className="font-heading text-3xl font-black uppercase leading-[0.95] tracking-tight text-white md:text-5xl">
            Find your <span className="font-editorial font-normal italic text-[#DFB574]">ride</span>
          </h2>
        </div>

        {/* 3D Cylindrical Rotator Stage */}
        <div
          className="relative mx-auto mt-6 w-full max-w-[1200px] select-none outline-none"
          style={{ containerType: 'inline-size' }}
          tabIndex={0}
          role="region"
          aria-roledescription="carousel"
          aria-label="Featured vehicles"
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') { e.preventDefault(); rotateBySteps(1); }
            if (e.key === 'ArrowLeft') { e.preventDefault(); rotateBySteps(-1); }
          }}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
        >
          <div
            className="relative mx-auto cursor-grab touch-pan-y active:cursor-grabbing"
            style={{
              '--w': 'clamp(148px, 24cqw, 265px)',
              '--r': `calc(var(--w) * ${radiusRatio.toFixed(4)})`,
              height: 'calc(var(--w) * 1.28)',
              perspective: 'calc(var(--w) * 5.2)',
              perspectiveOrigin: '50% 46%',
            } as StageStyle}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
          >
            {/* Subtle elliptical orbit ring grounding the 3D cylindrical rotation */}
            <div
              aria-hidden
              className="pointer-events-none absolute left-1/2 bottom-[3%] -translate-x-1/2 rounded-[50%] border border-[#C89D5C]/30 bg-[radial-gradient(ellipse_at_center,rgba(223,181,116,0.16)_0%,rgba(200,157,92,0.05)_48%,transparent_72%)]"
              style={{
                width: 'min(92%, calc(var(--r) * 2.05))',
                height: 'calc(var(--w) * 0.34)',
              }}
            />

            {/* 3D Cylinder Orbit Drum */}
            <div
              ref={drumRef}
              className="absolute inset-0 will-change-transform"
              style={{
                transformStyle: 'preserve-3d',
                transform: `translate3d(0, 0, calc(var(--r) * -1)) rotateX(${TILT_DEG}deg) rotateY(0deg)`,
              }}
            >
              {items.map((c, i) => {
                const dd = getCarDisplay(c);
                const isCenter = i === active;
                const slotDeg = i * stepDeg;

                return (
                  <div
                    key={c.id}
                    ref={(el) => { slotRefs.current[i] = el; }}
                    className="absolute left-1/2 top-[43%]"
                    style={{
                      width: 'var(--w)',
                      height: `calc(var(--w) * ${ASPECT})`,
                      marginLeft: 'calc(var(--w) * -0.5)',
                      marginTop: `calc(var(--w) * ${-ASPECT / 2})`,
                      transform: `rotateY(${slotDeg.toFixed(3)}deg) translateZ(var(--r))`,
                      transformStyle: 'preserve-3d',
                    }}
                  >
                    {/* Dark luxury espresso oval bubble with studio backlight + cutout car */}
                    <span
                      ref={(el) => { faceRefs.current[i] = el; }}
                      className={`relative block h-full w-full overflow-hidden rounded-[50%] bg-[radial-gradient(ellipse_at_50%_46%,#4D1F11_0%,#240C06_56%,#110401_100%)] ring-[3px] transition-[box-shadow,border-color] duration-500 will-change-[opacity] ${
                        isCenter
                          ? 'shadow-[0_28px_64px_-14px_rgba(0,0,0,0.85),0_0_40px_-10px_rgba(223,181,116,0.45)] ring-[#DFB574]'
                          : 'shadow-[0_16px_34px_-12px_rgba(0,0,0,0.7)] ring-[#C89D5C]/50'
                      }`}
                    >
                      {/* Warm studio backlight halo so dark & white cars pop crisply */}
                      <span
                        aria-hidden
                        className="pointer-events-none absolute left-1/2 top-[50%] h-[82%] w-[84%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(246,216,162,0.52)_0%,rgba(200,157,92,0.20)_44%,transparent_76%)]"
                      />
                      <Image
                        src={toCutoutUrl(c.image!)}
                        alt={isCenter ? dd.full : ''}
                        fill
                        sizes="(max-width: 768px) 42vw, 265px"
                        className="pointer-events-none object-contain p-[13%] drop-shadow-[0_0_18px_rgba(235,198,136,0.28)] drop-shadow-[0_14px_18px_rgba(0,0,0,0.85)]"
                        draggable={false}
                        unoptimized
                        priority={i < 3}
                      />
                      <span
                        aria-hidden
                        className="pointer-events-none absolute left-[14%] top-[8%] h-[22%] w-[38%] -rotate-[18deg] rounded-[50%] bg-[radial-gradient(ellipse_at_50%_50%,rgba(223,181,116,0.26),transparent_72%)] blur-[1px]"
                      />
                      <span
                        ref={(el) => { shadeRefs.current[i] = el; }}
                        aria-hidden
                        className="pointer-events-none absolute inset-0 bg-[#070100]"
                        style={{ opacity: 0 }}
                      />

                      {/* Interactive hit overlay */}
                      {isCenter ? (
                        <Link
                          href={`/cars/${getCarSlug(c)}`}
                          draggable={false}
                          aria-label={`View ${dd.full}`}
                          onClick={(e) => { if (dragRef.current?.moved) e.preventDefault(); }}
                          className="absolute inset-0 z-10 rounded-[50%]"
                        />
                      ) : (
                        <button
                          type="button"
                          aria-label={`Rotate to ${dd.full}`}
                          onClick={() => { if (!dragRef.current?.moved) rotateToIndex(i); }}
                          className="absolute inset-0 z-10 cursor-pointer rounded-[50%]"
                        />
                      )}
                    </span>

                    {/* Front-arc neighbor label (hidden on back face) */}
                    <span
                      ref={(el) => { labelRefs.current[i] = el; }}
                      className="pointer-events-none mx-auto mt-3 block max-w-[10em] truncate text-center font-heading text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#DFB574]/85"
                      style={{ backfaceVisibility: 'hidden', opacity: 0 }}
                    >
                      {dd.name}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* arrows */}
          <button
            type="button"
            aria-label="Previous car"
            onClick={() => rotateBySteps(-1)}
            className="absolute left-0 top-[44%] z-20 hidden h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#C89D5C]/50 bg-[#170501]/85 text-[#DFB574] shadow-md backdrop-blur-xs transition-colors hover:bg-[#DFB574] hover:text-[#240C06] md:flex"
          >
            <ArrowLeft size={18} />
          </button>
          <button
            type="button"
            aria-label="Next car"
            onClick={() => rotateBySteps(1)}
            className="absolute right-0 top-[44%] z-20 hidden h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#C89D5C]/50 bg-[#170501]/85 text-[#DFB574] shadow-md backdrop-blur-xs transition-colors hover:bg-[#DFB574] hover:text-[#240C06] md:flex"
          >
            <ArrowRight size={18} />
          </button>
        </div>

        {/* centred car info */}
        <div
          className="mx-auto mt-6 max-w-xl"
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
        >
          <div
            key={car.id}
            className="flex animate-[fadeUp_500ms_ease-out_both] flex-col items-center text-center"
          >
            <span className="text-[11px] font-bold uppercase tracking-[0.3em] text-[#C89D5C]">{d.brand || car.category}</span>
            <h3 className="mt-1 font-heading text-3xl font-black leading-tight tracking-tight text-white md:text-4xl">{d.name}</h3>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold text-[#FAF6F0]/90">
              <span className="flex items-center gap-1.5 rounded-full border border-[#C89D5C]/25 bg-[#240C06]/85 px-3 py-1.5"><Users size={12} className="text-[#DFB574]" /> {car.seatingCapacity || 5} seats</span>
              <span className="flex items-center gap-1.5 rounded-full border border-[#C89D5C]/25 bg-[#240C06]/85 px-3 py-1.5"><Fuel size={12} className="text-[#DFB574]" /> {car.fuelType || 'Petrol'}</span>
              <span className="flex items-center gap-1.5 rounded-full border border-[#C89D5C]/25 bg-[#240C06]/85 px-3 py-1.5"><Settings2 size={12} className="text-[#DFB574]" /> {(car.transmission || 'Manual').replace(' Gearbox', '')}</span>
            </div>
            <div className="mt-5 flex items-center gap-5">
              <div className="text-left">
                <span className="block text-[9px] font-bold uppercase tracking-widest text-[#FAF6F0]/55">From</span>
                <span className="font-heading text-2xl font-black text-[#DFB574]">{inr(startingPrice)}</span>
              </div>
              <Link href={`/cars/${getCarSlug(car)}`} className="btn-luxury-shine flex items-center gap-2 rounded-full border border-[#DFB574]/70 bg-gradient-to-r from-[#DFB574] via-[#E8C589] to-[#C89D5C] px-6 py-3.5 font-heading text-[11px] font-extrabold uppercase tracking-widest text-[#240C06] shadow-lg shadow-black/40 transition-transform hover:scale-105">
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
                  onClick={() => rotateToIndex(i)}
                  className={`h-1.5 cursor-pointer rounded-full transition-all duration-500 ${i === active ? 'w-9 bg-[#DFB574]' : 'w-1.5 bg-white/25 hover:bg-[#C89D5C]'}`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
