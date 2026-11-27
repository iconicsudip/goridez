'use client';

/**
 * "Distinguished Patrons" gallery: an auto-playing, centre-weighted carousel of gold-framed prints
 * (the active print straightens and scales up, neighbours tilt back) plus a keyboard-accessible lightbox.
 * Only transform/opacity are animated (no blur / blend) so it stays smooth.
 * Data: HappyCustomer rows { id, imageUrl, name?, location? }; captions render only when they exist.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import Link from 'next/link';
import useEmblaCarousel from 'embla-carousel-react';
import Autoplay from 'embla-carousel-autoplay';
import { ArrowRight, ChevronLeft, ChevronRight, Expand, MapPin, X, Award } from 'lucide-react';
import FloatingBackdrop from '@/components/FloatingBackdrop';

export interface PatronPhoto {
  id: string;
  imageUrl: string;
  name?: string | null;
  location?: string | null;
}

const pad = (n: number) => String(n).padStart(2, '0');

export default function PatronGallery({ customers }: { customers: PatronPhoto[] }) {
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: true, align: 'center', duration: 32 }, [
    Autoplay({ delay: 4200, stopOnInteraction: false, stopOnMouseEnter: true }),
  ]);
  const [selected, setSelected] = useState(0);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const n = customers.length;
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const onSelect = useCallback(() => {
    if (emblaApi) setSelected(emblaApi.selectedScrollSnap());
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    onSelect();
    emblaApi.on('select', onSelect).on('reInit', onSelect);
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      emblaApi.plugins().autoplay?.stop();
    }
  }, [emblaApi, onSelect]);

  // pause autoplay while the lightbox is open
  useEffect(() => {
    const ap = emblaApi?.plugins().autoplay;
    if (!ap) return;
    if (lightbox !== null) ap.stop();
  }, [lightbox, emblaApi]);

  const openLightbox = (i: number, el?: HTMLElement | null) => {
    openerRef.current = el ?? null;
    setLightbox(i);
  };
  const closeLightbox = useCallback(() => {
    setLightbox(null);
    openerRef.current?.focus();
  }, []);
  const step = useCallback((d: number) => setLightbox((i) => (i === null ? i : (i + d + n) % n)), [n]);

  // lightbox: keyboard, scroll lock, focus
  useEffect(() => {
    if (lightbox === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [lightbox, closeLightbox, step]);

  if (n === 0) return null;
  const current = customers[selected] ?? customers[0];

  return (
    <section className="relative isolate mb-28 overflow-hidden py-20">
      <FloatingBackdrop tone="light" variant="c" road={false} subtle />
      <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_50%_0%,rgba(200,157,92,0.14),transparent_60%)]" />
      {/* ghost counter */}
      <span aria-hidden className="pointer-events-none absolute left-1/2 top-24 -z-10 -translate-x-1/2 select-none whitespace-nowrap font-heading text-[22vw] font-black leading-none text-transparent [-webkit-text-stroke:1px_rgba(85,26,12,0.07)]">
        {pad(selected + 1)}
      </span>

      <div className="container relative z-10 mx-auto px-4">
        {/* Heading */}
        <div className="mx-auto mb-14 max-w-2xl text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#D4C3B2] bg-white px-4 py-1.5 shadow-sm">
            <Award size={13} className="text-[#C89D5C]" />
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-[#551A0C]">✦ Patron gallery &amp; moments</span>
          </div>
          <h2 className="font-serif text-4xl font-black uppercase leading-[0.95] tracking-tight text-[#250903] md:text-6xl">
            Distinguished <span className="font-editorial font-normal normal-case italic text-[#551A0C]">Patrons</span>
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-[#6A5749] md:text-base">
            A growing family of discerning voyagers who entrusted their Rajasthan passage to GoRidez.
          </p>
        </div>

        {/* Carousel */}
        <div className="relative">
          <div className="-my-10 overflow-hidden py-10" ref={emblaRef}>
            <div className="flex touch-pan-y">
              {customers.map((c, i) => {
                const active = i === selected;
                const tilt = i % 2 === 0 ? '-rotate-[2.5deg]' : 'rotate-[2.5deg]';
                return (
                  <div key={c.id} className="min-w-0 shrink-0 grow-0 basis-[76%] px-3 sm:basis-[44%] lg:basis-[30%]">
                    <figure
                      className={`relative mx-auto w-full will-change-transform transition-transform duration-700 ease-out ${
                        active ? 'rotate-0 scale-100 opacity-100' : `${tilt} scale-[0.86] opacity-60`
                      }`}
                    >
                      {/* gold-framed print */}
                      <button
                        type="button"
                        onClick={(e) => (active ? openLightbox(i, e.currentTarget) : emblaApi?.scrollTo(i))}
                        aria-label={active ? `Open photo ${i + 1} of ${n} full size` : `Show photo ${i + 1} of ${n}`}
                        className="group relative block w-full cursor-pointer rounded-[22px] bg-gradient-to-br from-[#F6E6C4] via-[#C89D5C] to-[#8A5A1F] p-[3px] shadow-[0_28px_60px_-24px_rgba(85,26,12,0.55)] outline-none focus-visible:ring-2 focus-visible:ring-[#551A0C]"
                      >
                        <span className="block rounded-[19px] bg-[#FFFDFA] p-2.5 pb-3">
                          <span className="relative block aspect-[4/5] w-full overflow-hidden rounded-[12px] bg-[#EBDDC8]">
                            <Image
                              src={c.imageUrl}
                              alt={c.name ? `${c.name}${c.location ? `, ${c.location}` : ''}` : 'Happy GoRidez customer with their car'}
                              fill
                              sizes="(max-width: 640px) 76vw, (max-width: 1024px) 44vw, 30vw"
                              className="object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                              unoptimized
                            />
                            {active && (
                              <span className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-[#551A0C] text-[#DFB574] opacity-0 shadow-lg transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100">
                                <Expand size={15} />
                              </span>
                            )}
                          </span>
                          {(c.name || c.location) && (
                            <span className="mt-3 block px-1.5 text-left">
                              {c.name && <span className="block font-serif text-sm font-bold uppercase tracking-wide text-[#250903]">{c.name}</span>}
                              {c.location && (
                                <span className="mt-0.5 flex items-center gap-1 font-mono text-[11px] uppercase tracking-wider text-[#8C6D53]">
                                  <MapPin size={11} className="text-[#C89D5C]" /> {c.location}
                                </span>
                              )}
                            </span>
                          )}
                        </span>
                      </button>
                    </figure>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="mt-10 flex flex-col items-center gap-6">
          <div className="flex items-center gap-5">
            <button type="button" aria-label="Previous photo" onClick={() => emblaApi?.scrollPrev()} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#C89D5C]/60 bg-white text-[#551A0C] shadow-sm transition-colors hover:bg-[#551A0C] hover:text-[#DFB574]">
              <ChevronLeft size={18} />
            </button>
            <span className="min-w-[88px] text-center font-heading text-sm font-black tracking-widest text-[#551A0C]">
              {pad(selected + 1)} <span className="text-[#C89D5C]">/</span> {pad(n)}
            </span>
            <button type="button" aria-label="Next photo" onClick={() => emblaApi?.scrollNext()} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#C89D5C]/60 bg-white text-[#551A0C] shadow-sm transition-colors hover:bg-[#551A0C] hover:text-[#DFB574]">
              <ChevronRight size={18} />
            </button>
          </div>

          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8C6D53]">{n} patron {n === 1 ? 'moment' : 'moments'} from the road</p>

          <Link href="/self-drive" className="group inline-flex items-center gap-2 rounded-full bg-[#551A0C] px-7 py-3.5 text-[11px] font-bold uppercase tracking-widest text-[#DFB574] shadow-lg transition-transform hover:-translate-y-0.5">
            Plan your own journey <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </div>

      {/* Lightbox (portal to <body> so it isn't trapped under the site header by this section's stacking context) */}
      {mounted && lightbox !== null && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Patron photo viewer"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0B0200]/95 p-4"
          onClick={closeLightbox}
        >
          <button ref={closeRef} type="button" aria-label="Close" onClick={closeLightbox} className="absolute right-4 top-4 flex h-12 w-12 cursor-pointer items-center justify-center rounded-full border border-[#C89D5C]/50 text-[#DFB574] transition-colors hover:bg-[#DFB574] hover:text-[#551A0C]">
            <X size={20} />
          </button>
          {n > 1 && (
            <>
              <button type="button" aria-label="Previous photo" onClick={(e) => { e.stopPropagation(); step(-1); }} className="absolute left-3 top-1/2 flex h-12 w-12 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#C89D5C]/50 text-[#DFB574] transition-colors hover:bg-[#DFB574] hover:text-[#551A0C] sm:left-6">
                <ChevronLeft size={22} />
              </button>
              <button type="button" aria-label="Next photo" onClick={(e) => { e.stopPropagation(); step(1); }} className="absolute right-3 top-1/2 flex h-12 w-12 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#C89D5C]/50 text-[#DFB574] transition-colors hover:bg-[#DFB574] hover:text-[#551A0C] sm:right-6">
                <ChevronRight size={22} />
              </button>
            </>
          )}
          <figure className="flex max-h-full max-w-full flex-col items-center" onClick={(e) => e.stopPropagation()}>
            <div className="relative h-[78vh] w-[min(92vw,640px)] overflow-hidden rounded-2xl ring-2 ring-[#C89D5C]/60">
              <Image
                key={customers[lightbox].id}
                src={customers[lightbox].imageUrl}
                alt={customers[lightbox].name || 'Happy GoRidez customer with their car'}
                fill
                sizes="(max-width: 700px) 92vw, 640px"
                className="object-contain bg-[#120401]"
                unoptimized
              />
            </div>
            <figcaption className="mt-3 text-center text-[#F3E3C4]">
              {(customers[lightbox].name || customers[lightbox].location) && (
                <span className="block font-serif text-sm font-bold uppercase tracking-wide">
                  {[customers[lightbox].name, customers[lightbox].location].filter(Boolean).join(' · ')}
                </span>
              )}
              <span className="mt-1 block font-mono text-[11px] tracking-widest text-[#DFB574]/80">{pad(lightbox + 1)} / {pad(n)}</span>
            </figcaption>
          </figure>
        </div>
      , document.body)}

      {/* keep the featured caption available to assistive tech even though the print shows it visually */}
      <span className="sr-only" aria-live="polite">
        Showing photo {selected + 1} of {n}{current.name ? `: ${current.name}` : ''}
      </span>
    </section>
  );
}
