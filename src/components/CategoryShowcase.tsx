'use client';

/**
 * "The Garage": vehicle categories as tall panels. Desktop: an accordion where the active
 * panel swings open (auto-advances, pauses on hover/focus). Mobile: swipeable cards.
 * All numbers come from the real fleet (counts, starting price, seat range, model names).
 */

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Mountain, CarFront, Car, Crown, Bus, Users, Gauge, Armchair } from 'lucide-react';
import FloatingBackdrop from '@/components/FloatingBackdrop';
import AutoCarousel from '@/components/AutoCarousel';
import { getCarDisplay } from '@/lib/utils';
import { toCutoutUrl } from '@/lib/cutoutUrl';
import { getCarPricing, inr } from '@/components/VehicleCard';

type Meta = { icon: React.ComponentType<{ size?: number; className?: string }>; tagline: string };

// Marketing copy per known category (matched by keyword); unknown categories fall back to DEFAULT_META.
const META: [RegExp, Meta][] = [
  [/suv|4x4/i, { icon: Mountain, tagline: 'Commanding presence for desert highways and ghat roads.' }],
  [/sedan/i, { icon: CarFront, tagline: 'Refined comfort for the city and the long highway.' }],
  [/hatch/i, { icon: Car, tagline: 'Nimble, easy to park and light on fuel for city days.' }],
  [/luxury|premium/i, { icon: Crown, tagline: 'Arrive in a statement. Chauffeur-grade comfort.' }],
  [/tempo|traveller|urbania|van/i, { icon: Bus, tagline: 'Room for the whole group, with space for the luggage.' }],
  [/innova|mpv|muv/i, { icon: Users, tagline: 'The family favourite: spacious, steady, built for distance.' }],
];
const DEFAULT_META: Meta = { icon: Car, tagline: 'Hand-picked, vetted vehicles ready on the ground.' };

const metaFor = (cat: string) => META.find(([re]) => re.test(cat))?.[1] ?? DEFAULT_META;
const cleanName = (cat: string) => cat.replace(/\bClass\b/gi, '').trim();

interface Group {
  key: string;
  name: string;
  count: number;
  from: number;
  seats: string;
  lead: any;
  models: string[];
  href: string;
  Icon: Meta['icon'];
  tagline: string;
}

