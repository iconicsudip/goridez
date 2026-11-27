'use client';

/**
 * Themed home-page spotlights, one per vehicle-category type, each with its own layout + mood:
 *  - SUV            -> "Desert Runners"   (sand/dune scene, staggered rail)
 *  - Luxury         -> "Chauffeur Lounge" (dark gold feature banner)
 *  - Hatchback/Sedan-> "City Hoppers"     (bento grid with price stickers)
 * Everything is driven by the real fleet; a spotlight is skipped if it has no matching cars.
 */

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Fuel, Settings2, Users, Mountain, Crown, Building2, Check, KeyRound, UserRound, MapPin, ShieldCheck } from 'lucide-react';
import FloatingBackdrop from '@/components/FloatingBackdrop';
import AutoCarousel from '@/components/AutoCarousel';
import { getCarDisplay, getCarSlug } from '@/lib/utils';
import { toCutoutUrl } from '@/lib/cutoutUrl';
import { getCarPricing, getCarPerks, inr } from '@/components/VehicleCard';

interface SpotlightCar {
  id: string;
  make: string;
  model: string;
  image?: string | null;
  category?: string | null;
  availability?: boolean;
  seatingCapacity?: number | null;
  fuelType?: string | null;
  transmission?: string | null;
  features?: string[];
  serviceTypes?: string[];
  city?: { name?: string | null } | null;
  [key: string]: unknown;
}

type Car = SpotlightCar;

const FALLBACK = 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=1000&q=80';
const href = (c: Car) => `/cars/${getCarSlug(c)}`;
const price = (c: Car) => getCarPricing(c).startingPrice;
const cat = (c: Car) => (c.category || '').toLowerCase();
const isAvail = (c: Car) => c.availability !== false;
const byAvail = (a: Car, b: Car) => Number(isAvail(b)) - Number(isAvail(a));

const perksOf = (c: Car) => getCarPerks(c, getCarPricing(c).refPkg);

