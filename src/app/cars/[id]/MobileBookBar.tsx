'use client';

import { ArrowRight } from 'lucide-react';
import { getCarDisplay } from '@/lib/utils';
import { getCarPricing, inr } from '@/components/VehicleCard';

/** Phone-only sticky bar: starting price + a button that jumps to the booking card. */
export default function MobileBookBar({ car }: { car: any }) {
  const { startingPrice } = getCarPricing(car);
  const name = getCarDisplay(car).full;
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#C89D5C]/40 bg-[#FEFBF8]/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-10px_30px_-12px_rgba(42,14,7,0.35)] backdrop-blur lg:hidden">
      <div className="mx-auto flex max-w-xl items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="truncate text-[10px] font-bold uppercase tracking-widest text-[#8C6D53]">{name}</div>
          <div className="font-heading text-xl font-black leading-tight text-[#250903]">
            {inr(startingPrice)} <span className="text-[11px] font-medium italic text-[#551A0C]/70">onwards</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => document.getElementById('booking')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          className="flex shrink-0 cursor-pointer items-center gap-2 rounded-2xl bg-gradient-to-r from-[#551A0C] to-[#6B2210] px-5 py-3 text-[11px] font-bold uppercase tracking-widest text-[#DFB574] shadow-lg"
        >
          Book <ArrowRight size={14} />
        </button>
      </div>
    </div>
  );
}
