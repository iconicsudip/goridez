'use client';

import { useState } from 'react';
import Image from 'next/image';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface CarDetailsGalleryProps {
  mainImage: string;
  galleryJson: string;
  alt: string;
}

export default function CarDetailsGallery({ mainImage, galleryJson, alt }: CarDetailsGalleryProps) {
  let images: string[] = [mainImage];
  try {
    if (galleryJson && galleryJson !== '[]') {
      const parsed = JSON.parse(galleryJson);
      if (Array.isArray(parsed) && parsed.length > 0) {
        images = parsed;
      }
    }
  } catch (e) {
    console.error('Failed to parse gallery JSON:', e);
  }

  const [activeIndex, setActiveIndex] = useState(0);

  const handleNext = () => setActiveIndex((prev) => (prev + 1) % images.length);
  const handlePrev = () => setActiveIndex((prev) => (prev - 1 + images.length) % images.length);

  const arrow =
    'absolute top-1/2 z-20 flex h-12 w-12 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#C89D5C]/40 bg-white/85 text-[#551A0C] shadow-md backdrop-blur transition-all hover:scale-105 hover:bg-[#551A0C] hover:text-[#DFB574] active:scale-95';

  return (
    <div>
      {/* Stage: gold halo + platform; photo multiplies into the light backdrop */}
      <div className="group relative isolate h-[320px] overflow-hidden rounded-[32px] bg-[radial-gradient(ellipse_at_50%_38%,#FFFFFF_0%,#F6EEE1_55%,#E9D9C0_100%)] shadow-[0_30px_70px_-30px_rgba(85,26,12,0.45)] ring-1 ring-[#C89D5C]/30 sm:h-[400px] md:h-[500px]">
        <span aria-hidden className="absolute -left-10 -top-10 h-48 w-48 rounded-full bg-[#C89D5C]/25 blur-3xl animate-float-slow motion-reduce:animate-none" />
        <span aria-hidden className="absolute -bottom-12 -right-8 h-56 w-56 rounded-full bg-[#551A0C]/15 blur-3xl animate-float-reverse motion-reduce:animate-none" />
        <span aria-hidden className="absolute left-1/2 top-[46%] h-[360px] w-[360px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(223,181,116,0.40)_0%,rgba(223,181,116,0.10)_60%,transparent_72%)] transition-transform duration-700 group-hover:scale-110 md:h-[460px] md:w-[460px]" />
        <span aria-hidden className="absolute left-1/2 top-[46%] h-[430px] w-[430px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-[#C89D5C]/40 animate-[spin_60s_linear_infinite] motion-reduce:animate-none md:h-[560px] md:w-[560px]" />
        <span aria-hidden className="absolute bottom-10 left-1/2 h-8 w-[70%] -translate-x-1/2 rounded-[50%] bg-gradient-to-b from-[#EBDDC8] to-transparent ring-1 ring-[#C89D5C]/20" />
        <span aria-hidden className="absolute bottom-12 left-1/2 h-4 w-[52%] -translate-x-1/2 rounded-[50%] bg-[#250903]/30 blur-md" />

        {images.map((img, idx) => (
          <Image
            key={img + idx}
            src={img || '/placeholder-car.png'}
            alt={idx === activeIndex ? `${alt} - View ${idx + 1}` : ''}
            fill
            priority={idx === 0}
            sizes="(max-width: 1024px) 100vw, 66vw"
            className={`object-contain px-6 pb-14 pt-8 mix-blend-multiply transition-all duration-700 sm:px-10 ${
              idx === activeIndex ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
            }`}
            unoptimized
          />
        ))}

        {images.length > 1 && (
          <>
            <button onClick={handlePrev} type="button" aria-label="Previous photo" className={`${arrow} left-4 sm:left-6`}><ChevronLeft size={20} /></button>
            <button onClick={handleNext} type="button" aria-label="Next photo" className={`${arrow} right-4 sm:right-6`}><ChevronRight size={20} /></button>
            <span className="absolute bottom-4 right-5 z-20 rounded-full bg-[#551A0C]/90 px-3 py-1 text-[10px] font-bold tracking-widest text-[#DFB574] backdrop-blur">
              {String(activeIndex + 1).padStart(2, '0')} / {String(images.length).padStart(2, '0')}
            </span>
          </>
        )}
      </div>

      {/* Thumbnails: wrap instead of scroll */}
      {images.length > 1 && (
        <div className="mt-4 flex flex-wrap gap-3">
          {images.map((img, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`Show photo ${idx + 1}`}
              aria-current={idx === activeIndex}
              className={`relative isolate h-16 w-24 cursor-pointer overflow-hidden rounded-2xl bg-[radial-gradient(ellipse_at_50%_40%,#FFFFFF_0%,#F0E4D0_100%)] transition-all duration-300 ${
                idx === activeIndex
                  ? '-translate-y-0.5 ring-2 ring-[#C89D5C] shadow-lg'
                  : 'opacity-70 ring-1 ring-[#E7DFD5] hover:opacity-100 hover:ring-[#C89D5C]/60'
              }`}
            >
              <Image src={img} alt={`${alt} thumbnail ${idx + 1}`} fill sizes="96px" className="object-contain p-1 mix-blend-multiply" unoptimized />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