function Avail({ car, className = '' }: { car: Car; className?: string }) {
  const ok = isAvail(car);
  return (
    <span className={`flex items-center gap-1.5 rounded-full bg-white/85 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider ${ok ? 'text-emerald-800' : 'text-amber-800'} ${className}`}>
      <span className="relative flex h-1.5 w-1.5">
        {ok && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500/70 motion-reduce:animate-none" />}
        <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${ok ? 'bg-emerald-600' : 'bg-amber-600'}`} />
      </span>
      {ok ? 'Available' : 'Booked out'}
    </span>
  );
}

/** Car photo on a dark studio stage using sharp white-background cutout. */
function Pic({ car, className = '', scale = 'scale-[1.15]', bare = false, imgClass = '' }: { car: Car; className?: string; scale?: string; bare?: boolean; imgClass?: string }) {
  return (
    <div className={`relative overflow-hidden ${bare ? '' : 'bg-[radial-gradient(ellipse_at_50%_42%,#3E170D_0%,#220B05_56%,#110401_100%)] ring-1 ring-[#C89D5C]/30'} ${className}`}>
      <Image
        src={toCutoutUrl(car.image || FALLBACK)}
        alt={getCarDisplay(car).full}
        fill
        sizes="(max-width: 768px) 80vw, 33vw"
        className={`object-contain p-3 drop-shadow-[0_14px_18px_rgba(0,0,0,0.75)] transition-transform duration-700 group-hover:scale-110 ${scale} ${imgClass}`}
        unoptimized
      />
    </div>
  );
}

function Header({ kicker, title, em, sub, dark, link, icon }: { kicker: string; title: string; em: string; sub: string; dark?: boolean; link: string; icon: React.ReactNode }) {
  return (
    <div className="mb-10 flex flex-col justify-between gap-5 md:flex-row md:items-end">
      <div>
        <div className="mb-3 flex items-center gap-3">
          <span className="h-px w-8 bg-[#C89D5C]" />
          <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.25em] text-[#C89D5C]">{icon} {kicker}</span>
        </div>
        <h2 className={`font-heading text-4xl font-black uppercase leading-[0.95] tracking-tight md:text-6xl ${dark ? 'text-white' : 'text-[#250903]'}`}>
          {title} <span className={`font-editorial font-normal italic ${dark ? 'text-[#DFB574]' : 'text-[#551A0C]'}`}>{em}</span>
        </h2>
        <p className={`mt-3 max-w-xl font-editorial text-base italic md:text-lg ${dark ? 'text-white/70' : 'text-[#551A0C]/80'}`}>{sub}</p>
      </div>
      <Link href={link} className={`inline-flex items-center gap-2 self-start rounded-full border px-5 py-3 text-[11px] font-bold uppercase tracking-widest transition-colors md:self-auto ${dark ? 'border-[#C89D5C]/50 text-[#DFB574] hover:bg-[#DFB574] hover:text-[#551A0C]' : 'border-[#C89D5C]/60 text-[#551A0C] hover:bg-[#551A0C] hover:text-[#DFB574]'}`}>
        See all <ArrowUpRight size={14} />
      </Link>
    </div>
  );
}

/* ───────────── 1. SUV: Desert Runners ───────────── */
function DesertRunners({ cars }: { cars: Car[] }) {
  return (
    <section className="relative isolate overflow-hidden border-t border-[#E7DFD5] bg-gradient-to-b from-[#FBF3E4] via-[#F3E2C2] to-[#E8CFA3] py-24">
      <FloatingBackdrop tone="light" variant="c" road={false} subtle />
      {/* sun + dunes */}
      <span aria-hidden className="absolute right-[8%] top-12 -z-10 h-44 w-44 rounded-full bg-[radial-gradient(circle,#FFE2A8_0%,#F4C06A_55%,transparent_70%)] opacity-80 blur-[2px] animate-float-slow motion-reduce:animate-none" />
      <svg aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-[220px] w-full" viewBox="0 0 1440 220" preserveAspectRatio="none">
        <path d="M0 150 C 240 70, 420 190, 700 120 S 1160 60, 1440 140 L1440 220 L0 220Z" fill="#D9B27A" fillOpacity="0.55" />
        <path d="M0 185 C 300 120, 560 215, 860 160 S 1240 130, 1440 185 L1440 220 L0 220Z" fill="#B98443" fillOpacity="0.45" />
      </svg>

      <div className="container relative z-10 mx-auto px-4">
        <Header kicker="SUV Spotlight" title="Desert" em="runners" sub={`${cars.length} SUVs built for ghat roads, lake circuits and the long way to Jaisalmer.`} link="/self-drive?category=SUV" icon={<Mountain size={14} />} />

        <div className="pb-6">
          <AutoCarousel slideClassName="basis-[82%] sm:basis-1/2 lg:basis-[31%]">
            {cars.map((c, i) => {
              const d = getCarDisplay(c);
              return (
                <Link
                  key={c.id}
                  href={href(c)}
                  className={`group relative block ${i % 2 ? 'lg:mt-10' : ''}`}
                >
                  <div className="relative rounded-[28px] border border-[#C89D5C]/35 bg-gradient-to-b from-[#2A0E07] via-[#1F0904] to-[#140502] p-3.5 shadow-[0_24px_54px_-20px_rgba(20,5,2,0.6)] transition-all duration-500 group-hover:-translate-y-2 group-hover:border-[#DFB574]/75 group-hover:shadow-[0_34px_64px_-18px_rgba(20,5,2,0.75)]">
                    <Pic car={c} className="h-[195px] rounded-[20px]" />
                    <span className="absolute left-6 top-6 rounded-full border border-[#C89D5C]/50 bg-[#120401]/85 px-3 py-1 text-[9px] font-bold uppercase tracking-widest text-[#DFB574]">{String(i + 1).padStart(2, '0')}</span>
                    <Avail car={c} className="absolute right-6 top-6 !bg-[#120401]/85 !text-emerald-400 ring-1 ring-emerald-400/30" />
                    <div className="px-2 pb-1 pt-4">
                      <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#C89D5C]">{d.brand || 'SUV'}</div>
                      <div className="flex items-end justify-between gap-3">
                        <h3 className="font-heading text-xl font-extrabold leading-tight text-white transition-colors group-hover:text-[#DFB574]">{d.name}</h3>
                        <span className="shrink-0 text-right"><span className="block text-[9px] font-bold uppercase tracking-widest text-white/50">From</span><span className="font-heading text-lg font-black text-[#DFB574]">{inr(price(c))}</span></span>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] font-semibold text-[#FAF6F0]/90">
                        <span className="flex items-center gap-1 rounded-full border border-[#C89D5C]/20 bg-[#140502]/80 px-2.5 py-1"><Users size={11} className="text-[#C89D5C]" /> {c.seatingCapacity || 5}</span>
                        <span className="flex items-center gap-1 rounded-full border border-[#C89D5C]/20 bg-[#140502]/80 px-2.5 py-1"><Fuel size={11} className="text-[#C89D5C]" /> {c.fuelType || 'Diesel'}</span>
                        <span className="flex items-center gap-1 rounded-full border border-[#C89D5C]/20 bg-[#140502]/80 px-2.5 py-1"><Settings2 size={11} className="text-[#C89D5C]" /> {(c.transmission || 'Manual').replace(' Gearbox', '')}</span>
                      </div>
                      {perksOf(c).length > 0 && (
                        <ul className="mt-3 space-y-1.5 border-t border-dashed border-[#C89D5C]/25 pt-3">
                          {perksOf(c).map((pk, k) => (
                            <li key={k} className="flex items-center gap-2 text-[11px] font-medium text-[#FAF6F0]/80">
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2B0E07] text-[#DFB574] ring-1 ring-[#C89D5C]/30">{pk.icon}</span>
                              {pk.text}
                            </li>
                          ))}
                        </ul>
                      )}
                      {(c.features || []).length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {(c.features as string[]).slice(0, 3).map((f) => (
                            <span key={f} className="rounded-full border border-[#C89D5C]/25 bg-[#2B0E07]/75 px-2.5 py-0.5 text-[9px] font-semibold text-[#DFB574]/90">{f}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </Link>
              );
            })}
          </AutoCarousel>
        </div>
      </div>
    </section>
  );
}

/* ───────────── 2. Luxury: Chauffeur Lounge (medallion + boarding pass) ───────────── */
const RING_TEXT = 'UNIFORMED CHAUFFEUR  ✦  SANITISED CABIN  ✦  DOOR TO DOOR  ✦  ARRIVE IN A STATEMENT  ✦  ';

function ChauffeurLounge({ cars }: { cars: Car[] }) {
  const [idx, setIdx] = useState(0);
  const [hover, setHover] = useState(false);

  // cycle through luxury cars when there is more than one
  useEffect(() => {
    if (cars.length < 2 || hover) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % cars.length), 4500);
    return () => clearInterval(t);
  }, [cars.length, hover]);

  const car = cars[idx];
  const d = getCarDisplay(car);
  const word = (d.brand || 'Luxury').split(/[\s-]/)[0];

  return (
    <section className="relative isolate overflow-hidden border-t border-[#C89D5C]/20 bg-[#0B0200] py-24 text-white">
      <FloatingBackdrop tone="dark" variant="b" road={false} subtle />
      <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_72%_50%,rgba(200,157,92,0.28),transparent_55%),radial-gradient(ellipse_at_0%_100%,rgba(120,37,17,0.5),transparent_50%)]" />
      {/* giant ghost word */}
      <span aria-hidden className="pointer-events-none absolute -left-4 top-1/2 -z-10 -translate-y-1/2 select-none whitespace-nowrap font-heading text-[26vw] font-black uppercase leading-none tracking-tighter text-transparent [-webkit-text-stroke:1px_rgba(223,181,116,0.12)]">
        {word}
      </span>

      <div className="container relative z-10 mx-auto px-4">
        <div className="grid items-center gap-14 lg:grid-cols-[1.05fr_1fr]">
          {/* Left: copy + boarding pass */}
          <div>
            <div className="mb-4 flex items-center gap-3">
              <span className="h-px w-8 bg-[#C89D5C]" />
              <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.25em] text-[#C89D5C]"><Crown size={14} /> Luxury spotlight</span>
            </div>
            <h2 className="font-heading text-5xl font-black uppercase leading-[0.9] tracking-tight md:text-7xl">
              The chauffeur
              <span className="block font-editorial text-6xl font-normal normal-case italic text-[#DFB574] md:text-8xl">lounge</span>
            </h2>
            <p className="mt-5 max-w-md font-editorial text-lg italic text-white/70">
              Step in, settle back, and let a uniformed chauffeur handle the rest.
            </p>

            {/* boarding-pass ticket */}
            <Link
              href={href(car)}
              className="group relative mt-9 block max-w-xl"
              onMouseEnter={() => setHover(true)}
              onMouseLeave={() => setHover(false)}
            >
              <div className="relative flex overflow-hidden rounded-3xl bg-gradient-to-br from-[#F6E6C4] via-[#E9CE98] to-[#C89D5C] text-[#250903] shadow-[0_30px_70px_-25px_rgba(223,181,116,0.55)] transition-transform duration-500 group-hover:-translate-y-1.5">
                {/* notches */}
                <span aria-hidden className="absolute -top-3 left-[68%] h-6 w-6 rounded-full bg-[#0B0200]" />
                <span aria-hidden className="absolute -bottom-3 left-[68%] h-6 w-6 rounded-full bg-[#0B0200]" />
                <div className="flex-1 p-6">
                  <div className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#551A0C]/70">{d.brand || 'Luxury'}</div>
                  <div className="font-heading text-3xl font-black uppercase leading-none tracking-tight md:text-4xl">{d.name}</div>
                  <div className="mt-5 grid grid-cols-3 gap-3">
                    {[['Seats', `${car.seatingCapacity || 4}`], ['Fuel', car.fuelType || 'Diesel'], ['Drive', (car.transmission || 'Automatic').replace(' Gearbox', '')]].map(([k, v]) => (
                      <div key={k}>
                        <div className="text-[9px] font-bold uppercase tracking-widest text-[#551A0C]/60">{k}</div>
                        <div className="font-heading text-sm font-black capitalize">{v}</div>
                      </div>
                    ))}
                  </div>
                  {perksOf(car).length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-dashed border-[#551A0C]/30 pt-3 text-[11px] font-semibold text-[#551A0C]">
                      {perksOf(car).map((pk, k) => (<span key={k} className="flex items-center gap-1.5">{pk.icon} {pk.text}</span>))}
                    </div>
                  )}
                </div>
                <div className="flex w-[32%] flex-col items-center justify-center border-l-2 border-dashed border-[#551A0C]/35 bg-[#551A0C] p-4 text-center text-[#DFB574]">
                  <span className="text-[9px] font-bold uppercase tracking-widest opacity-80">From</span>
                  <span className="font-heading text-2xl font-black leading-none text-white">{inr(price(car))}</span>
                  <span className="mt-3 flex items-center gap-1 rounded-full bg-[#DFB574] px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-[#551A0C] transition-transform group-hover:translate-x-0.5">Reserve <ArrowRight size={12} /></span>
                </div>
              </div>
            </Link>

            {cars.length > 1 && (
              <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Luxury vehicles">
                {cars.map((c, i) => (
                  <button
                    key={c.id}
                    role="tab"
                    aria-selected={i === idx}
                    onClick={() => setIdx(i)}
                    className={`cursor-pointer rounded-full border px-4 py-2 text-[11px] font-bold uppercase tracking-widest transition-all ${i === idx ? 'border-[#DFB574] bg-[#DFB574] text-[#551A0C]' : 'border-[#C89D5C]/40 text-[#DFB574] hover:border-[#DFB574]'}`}
                  >
                    {getCarDisplay(c).name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: medallion */}
          <div className="relative mx-auto aspect-square w-full max-w-[540px]">
            {/* rotating text ring */}
            <svg aria-hidden viewBox="0 0 200 200" className="absolute inset-0 h-full w-full animate-[spin_46s_linear_infinite] motion-reduce:animate-none">
              <defs><path id="lounge-ring" d="M100,100 m-90,0 a90,90 0 1,1 180,0 a90,90 0 1,1 -180,0" /></defs>
              <text fill="#DFB574" fontSize="8.2" fontWeight="700" letterSpacing="1.2">
                <textPath href="#lounge-ring" textLength="560" lengthAdjust="spacing">{RING_TEXT}</textPath>
              </text>
            </svg>
            {/* orbiting gold bead */}
            <span aria-hidden className="absolute inset-0 animate-[spin_14s_linear_infinite] motion-reduce:animate-none">
              <span className="absolute left-1/2 top-[1.5%] h-3.5 w-3.5 -translate-x-1/2 rounded-full bg-[#DFB574] shadow-[0_0_24px_6px_rgba(223,181,116,0.7)]" />
            </span>
            {/* gold ring + inner dark disc */}
            <div className="absolute inset-[11%] rounded-full bg-gradient-to-br from-[#F6E6C4] via-[#C89D5C] to-[#551A0C] p-[3px] shadow-[0_0_80px_-10px_rgba(223,181,116,0.55)]">
              <div className="relative h-full w-full overflow-hidden rounded-full bg-[radial-gradient(circle_at_50%_42%,#3E170D_0%,#220B05_56%,#100301_100%)]">
                <span aria-hidden className="absolute inset-[9%] rounded-full border border-dashed border-[#C89D5C]/40" />
                {cars.map((c, i) => (
                  <Image
                    key={c.id}
                    src={toCutoutUrl(c.image || FALLBACK)}
                    alt={i === idx ? getCarDisplay(c).full : ''}
                    fill
                    sizes="(max-width: 1024px) 80vw, 480px"
                    className={`scale-[1.45] object-contain p-8 drop-shadow-[0_18px_24px_rgba(0,0,0,0.8)] transition-all duration-1000 ${i === idx ? 'opacity-100' : 'opacity-0'}`}
                    unoptimized
                  />
                ))}
                <span aria-hidden className="absolute bottom-[17%] left-1/2 h-4 w-[52%] -translate-x-1/2 rounded-[50%] bg-black/75 blur-md" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ───────────── 3. Hatchback / Sedan: City Hoppers ───────────── */
function CityHoppers({ cars }: { cars: Car[] }) {
  const tiles = cars.slice(0, 6);
  const count = tiles.length;

  // Balanced 6-column layout with zero orphan cards or cramped mini-tiles:
  // 5 cars -> 2 wide featured cards on top + 3 balanced cards below
  // 4 cars -> 2 x 2 grid; 3 or 6 cars -> 3-column grid
  const getSpanClass = (idx: number) => {
    if (count === 5) return idx < 2 ? 'md:col-span-3' : 'md:col-span-2';
    if (count === 4) return 'md:col-span-3';
    return 'md:col-span-2';
  };
  const isWideCard = (idx: number) => count === 4 || (count === 5 && idx < 2);

  return (
    <section className="relative isolate overflow-hidden border-t border-[#E7DFD5] bg-gradient-to-b from-[#FAF6F0] via-[#F6EFE4] to-[#EFE5D5] py-24">
      <FloatingBackdrop tone="light" variant="a" road={false} subtle />
      <div className="container relative z-10 mx-auto px-4">
        <Header
          kicker="Hatchback & Sedan"
          title="City"
          em="hoppers"
          sub="Easy to park, light on fuel, quick through Udaipur's old-town lanes."
          link="/self-drive?category=Hatchback"
          icon={<Building2 size={14} />}
        />

        <div className="grid grid-cols-1 gap-6 md:grid-cols-6">
          {tiles.map((c, i) => {
            const d = getCarDisplay(c);
            const wide = isWideCard(i);
            const perks = perksOf(c);
            const features = (c.features || []).filter(Boolean);
            const maxFeat = wide ? 4 : 3;
            const categoryTag = c.category ? String(c.category).replace(/\bClass\b/gi, '').trim() : 'City Car';
            const services = c.serviceTypes?.length ? c.serviceTypes : ['SELF_DRIVE'];
            const hasSelfDrive = services.includes('SELF_DRIVE');
            const hasDriver = services.some((t) => t !== 'SELF_DRIVE');
            const cityName = c.city?.name ? `${c.city.name} Hub` : null;

            return (
              <Link
                key={c.id}
                href={href(c)}
                className={`group relative flex flex-col overflow-hidden rounded-[26px] border border-[#C89D5C]/35 bg-gradient-to-b from-[#2B0F08] via-[#210A05] to-[#140502] shadow-[0_24px_54px_-22px_rgba(20,5,2,0.6)] transition-all duration-500 hover:-translate-y-1.5 hover:border-[#DFB574]/80 hover:shadow-[0_34px_66px_-18px_rgba(20,5,2,0.78)] ${getSpanClass(i)}`}
              >
                {/* Top dark studio vehicle stage — cutout car on deep obsidian/espresso backdrop */}
                <div className="p-3 pb-0">
                  <div
                    className={`relative overflow-hidden rounded-[20px] bg-[radial-gradient(ellipse_at_50%_42%,#3F170D_0%,#220B05_58%,#110401_100%)] ring-1 ring-[#C89D5C]/30 ${wide ? 'h-[240px] sm:h-[265px]' : 'h-[215px] sm:h-[230px]'
                      }`}
                  >
                    {/* Subtle golden studio halo, rotating hairline ring & floor shadow */}
                    <span
                      aria-hidden
                      className="pointer-events-none absolute left-1/2 top-[46%] h-[76%] w-[68%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(223,181,116,0.28)_0%,rgba(200,157,92,0.08)_56%,transparent_74%)] transition-transform duration-700 group-hover:scale-115"
                    />
                    <span
                      aria-hidden
                      className="pointer-events-none absolute left-1/2 top-[46%] h-[205px] w-[205px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-[#C89D5C]/30 animate-[spin_50s_linear_infinite] motion-reduce:animate-none"
                    />
                    <span
                      aria-hidden
                      className="pointer-events-none absolute bottom-6 left-1/2 h-4 w-[62%] -translate-x-1/2 rounded-[50%] bg-black/80 blur-md transition-all duration-500 group-hover:w-[54%]"
                    />

                    {/* Large, crisp cutout car photo directly on dark backdrop */}
                    <Image
                      src={toCutoutUrl(c.image || FALLBACK)}
                      alt={d.full}
                      fill
                      sizes={wide ? '(max-width: 768px) 92vw, 46vw' : '(max-width: 768px) 92vw, 30vw'}
                      className={`object-contain px-4 pb-8 pt-7 drop-shadow-[0_16px_22px_rgba(0,0,0,0.8)] transition-transform duration-700 ease-out group-hover:-translate-y-1.5 ${wide ? 'scale-[1.22] group-hover:scale-[1.28]' : 'scale-[1.18] group-hover:scale-[1.25]'
                        }`}
                      unoptimized
                    />

                    {/* Top badges */}
                    <Avail car={c} className="absolute left-3 top-3 z-10 !bg-[#120401]/85 !text-emerald-400 shadow-xs ring-1 ring-emerald-400/30 backdrop-blur-xs" />
                    <span className="absolute right-3 top-3 z-10 rounded-full border border-[#C89D5C]/45 bg-[#120401]/85 px-3 py-1 text-[9px] font-bold uppercase tracking-[0.18em] text-[#DFB574] shadow-xs backdrop-blur-xs">
                      {categoryTag}
                    </span>

                    {/* Bottom service & hub chips */}
                    <div className="absolute bottom-3 left-3 z-10 flex flex-wrap gap-1.5">
                      {hasSelfDrive && (
                        <span className="flex items-center gap-1 rounded-full bg-[#120401]/85 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wide text-[#FAF6F0] ring-1 ring-[#C89D5C]/30 backdrop-blur-xs">
                          <KeyRound size={10} className="text-[#DFB574]" /> Self-drive
                        </span>
                      )}
                      {hasDriver && (
                        <span className="flex items-center gap-1 rounded-full bg-[#120401]/85 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wide text-[#FAF6F0] ring-1 ring-[#C89D5C]/30 backdrop-blur-xs">
                          <UserRound size={10} className="text-[#DFB574]" /> Driver
                        </span>
                      )}
                      {cityName && (
                        <span className="flex items-center gap-1 rounded-full bg-[#120401]/85 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wide text-[#FAF6F0] ring-1 ring-[#C89D5C]/30 backdrop-blur-xs">
                          <MapPin size={10} className="text-[#DFB574]" /> {cityName}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Dark luxury vehicle details body */}
                <div className="flex flex-1 flex-col justify-between p-5 pt-4">
                  <div className="space-y-3.5">
                    {/* Title + aligned tariff */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="mb-1 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.22em] text-[#C89D5C]">
                          <span className="h-px w-4 bg-[#C89D5C] transition-all duration-500 group-hover:w-7" />
                          <span className="truncate">{d.brand || 'City Fleet'}</span>
                        </div>
                        <h3
                          className={`truncate font-heading font-black leading-tight tracking-tight text-white transition-colors group-hover:text-[#DFB574] ${wide ? 'text-2xl' : 'text-xl'
                            }`}
                        >
                          {d.name}
                        </h3>
                      </div>

                      <div className="shrink-0 text-right">
                        <span className="block text-[9px] font-bold uppercase tracking-[0.2em] text-white/50">
                          From
                        </span>
                        <span className="font-heading text-2xl font-black leading-none text-[#DFB574]">
                          {inr(price(c))}
                        </span>
                        <span className="mt-0.5 block text-[10px] italic text-white/50">
                          per 24-hr cycle
                        </span>
                      </div>
                    </div>

                    {/* 3 crisp dark spec pods with gold icon medallions */}
                    <div className="grid grid-cols-3 gap-2">
                      <div className="flex flex-col items-center gap-1 rounded-xl border border-[#C89D5C]/20 bg-[#140502]/85 px-2 py-2.5 text-[11px] font-semibold text-[#FAF6F0]/90">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#2D1008] text-[#DFB574] ring-1 ring-[#C89D5C]/30">
                          <Users size={12} />
                        </span>
                        <span className="truncate">{c.seatingCapacity || 5} Seats</span>
                      </div>
                      <div className="flex flex-col items-center gap-1 rounded-xl border border-[#C89D5C]/20 bg-[#140502]/85 px-2 py-2.5 text-[11px] font-semibold text-[#FAF6F0]/90">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#2D1008] text-[#DFB574] ring-1 ring-[#C89D5C]/30">
                          <Fuel size={12} />
                        </span>
                        <span className="truncate">{c.fuelType || 'Petrol'}</span>
                      </div>
                      <div className="flex flex-col items-center gap-1 rounded-xl border border-[#C89D5C]/20 bg-[#140502]/85 px-2 py-2.5 text-[11px] font-semibold text-[#FAF6F0]/90">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#2D1008] text-[#DFB574] ring-1 ring-[#C89D5C]/30">
                          <Settings2 size={12} />
                        </span>
                        <span className="truncate">{(c.transmission || 'Manual').replace(' Gearbox', '')}</span>
                      </div>
                    </div>

                    {/* Full included perks ledger */}
                    {perks.length > 0 && (
                      <ul className="space-y-1.5 rounded-2xl border border-[#C89D5C]/25 bg-[#140502]/70 px-3.5 py-2.5">
                        {perks.map((pk, k) => (
                          <li key={k} className="flex items-center gap-2 text-[11px] font-medium text-[#FAF6F0]/85">
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2B0E07] text-[#DFB574] ring-1 ring-[#C89D5C]/30">
                              {pk.icon}
                            </span>
                            <span className="truncate">{pk.text}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {/* Feature chips */}
                    {features.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {features.slice(0, maxFeat).map((f) => (
                          <span
                            key={f}
                            className="flex items-center gap-1 rounded-full border border-[#C89D5C]/20 bg-[#2E1109]/80 px-2.5 py-1 text-[10px] font-semibold text-[#DFB574]/95"
                          >
                            <Check size={10} className="text-[#C89D5C]" /> {f}
                          </span>
                        ))}
                        {features.length > maxFeat && (
                          <span className="rounded-full border border-[#C89D5C]/25 bg-[#140502]/70 px-2.5 py-1 text-[10px] font-bold text-[#DFB574]">
                            +{features.length - maxFeat} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Assurance note + luxury gold Reserve CTA footer */}
                  <div className="mt-4 space-y-3 border-t border-dashed border-[#C89D5C]/25 pt-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold text-[#FAF6F0]/65">
                      <span className="flex items-center gap-1">
                        <ShieldCheck size={12} className="text-[#C89D5C]" /> Fully insured &amp; vetted
                      </span>
                      <span className="text-[#DFB574]/90">Instant confirmation</span>
                    </div>

                    <span className="btn-luxury-shine flex w-full items-center justify-between rounded-2xl border border-[#DFB574]/70 bg-gradient-to-r from-[#DFB574] via-[#E8C589] to-[#C89D5C] py-1.5 pl-4 pr-1.5 font-heading text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#240C06] shadow-md transition-all duration-300 group-hover:brightness-105">
                      <span>Reserve Vehicle</span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#240C06] text-[#DFB574] transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-rotate-45">
                        <ArrowRight size={14} />
                      </span>
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default function CategorySpotlights({ cars = [] }: { cars?: Car[] }) {
  const withImg = cars.filter((c) => c.image);
  const suvs = withImg.filter((c) => /suv|4x4/.test(cat(c))).sort(byAvail).slice(0, 8);
  const luxury = withImg.filter((c) => /luxury|premium/.test(cat(c)) || /mercedes|bmw|audi/i.test(c.make || '')).sort(byAvail);
  const city = withImg.filter((c) => /hatch|sedan/.test(cat(c)) && !luxury.includes(c)).sort(byAvail);

  return (
    <>
      {suvs.length >= 2 && <DesertRunners cars={suvs} />}
      {luxury.length >= 1 && <ChauffeurLounge cars={luxury} />}
      {city.length >= 3 && <CityHoppers cars={city} />}
    </>
  );
}
