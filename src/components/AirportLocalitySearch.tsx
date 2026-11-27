'use client';

import { useState, useRef, useEffect } from 'react';
import { MapPin, Plane, X } from 'lucide-react';

interface ZoneLite {
  id: string;
  name: string;
  localities: string[];
}

interface Option {
  zoneId: string; // 'AIRPORT' for the airport itself, otherwise the zone's id
  zoneName: string;
  locality: string;
}

export const AIRPORT_ZONE_ID = 'AIRPORT';

export default function AirportLocalitySearch({
  label,
  zones,
  value,
  onChange,
  placeholder,
  airportLabel = 'Airport',
  mode = 'ANY',
  theme = 'light',
}: {
  label?: string;
  zones: ZoneLite[];
  value: string;
  onChange: (locality: string, zoneId: string) => void;
  placeholder?: string;
  airportLabel?: string;
  mode?: 'ANY' | 'AIRPORT_ONLY' | 'LOCALITY_ONLY';
  theme?: 'light' | 'dark';
}) {
  const [query, setQuery] = useState(value);
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const localityOptions: Option[] = zones.flatMap((z) => z.localities.map((l) => ({ zoneId: z.id, zoneName: z.name, locality: l })));
  const airportOption: Option = { zoneId: AIRPORT_ZONE_ID, zoneName: 'Airport', locality: airportLabel };

  const allOptions: Option[] =
    mode === 'AIRPORT_ONLY' ? [airportOption] :
    mode === 'LOCALITY_ONLY' ? localityOptions :
    [airportOption, ...localityOptions];

  const filtered = query.trim()
    ? allOptions.filter((o) => o.locality.toLowerCase().includes(query.trim().toLowerCase()))
    : allOptions;

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        // If the user typed/deleted without picking a fresh option, snap the
        // visible text back to the last committed selection (or blank it out
        // if nothing was ever committed) instead of leaving stray free text.
        setQuery(value);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [value]);

  const handleClear = () => {
    setQuery('');
    onChange('', '');
    setIsOpen(true);
  };

  const dark = theme === 'dark';

  return (
    <div
      className={`border transition-all rounded-2xl p-3.5 flex flex-col relative group ${
        dark
          ? 'bg-[#170501]/80 border-[#C89D5C]/30 hover:border-[#DFB574]/70 focus-within:border-[#DFB574] focus-within:ring-2 focus-within:ring-[#DFB574]/20'
          : 'bg-[#FEFBF8] border-[#E7DFD5] hover:border-[#C89D5C] focus-within:border-[#C89D5C] focus-within:ring-2 focus-within:ring-[#C89D5C]/20 shadow-xs'
      }`}
      ref={wrapperRef}
    >
      {label && (
        <label className={`text-[10px] mb-1.5 font-bold uppercase tracking-[0.2em] select-none ${dark ? 'text-[#DFB574]/85' : 'text-[#8C6D53]'}`}>
          {label}
        </label>
      )}
      <div className={`flex items-center gap-2.5 relative ${dark ? 'text-[#FAF6F0]' : 'text-[#250903]'}`}>
        <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
          dark
            ? 'bg-[#2B0E07] border-[#C89D5C]/35 text-[#DFB574]'
            : 'bg-[#FAF6F0] border-[#E7DFD5] text-[#C89D5C] group-focus-within:border-[#C89D5C]/70 group-focus-within:bg-[#551A0C]/5'
        }`}>
          {value === airportLabel ? <Plane size={15} /> : <MapPin size={15} />}
        </div>
        <input
          type="text"
          value={query}
          onChange={(e) => {
            const next = e.target.value;
            setQuery(next);
            setIsOpen(true);
            if (next === '' && value !== '') {
              onChange('', '');
            }
          }}
          onFocus={() => setIsOpen(true)}
          placeholder={placeholder || 'Search airport or your area...'}
          className={`w-full bg-transparent text-sm font-bold outline-none min-w-0 ${
            dark ? 'text-[#FAF6F0] placeholder-[#FAF6F0]/40' : 'text-[#250903] placeholder-[#8C6D53]/50'
          }`}
        />
        {query && (
          <button
            type="button"
            onClick={handleClear}
            className={`shrink-0 transition-colors p-1 cursor-pointer ${dark ? 'text-[#C89D5C] hover:text-[#DFB574]' : 'text-[#8C6D53]/60 hover:text-[#551A0C]'}`}
            aria-label="Clear"
          >
            <X size={15} />
          </button>
        )}
      </div>

      {isOpen && filtered.length > 0 && (
        <div className={`absolute top-full left-0 right-0 mt-2 border rounded-2xl shadow-2xl z-50 max-h-60 overflow-y-auto custom-scrollbar ${
          dark ? 'bg-[#210A05] border-[#C89D5C]/35' : 'bg-[#FEFBF8] border-[#E7DFD5]'
        }`}>
          {filtered.map((o, idx) => (
            <button
              key={`${o.zoneId}-${idx}`}
              type="button"
              onClick={() => {
                setQuery(o.locality);
                onChange(o.locality, o.zoneId);
                setIsOpen(false);
              }}
              className={`w-full text-left px-4 py-3 border-b last:border-0 flex items-center justify-between gap-3 transition-colors group cursor-pointer ${
                dark ? 'hover:bg-[#2F1108] border-[#C89D5C]/15' : 'hover:bg-[#FAF6F0] border-[#E7DFD5]/40'
              }`}
            >
              <span className={`text-sm font-semibold flex items-center gap-2 ${
                dark ? 'text-[#FAF6F0] group-hover:text-[#DFB574]' : 'text-[#250903] group-hover:text-[#551A0C]'
              }`}>
                {o.zoneId === AIRPORT_ZONE_ID && <Plane size={14} className="text-[#C89D5C] shrink-0" />}
                {o.locality}
              </span>
              <span className={`text-[9px] font-mono uppercase shrink-0 ${dark ? 'text-[#C89D5C]' : 'text-[#7A6A65]'}`}>{o.zoneName}</span>
            </button>
          ))}
        </div>
      )}

      {isOpen && filtered.length === 0 && (
        <div className={`absolute top-full left-0 right-0 mt-2 border rounded-2xl shadow-xl z-50 p-4 text-xs font-editorial italic ${
          dark ? 'bg-[#210A05] border-[#C89D5C]/35 text-[#FAF6F0]/75' : 'bg-[#FEFBF8] border-[#E7DFD5] text-[#551A0C]/80'
        }`}>
          No matching serviceable area. Airport transfers are only available to/from the zones we cover.
        </div>
      )}
    </div>
  );
}
