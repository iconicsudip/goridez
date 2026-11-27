'use client';

/**
 * Looping, auto-playing carousel (Embla). No scrollbar; drag/swipe, arrows and dots.
 * Pauses on hover, keeps playing after the user interacts, and stays still for reduced motion.
 * Pass one child per slide; control slide width with `slideClassName` (e.g. "basis-[80%] lg:basis-1/3").
 */

import { Children, useCallback, useEffect, useState } from 'react';
import useEmblaCarousel from 'embla-carousel-react';
import Autoplay from 'embla-carousel-autoplay';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function AutoCarousel({
  children,
  slideClassName = 'basis-full',
  delay = 3800,
  dark = false,
  arrows = true,
}: {
  children: React.ReactNode;
  slideClassName?: string;
  delay?: number;
  dark?: boolean;
  arrows?: boolean;
}) {
  const [emblaRef, emblaApi] = useEmblaCarousel({ align: 'start', loop: true, duration: 38 }, [
    Autoplay({ delay, stopOnInteraction: false, stopOnMouseEnter: true }),
  ]);
  const [selected, setSelected] = useState(0);
  const [snaps, setSnaps] = useState<number[]>([]);

  const onSelect = useCallback(() => {
    if (emblaApi) setSelected(emblaApi.selectedScrollSnap());
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    setSnaps(emblaApi.scrollSnapList());
    onSelect();
    emblaApi.on('select', onSelect).on('reInit', () => {
      setSnaps(emblaApi.scrollSnapList());
      onSelect();
    });
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      emblaApi.plugins().autoplay?.stop();
    }
  }, [emblaApi, onSelect]);

  const btn = dark
    ? 'border-[#C89D5C]/50 bg-[#240C06]/80 text-[#DFB574] hover:bg-[#DFB574] hover:text-[#551A0C]'
    : 'border-[#C89D5C]/60 bg-white/80 text-[#551A0C] hover:bg-[#551A0C] hover:text-[#DFB574]';

  return (
    <div className="relative">
      {/* extra vertical room so hover-lift, stagger and shadows aren't clipped */}
      <div className="-my-10 overflow-hidden px-1 py-10" ref={emblaRef}>
        <div className="-ml-6 flex touch-pan-y will-change-transform">
          {Children.map(children, (child, i) => (
            <div key={i} className={`min-w-0 shrink-0 grow-0 pl-6 ${slideClassName}`}>
              {child}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-8 flex items-center justify-center gap-6">
        {arrows && (
          <button type="button" aria-label="Previous" onClick={() => emblaApi?.scrollPrev()} className={`hidden h-11 w-11 cursor-pointer items-center justify-center rounded-full border shadow-sm transition-colors sm:flex ${btn}`}>
            <ChevronLeft size={18} />
          </button>
        )}
        <div className="flex items-center gap-2" role="tablist" aria-label="Slides">
          {snaps.map((_, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={i === selected}
              aria-label={`Go to slide ${i + 1}`}
              onClick={() => emblaApi?.scrollTo(i)}
              className={`h-1.5 cursor-pointer rounded-full transition-all duration-500 ${
                i === selected ? `w-10 ${dark ? 'bg-[#DFB574]' : 'bg-[#551A0C]'}` : `w-2 ${dark ? 'bg-white/25 hover:bg-white/50' : 'bg-[#551A0C]/25 hover:bg-[#551A0C]/50'}`
              }`}
            />
          ))}
        </div>
        {arrows && (
          <button type="button" aria-label="Next" onClick={() => emblaApi?.scrollNext()} className={`hidden h-11 w-11 cursor-pointer items-center justify-center rounded-full border shadow-sm transition-colors sm:flex ${btn}`}>
            <ChevronRight size={18} />
          </button>
        )}
      </div>
    </div>
  );
}