function buildGroups(cars: any[]): Group[] {
  const map = new Map<string, any[]>();
  for (const c of cars) {
    if (!c.category) continue;
    map.set(c.category, [...(map.get(c.category) || []), c]);
  }
  return [...map.entries()]
    .map(([cat, list]) => {
      const prices = list.map((c) => getCarPricing(c).startingPrice).filter((n) => n > 0);
      const seats = list.map((c) => c.seatingCapacity).filter(Boolean) as number[];
      const lead = list.find((c) => c.image && c.availability !== false) || list.find((c) => c.image) || list[0];
      const selfDrive = list.some((c) => c.serviceTypes?.includes('SELF_DRIVE'));
      const names = [...new Set(list.map((c) => getCarDisplay(c).full))].slice(0, 4);
      const meta = metaFor(cat);
      return {
        key: cat,
        name: cleanName(cat),
        count: list.length,
        from: prices.length ? Math.min(...prices) : 0,
        seats: seats.length ? (Math.min(...seats) === Math.max(...seats) ? `${seats[0]}` : `${Math.min(...seats)}-${Math.max(...seats)}`) : '5',
        lead,
        models: names,
        href: selfDrive ? `/self-drive?category=${encodeURIComponent(cat)}` : '/taxi',
        Icon: meta.icon,
        tagline: meta.tagline,
      };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);
}

/** Dark luxury studio stage with transparent cutout car image. */
function Stage({ g, className = '' }: { g: Group; className?: string }) {
  const d = getCarDisplay(g.lead);
  return (
    <div className={`relative overflow-hidden rounded-[22px] bg-[radial-gradient(ellipse_at_50%_42%,#3E170D_0%,#220B05_56%,#110401_100%)] ring-1 ring-[#C89D5C]/35 ${className}`}>
      <span aria-hidden className="absolute left-1/2 top-[46%] h-[240px] w-[240px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(223,181,116,0.28)_0%,rgba(200,157,92,0.08)_58%,transparent_74%)]" />
      <span aria-hidden className="absolute left-1/2 top-[46%] h-[300px] w-[300px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-[#C89D5C]/35 animate-[spin_50s_linear_infinite] motion-reduce:animate-none" />
      <span aria-hidden className="absolute bottom-5 left-1/2 h-3 w-[55%] -translate-x-1/2 rounded-[50%] bg-black/75 blur-md" />
      {g.lead?.image && (
        <Image
          src={toCutoutUrl(g.lead.image)}
          alt={d.full}
          fill
          sizes="(max-width: 1024px) 85vw, 540px"
          className="scale-[1.3] object-contain px-4 pt-4 pb-9 drop-shadow-[0_14px_20px_rgba(0,0,0,0.75)] transition-transform duration-700 group-hover/panel:scale-[1.38]"
          unoptimized
        />
      )}
      <span className="absolute bottom-3 left-3 rounded-full border border-[#C89D5C]/45 bg-[#120401]/85 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-[#DFB574] backdrop-blur-xs">
        {d.full}
      </span>
    </div>
  );
}

function Stat({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  return (
    <div className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.06] px-3.5 py-2.5">
      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#DFB574] text-[#551A0C]">{icon}</span>
      <span>
        <span className="block font-heading text-base font-black leading-none text-white">{value}</span>
        <span className="mt-0.5 block text-[9px] font-bold uppercase tracking-widest text-[#DFB574]/80">{label}</span>
      </span>
    </div>
  );
}

export default function CategoryShowcase({ cars = [] }: { cars?: any[] }) {
  const groups = useMemo(() => buildGroups(cars), [cars]);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  // gentle auto-advance (desktop panels), pauses on interaction, skipped for reduced motion
  useEffect(() => {
    if (paused || groups.length < 2) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setActive((a) => (a + 1) % groups.length), 5500);
    return () => clearInterval(t);
  }, [paused, groups.length]);

  if (groups.length === 0) return null;

  return (
    <section id="categories" className="relative isolate overflow-hidden border-t border-[#C89D5C]/20 bg-[#170501] py-24 text-white">
      <FloatingBackdrop tone="dark" variant="a" road={false} subtle />
      <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_20%_0%,rgba(120,37,17,0.55),transparent_55%),radial-gradient(ellipse_at_90%_100%,rgba(200,157,92,0.14),transparent_55%)]" />

      <div className="container relative z-10 mx-auto px-4">
        {/* Heading */}
        <div className="mb-12 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <div className="mb-3 flex items-center gap-3">
              <span className="h-px w-8 bg-[#C89D5C]" />
              <span className="text-xs font-bold uppercase tracking-[0.25em] text-[#C89D5C]">The Garage</span>
            </div>
            <h2 className="font-heading text-4xl font-black uppercase leading-[0.95] tracking-tight md:text-6xl">
              Choose your <span className="font-editorial font-normal italic text-[#DFB574]">ride</span>
            </h2>
            <p className="mt-3 max-w-xl font-editorial text-base italic text-white/70 md:text-lg">
              Six ways to travel across Rajasthan. Open a category to meet the vehicles inside.
            </p>
          </div>
          <Link href="/self-drive" className="inline-flex items-center gap-2 self-start rounded-full border border-[#C89D5C]/50 px-5 py-3 text-[11px] font-bold uppercase tracking-widest text-[#DFB574] transition-colors hover:bg-[#DFB574] hover:text-[#551A0C] md:self-auto">
            Full fleet <ArrowUpRight size={14} />
          </Link>
        </div>

        {/* Desktop: expanding panels */}
        <div
          className="hidden h-[560px] gap-3 lg:flex"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocusCapture={() => setPaused(true)}
          onBlurCapture={() => setPaused(false)}
        >
          {groups.map((g, i) => {
            const on = i === active;
            const num = String(i + 1).padStart(2, '0');
            return (
              <article
                key={g.key}
                tabIndex={0}
                aria-label={`${g.name}, ${g.count} vehicles`}
                aria-expanded={on}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onClick={() => setActive(i)}
                className={`group/panel relative min-w-0 cursor-pointer overflow-hidden rounded-[28px] border bg-gradient-to-b from-[#2E0F07] via-[#240C06] to-[#170501] outline-none transition-[flex,border-color,box-shadow] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:ring-2 focus-visible:ring-[#DFB574] ${on
                  ? 'flex-[4.6] border-[#C89D5C]/70 shadow-[0_30px_80px_-20px_rgba(200,157,92,0.35)]'
                  : 'flex-[1] border-[#551A0C]/70 hover:border-[#C89D5C]/40'
                  }`}
              >
                {/* ghost number */}
                <span aria-hidden className={`pointer-events-none absolute -right-2 -top-6 select-none font-heading text-[150px] font-black leading-none text-transparent transition-opacity duration-700 [-webkit-text-stroke:1px_rgba(223,181,116,0.28)] ${on ? 'opacity-100' : 'opacity-0'}`}>
                  {num}
                </span>
                <span aria-hidden className={`absolute inset-0 bg-[radial-gradient(ellipse_at_30%_0%,rgba(223,181,116,0.18),transparent_60%)] transition-opacity duration-700 ${on ? 'opacity-100' : 'opacity-0'}`} />

                {/* collapsed rail */}
                <div className={`absolute inset-0 flex flex-col items-center justify-between py-7 transition-opacity duration-500 ${on ? 'pointer-events-none opacity-0' : 'opacity-100 delay-200'}`}>
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#DFB574]/15 text-[#DFB574] ring-1 ring-[#DFB574]/30"><g.Icon size={20} /></span>
                  <span className="font-heading text-2xl font-black uppercase tracking-wider text-white/90 [text-orientation:mixed] [writing-mode:vertical-rl] rotate-180">{g.name}</span>
                  <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold text-[#DFB574]">{g.count}</span>
                </div>

                {/* expanded content (fixed width so text doesn't reflow while flex animates) */}
                <div className={`absolute inset-y-0 left-0 flex w-[560px] flex-col p-7 transition-all duration-700 ${on ? 'translate-x-0 opacity-100 delay-200' : 'pointer-events-none -translate-x-6 opacity-0'}`}>
                  <div className="mb-1 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.25em] text-[#C89D5C]">
                    <g.Icon size={14} /> Category {num} / {String(groups.length).padStart(2, '0')}
                  </div>
                  <h3 className="font-heading text-5xl font-black uppercase leading-none tracking-tight text-white">{g.name}</h3>
                  <p className="mt-2 max-w-sm text-sm text-white/65">{g.tagline}</p>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <Stat icon={<CarFront size={15} />} value={`${g.count}`} label={g.count === 1 ? 'Vehicle' : 'Vehicles'} />
                    {g.from > 0 && <Stat icon={<Gauge size={15} />} value={inr(g.from)} label="From / day" />}
                    <Stat icon={<Armchair size={15} />} value={g.seats} label="Seats" />
                  </div>

                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {g.models.map((m) => (
                      <span key={m} className="rounded-full border border-[#C89D5C]/30 bg-[#551A0C]/40 px-2.5 py-1 text-[10px] font-semibold text-[#F3E3C4]">{m}</span>
                    ))}
                  </div>

                  <div className="relative mt-auto pt-5">
                    <Stage g={g} className="h-[250px]" />
                    <Link
                      href={g.href}
                      className="group/cta absolute right-5 top-0 flex h-14 w-14 items-center justify-center rounded-full bg-[#DFB574] text-[#551A0C] shadow-[0_10px_30px_-6px_rgba(223,181,116,0.7)] ring-4 ring-[#240C06] transition-transform hover:scale-110"
                      aria-label={`Browse ${g.name}`}
                      tabIndex={on ? 0 : -1}
                    >
                      <ArrowRight className="transition-transform group-hover/cta:-rotate-45" />
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* Progress dots (desktop) */}
        <div className="mt-6 hidden justify-center gap-2 lg:flex" role="tablist" aria-label="Categories">
          {groups.map((g, i) => (
            <button
              key={g.key}
              role="tab"
              aria-selected={i === active}
              aria-label={g.name}
              onClick={() => setActive(i)}
              className={`h-1.5 cursor-pointer rounded-full transition-all duration-500 ${i === active ? 'w-10 bg-[#DFB574]' : 'w-2 bg-white/25 hover:bg-white/50'}`}
            />
          ))}
        </div>

        {/* Mobile / tablet: swipeable cards */}
        <div className="lg:hidden">
          <AutoCarousel dark arrows={false} slideClassName="basis-[86%] sm:basis-[60%]">
            {groups.map((g, i) => (
              <article key={g.key} className="relative overflow-hidden rounded-[26px] border border-[#C89D5C]/40 bg-gradient-to-b from-[#2E0F07] to-[#170501] p-5 sm:w-[60%]">
                <span aria-hidden className="pointer-events-none absolute -right-1 -top-4 select-none font-heading text-[110px] font-black leading-none text-transparent [-webkit-text-stroke:1px_rgba(223,181,116,0.25)]">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <div className="relative">
                  <div className="mb-1 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.25em] text-[#C89D5C]"><g.Icon size={14} /> {g.count} {g.count === 1 ? 'vehicle' : 'vehicles'}</div>
                  <h3 className="font-heading text-3xl font-black uppercase leading-none text-white">{g.name}</h3>
                  <p className="mt-2 text-xs text-white/65">{g.tagline}</p>
                  <Stage g={g} className="mt-4 h-[170px]" />
                  <div className="mt-4 flex items-center justify-between">
                    <div>
                      {g.from > 0 && (<><span className="block text-[9px] font-bold uppercase tracking-widest text-[#DFB574]/80">From / day</span><span className="font-heading text-xl font-black text-white">{inr(g.from)}</span></>)}
                    </div>
                    <Link href={g.href} className="flex items-center gap-2 rounded-full bg-[#DFB574] px-4 py-2.5 text-[11px] font-bold uppercase tracking-widest text-[#551A0C]">
                      Browse <ArrowRight size={14} />
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </AutoCarousel>
        </div>
      </div>
    </section>
  );
}
