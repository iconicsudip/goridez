'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useBookingStore } from '@/store/useBookingStore';
import { ArrowDownUp, MapPin, Calendar, Briefcase, Loader2, Map as MapIcon, SlidersHorizontal, X, Navigation, Check, Fuel, Users, Settings2, ShieldCheck, Sparkles, ArrowRight, Gauge, ChevronRight, Info, Clock, Award, CheckCircle2, Shield } from 'lucide-react';
import dynamic from 'next/dynamic';

const RouteMap = dynamic(() => import('@/components/RouteMap'), { ssr: false, loading: () => <div className="w-full h-64 bg-gray-100 rounded-2xl animate-pulse flex items-center justify-center text-gray-400 font-mono text-[10px] uppercase tracking-widest">Loading Map...</div> });
import { DateTimePicker, DateTimeRangePicker } from '@/components/DateTimePicker';
import Image from 'next/image';
import Link from 'next/link';
import LocationAutocomplete from '@/components/LocationAutocomplete';
import CarImageSlider from '@/components/CarImageSlider';
import AirportLocalitySearch, { AIRPORT_ZONE_ID } from '@/components/AirportLocalitySearch';
import { calculateRoute, resolveLocationData, getFallbackDistanceKm, OSMLocation } from '@/lib/osm';
import { getCarSlug, getCarDisplay } from '@/lib/utils';
import { VehicleStage } from '@/components/VehicleCard';
import { ROUNDTRIP_PACKAGES } from '../../../taxiData';

function normalizeVehicleCategory(raw: string): string {
  const c = (raw || '').trim().toLowerCase();
  if (c.includes('innova') || c.includes('crysta')) return 'crysta';
  if (c.includes('luxury')) return 'luxury';
  if (c.includes('suv')) return 'suv';
  if (c.includes('sedan')) return 'sedan';
  return c;
}

const NIGHT_START_HOUR = 22;
const NIGHT_END_HOUR = 6;
function isNightTime(date: Date) {
  const h = date.getHours();
  return h >= NIGHT_START_HOUR || h < NIGHT_END_HOUR;
}

const UDAIPUR_CITY: OSMLocation = {
  place_id: -2,
  display_name: 'Udaipur, Rajasthan, India',
  lat: '24.5854',
  lon: '73.7125',
  type: 'city'
};

const mapToRouteLocation = (loc: OSMLocation) => ({
  lat: parseFloat(loc.lat) || 0,
  lon: parseFloat(loc.lon) || 0,
  name: loc.display_name
});

export default function TaxiClient({ initialCars, initialCities, taxiSettings, airportZones = [], airportName = 'the Airport', siteSettings }: { initialCars: any[], initialCities: any[], taxiSettings: any[], airportZones?: any[], airportName?: string, siteSettings?: any }) {
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { session, updateSession, addToCart } = useBookingStore();

  const [bookingMode, setBookingMode] = useState<'ROUND_TRIP' | 'AIRPORT_TRANSFER'>('ROUND_TRIP');
  const [selectedRtPackage, setSelectedRtPackage] = useState<string>('300-km');
  const [isRouteConfigOpen, setIsRouteConfigOpen] = useState(false);

  // Prevent background scrolling while the mobile route configurator drawer is open
  useEffect(() => {
    document.body.style.overflow = isRouteConfigOpen ? 'hidden' : 'unset';
    return () => { document.body.style.overflow = 'unset'; };
  }, [isRouteConfigOpen]);

  const exclusionsList = useMemo(() => {
    if (siteSettings?.taxiExclusions) {
      return siteSettings.taxiExclusions.split('\n').map((item: string) => item.trim()).filter(Boolean);
    }
    return [
      "Toll Tax and Parking charges are not included in the above fare.",
      "State Tax (if applicable crossing borders) is extra.",
      "Any extra km or hours driven beyond the package limit will be charged additionally."
    ];
  }, [siteSettings]);

  const termsList = useMemo(() => {
    if (siteSettings?.taxiTerms) {
      return siteSettings.taxiTerms.split('\n').map((item: string) => item.trim()).filter(Boolean);
    }
    return [
      "A/C will be switched off in hilly areas.",
      "Night allowance applies if the driver drives between 10 PM and 6 AM.",
      "Kilometers are calculated from garage to garage."
    ];
  }, [siteSettings]);

  // Locations
  const [pickupLocation, setPickupLocation] = useState<{ name: string, data?: OSMLocation }>({ name: 'Udaipur, Rajasthan', data: UDAIPUR_CITY });
  const [dropoffLocation, setDropoffLocation] = useState<{ name: string, data?: OSMLocation }>({ name: '' });
  const [destLocations, setDestLocations] = useState<{ name: string, data?: OSMLocation }[]>([{ name: '' }]);

  const [atPickup, setAtPickup] = useState<{ name: string, zoneId: string }>({ name: '', zoneId: '' });
  const [atDrop, setAtDrop] = useState<{ name: string, zoneId: string }>({ name: '', zoneId: '' });

  const atPickupIsAirport = atPickup.zoneId === AIRPORT_ZONE_ID;
  const atDropIsAirport = atDrop.zoneId === AIRPORT_ZONE_ID;
  // Exactly one side must be the airport — the other resolves to a serviceable zone.
  const atDirectionValid = !!atPickup.zoneId && !!atDrop.zoneId && (atPickupIsAirport !== atDropIsAirport);
  const atZoneId = atDirectionValid ? (atPickupIsAirport ? atDrop.zoneId : atPickup.zoneId) : '';

  const atZone = airportZones.find(z => z.id === atZoneId) || null;

  // Filter cars by booking mode
  const modeFilteredCars = useMemo(() => {
    if (bookingMode === 'AIRPORT_TRANSFER') {
      return initialCars.filter((c: any) => c.serviceTypes?.includes('AIRPORT_TRANSFER'));
    }
    return initialCars.filter((c: any) => c.serviceTypes?.includes('TAXI'));
  }, [bookingMode, initialCars]);

  const [currentPage, setCurrentPage] = useState(1);
  const CARS_PER_PAGE = 5;

  const totalPages = Math.ceil(modeFilteredCars.length / CARS_PER_PAGE);
  const paginatedCars = modeFilteredCars.slice((currentPage - 1) * CARS_PER_PAGE, currentPage * CARS_PER_PAGE);

  const [carPackages, setCarPackages] = useState<Record<string, string>>({});

  // Reset to page 1 whenever booking mode or filtered cars list changes
  useEffect(() => {
    setCurrentPage(1);
  }, [bookingMode, modeFilteredCars.length]);

  // Distance calculations
  const [calculatedDistance, setCalculatedDistance] = useState<number>(0);
  const [calculatedDuration, setCalculatedDuration] = useState<number>(0); // in seconds
  const [routeGeometry, setRouteGeometry] = useState<any>(null);
  const [isCalculating, setIsCalculating] = useState(false);

  useEffect(() => {
    let active = true;
    const fetchRoute = async () => {
      if (bookingMode === 'ROUND_TRIP') {
        setIsCalculating(true);
        let totalKm = 0;
        let totalDur = 0;
        let currentLoc = UDAIPUR_CITY;
        let allCoordinates: [number, number][] = [];

        // Auto-resolve missing coordinates for destination names
        const resolvedDests = await Promise.all(
          destLocations.map(async (dest) => {
            if (dest.data) return dest;
            if (!dest.name.trim()) return dest;
            const resolvedData = await resolveLocationData(dest.name);
            return { ...dest, data: resolvedData || undefined };
          })
        );

        const validDests = resolvedDests.filter(d => d.name.trim() && d.data);

        let oneWayDur = 0;

        for (const dest of validDests) {
          const route = await calculateRoute(currentLoc.lon, currentLoc.lat, dest.data!.lon, dest.data!.lat);
          const distanceKm = route ? Math.ceil(route.distance / 1000) : getFallbackDistanceKm(currentLoc, dest.data!);
          const durationSec = route ? route.duration : Math.round((distanceKm / 45) * 3600);

          totalKm += distanceKm;
          oneWayDur += durationSec;
          if (route?.geometry?.coordinates) {
            allCoordinates = [...allCoordinates, ...route.geometry.coordinates];
          }
          currentLoc = dest.data!;
        }

        // Return trip back to Udaipur
        if (validDests.length > 0) {
          const returnRoute = await calculateRoute(currentLoc.lon, currentLoc.lat, UDAIPUR_CITY.lon, UDAIPUR_CITY.lat);
          const returnKm = returnRoute ? Math.ceil(returnRoute.distance / 1000) : getFallbackDistanceKm(currentLoc, UDAIPUR_CITY);

          totalKm += returnKm;
          if (returnRoute?.geometry?.coordinates) {
            allCoordinates = [...allCoordinates, ...returnRoute.geometry.coordinates];
          }
        }

        if (active) {
          setCalculatedDistance(Math.ceil(totalKm / 2)); // Return one-way base KM
          setCalculatedDuration(oneWayDur); // One-way drive time
          if (allCoordinates.length > 0) {
            setRouteGeometry({
              type: 'LineString',
              coordinates: allCoordinates
            });
          } else {
            setRouteGeometry(null);
          }
          setIsCalculating(false);
        }
      } else if (bookingMode === 'AIRPORT_TRANSFER') {
        // Airport transfer pricing is zone-based (fixed rate per zone/category/direction),
        // not distance-based, so no route calculation is needed here.
        setCalculatedDistance(0);
        setRouteGeometry(null);
      }
    };

    fetchRoute();
    return () => { active = false; };
  }, [pickupLocation.data, destLocations, bookingMode]);

  // Dates
  const [pickupDate, setPickupDate] = useState<Date>(() => {
    const d = new Date();
    d.setHours(d.getHours() + 1, 0, 0, 0);
    return d;
  });
  const [returnDate, setReturnDate] = useState<Date | null>(null);
  const [isMounted, setIsMounted] = useState(false);

  // Time filters are handled natively by Ant Design DatePicker

  useEffect(() => {
    setIsMounted(true);
    const qPickupDate = searchParams.get('pickupDate');
    const qReturnDate = searchParams.get('returnDate');
    const qPickupCity = searchParams.get('pickupCity');
    const qDropCity = searchParams.get('dropCity');
    const qMode = searchParams.get('mode') as any;
    const qAtPickupName = searchParams.get('atPickupName');
    const qAtPickupZoneId = searchParams.get('atPickupZoneId');
    const qAtDropName = searchParams.get('atDropName');
    const qAtDropZoneId = searchParams.get('atDropZoneId');
    const qPkg = searchParams.get('package');
    if (qPkg && ROUNDTRIP_PACKAGES.some(p => p.value === qPkg)) {
      setSelectedRtPackage(qPkg);
    }

    // Only an explicit date in the URL (e.g. a shared/deep link) overrides the
    // "now + 1 hour" default set in useState above — a fresh visit should
    // never fall back to a stale date left over from a previous session.
    let loadedPickup = qPickupDate ? new Date(qPickupDate) : null;
    let loadedReturn = qReturnDate ? new Date(qReturnDate) : null;

    const now = new Date();
    if (loadedPickup && loadedPickup.getTime() < now.getTime()) {
      loadedPickup = new Date(now.getTime() + 60 * 60 * 1000);
    }
    if (loadedReturn && loadedPickup && loadedReturn.getTime() <= loadedPickup.getTime()) {
      loadedReturn = new Date(loadedPickup.getTime() + 2 * 60 * 60 * 1000);
    }

    if (loadedPickup) setPickupDate(loadedPickup);
    if (loadedReturn) setReturnDate(loadedReturn);

    if (qPickupCity && pickupLocation.name !== qPickupCity) setPickupLocation({ name: qPickupCity });
    if (qDropCity && dropoffLocation.name !== qDropCity) setDropoffLocation({ name: qDropCity });

    if (qAtPickupName && qAtPickupZoneId) setAtPickup({ name: qAtPickupName, zoneId: qAtPickupZoneId });
    if (qAtDropName && qAtDropZoneId) setAtDrop({ name: qAtDropName, zoneId: qAtDropZoneId });
    const resolvedMode =
      qMode && qMode !== 'ONE_WAY' && qMode !== 'LOCAL' ? qMode :
        session?.bookingMode && session.bookingMode !== 'ONE_WAY' && session.bookingMode !== 'LOCAL' ? session.bookingMode :
          'ROUND_TRIP';
    setBookingMode(resolvedMode as any);

    if (resolvedMode === 'ROUND_TRIP' && qDropCity) {
      const parts = qDropCity.includes('|')
        ? qDropCity.split('|').map(d => d.trim()).filter(Boolean)
        : [qDropCity.trim()];
      if (parts.length > 0) {
        setDestLocations(parts.map(p => ({ name: p })));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync state changes to URL
  useEffect(() => {
    if (!isMounted) return;
    const params = new URLSearchParams(searchParams.toString());
    let changed = false;

    if (bookingMode && params.get('mode') !== bookingMode) {
      params.set('mode', bookingMode);
      changed = true;
    }
    if (pickupDate) {
      const dateStr = pickupDate.toISOString();
      if (params.get('pickupDate') !== dateStr) {
        params.set('pickupDate', dateStr);
        changed = true;
      }
    }
    if (returnDate) {
      const dateStr = returnDate.toISOString();
      if (params.get('returnDate') !== dateStr) {
        params.set('returnDate', dateStr);
        changed = true;
      }
    }

    if (bookingMode === 'ROUND_TRIP' && selectedRtPackage) {
      if (params.get('package') !== selectedRtPackage) {
        params.set('package', selectedRtPackage);
        changed = true;
      }
    }

    if (changed) {
      router.replace(`?${params.toString()}`, { scroll: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingMode, selectedRtPackage, pickupDate, returnDate, isMounted, router]);

  const handleDateRangeChange = (update: [Date | null, Date | null]) => {
    const [start, end] = update;
    let nextStart = pickupDate;
    let nextEnd = returnDate;

    if (start) {
      nextStart = new Date(start);
      nextStart.setHours(pickupDate.getHours(), pickupDate.getMinutes());
      const now = new Date();
      if (nextStart.getTime() < now.getTime()) {
        nextStart.setTime(now.getTime());
      }
      setPickupDate(nextStart);
    }
    if (end) {
      nextEnd = new Date(end);
      nextEnd.setHours(returnDate ? returnDate.getHours() : 12, returnDate ? returnDate.getMinutes() : 0);
      const minTime = nextStart.getTime();
      if (nextEnd.getTime() <= minTime) {
        nextEnd.setTime(minTime + 2 * 60 * 60 * 1000);
      }
      setReturnDate(nextEnd);
    } else {
      nextEnd = null;
      setReturnDate(null);
    }

    updateSession({
      pickupDate: nextStart.toISOString(),
      returnDate: nextEnd ? nextEnd.toISOString() : null
    });
  };

  const handlePickupTimeChange = (timeStr: string) => {
    const [h, m] = timeStr.split(':').map(Number);
    const newDate = new Date(pickupDate);
    newDate.setHours(h, m);
    const now = new Date();
    if (newDate.getTime() < now.getTime()) {
      newDate.setTime(now.getTime());
    }
    setPickupDate(newDate);
    updateSession({ pickupDate: newDate.toISOString() });

    if (returnDate && returnDate.getTime() <= newDate.getTime()) {
      const nextReturn = new Date(newDate.getTime() + 2 * 60 * 60 * 1000);
      setReturnDate(nextReturn);
      updateSession({ returnDate: nextReturn.toISOString() });
    }
  };

  const handleReturnTimeChange = (timeStr: string) => {
    if (!returnDate) return;
    const [h, m] = timeStr.split(':').map(Number);
    const newDate = new Date(returnDate);
    newDate.setHours(h, m);
    const minTime = pickupDate.getTime();
    if (newDate.getTime() <= minTime) {
      newDate.setTime(minTime + 2 * 60 * 60 * 1000);
    }
    setReturnDate(newDate);
    updateSession({ returnDate: newDate.toISOString() });
  };

  const handleBook = (car: any, price: number, extraText: string) => {
    let extra = extraText;
    if (pickupDate) {
      extra += ` • Departs: ${pickupDate.toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}`;
      if (returnDate && bookingMode !== 'AIRPORT_TRANSFER') extra += ` • Returns: ${returnDate.toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}`;
    }

    addToCart({
      serviceType: bookingMode === 'ROUND_TRIP'
        ? 'roundTripTaxi'
        : bookingMode === 'AIRPORT_TRANSFER'
          ? 'airportTransfer'
          : 'oneWayTaxi',
      referenceId: car.id,
      title: `${car.make} ${car.model} (${bookingMode === 'ROUND_TRIP' ? 'Round Trip' : bookingMode === 'AIRPORT_TRANSFER' ? 'Airport Transfer' : 'One Way'})`,
      image: car.image || '',
      price: price,
      deposit: 0,
      extraInfo: extra,
      ...(bookingMode === 'ROUND_TRIP' && {
        pickupStation: pickupLocation.name,
        dropStation: destLocations[0]?.name || '',
      }),
      ...(bookingMode === 'AIRPORT_TRANSFER' && {
        pickupStation: atPickup.name,
        dropStation: atDrop.name,
      }),
    });

    router.push('/cart');
  };

  const handleSelectDatesPrompt = () => {
    setIsRouteConfigOpen(true);
    const target = document.getElementById('taxi-dates-config') || document.getElementById('taxi-route-sidebar');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target.classList.add('ring-2', 'ring-[#C89D5C]');
      setTimeout(() => target.classList.remove('ring-2', 'ring-[#C89D5C]'), 2500);
    }
  };

  const updateDestination = (index: number, val: string, data?: OSMLocation) => {
    const newDests = [...destLocations];
    newDests[index] = { name: val, data };
    setDestLocations(newDests);
  };
  const addDestination = () => {
    if (destLocations.length < 3) {
      setDestLocations([...destLocations, { name: '' }]);
    }
  };
  const removeDestination = (index: number) => {
    const newDests = [...destLocations];
    newDests.splice(index, 1);
    setDestLocations(newDests);
  };

  const displayDuration = `${Math.floor(calculatedDuration / 3600)}h ${Math.floor((calculatedDuration % 3600) / 60)}m`;

  const routeConfiguratorBody = (
    <>
      <div className="space-y-4 relative">

        {bookingMode === 'ROUND_TRIP' ? (
          <>
            <div>
              <label className="block text-[9px] text-[#DFB574]/85 font-bold uppercase tracking-[0.2em] mb-2 font-serif">Pick-Up Location</label>
              <div className="relative">
                <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-[#DFB574]" size={16} />
                <input
                  type="text"
                  readOnly
                  value="Udaipur, Rajasthan"
                  className="w-full bg-[#170501]/80 border border-[#C89D5C]/30 rounded-xl pl-12 pr-4 py-4 text-sm outline-none font-serif font-medium text-[#FAF6F0] cursor-not-allowed"
                />
              </div>
            </div>

            <div className="mt-4">
              <div className="flex items-center justify-between mb-2">
                <label className="block text-[9px] text-[#DFB574]/85 font-bold uppercase tracking-[0.2em] font-serif">Destinations</label>
                {destLocations.length < 3 && (
                  <button type="button" onClick={addDestination} className="text-[#DFB574] hover:text-[#240C06] hover:bg-[#DFB574] transition-colors flex items-center gap-1 bg-[#170501]/80 border border-[#C89D5C]/40 px-2.5 py-1 rounded-lg text-[9px] font-bold uppercase tracking-wider font-serif cursor-pointer">
                    <span className="text-[14px] leading-none">+</span> ADD
                  </button>
                )}
              </div>

              <div className="space-y-3">
                {destLocations.map((dest, idx) => (
                  <div key={idx} className="relative flex items-center gap-2">
                    <div className="relative flex-1">
                      <LocationAutocomplete
                        value={dest.name}
                        onChange={(val, loc) => updateDestination(idx, val, loc)}
                        placeholder={`Destination ${idx + 1}...`}
                        searchAnywhere={true}
                        theme="dark"
                      />
                    </div>
                    {destLocations.length > 1 && (
                      <button type="button" onClick={() => removeDestination(idx)} className="text-red-400 hover:text-red-300 w-8 flex justify-center text-sm font-bold cursor-pointer">
                        ✕
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="block text-[9px] text-[#DFB574]/85 font-bold uppercase tracking-[0.2em] mb-2 font-serif">Pickup Location</label>
              <AirportLocalitySearch
                zones={airportZones}
                value={atPickup.name}
                airportLabel={airportName}
                mode={atDropIsAirport ? 'LOCALITY_ONLY' : atDrop.zoneId ? 'AIRPORT_ONLY' : 'ANY'}
                onChange={(locality, zoneId) => {
                  setAtPickup({ name: locality, zoneId });
                  const pickupIsAirport = zoneId === AIRPORT_ZONE_ID;
                  if (atDrop.zoneId && (atDrop.zoneId === AIRPORT_ZONE_ID) === pickupIsAirport) {
                    setAtDrop({ name: '', zoneId: '' });
                  }
                }}
                placeholder={`Search ${airportName} or your area...`}
                theme="dark"
              />
            </div>

            <div>
              <label className="block text-[9px] text-[#DFB574]/85 font-bold uppercase tracking-[0.2em] mb-2 font-serif">Drop Location</label>
              <AirportLocalitySearch
                zones={airportZones}
                value={atDrop.name}
                airportLabel={airportName}
                mode={atPickupIsAirport ? 'LOCALITY_ONLY' : atPickup.zoneId ? 'AIRPORT_ONLY' : 'ANY'}
                onChange={(locality, zoneId) => {
                  setAtDrop({ name: locality, zoneId });
                  const dropIsAirport = zoneId === AIRPORT_ZONE_ID;
                  if (atPickup.zoneId && (atPickup.zoneId === AIRPORT_ZONE_ID) === dropIsAirport) {
                    setAtPickup({ name: '', zoneId: '' });
                  }
                }}
                placeholder={`Search ${airportName} or your area...`}
                theme="dark"
              />
            </div>

            <p className="text-[10px] text-[#FAF6F0]/60 font-serif">
              One side must be {airportName}; the other, your locality within the zones we cover.
            </p>
          </div>
        )}

        <div className="space-y-4 pt-2">
          <div>
            <label className="block text-[9px] text-[#DFB574]/85 font-bold uppercase tracking-[0.2em] mb-2 font-serif">
              {bookingMode === 'ROUND_TRIP' ? 'Travel Date Range (Required)' : bookingMode === 'AIRPORT_TRANSFER' ? 'Transfer Date' : 'Travel Date Range'}
            </label>
            <div id="taxi-dates-config" className="relative w-full rounded-xl bg-[#170501]/70 border border-[#C89D5C]/30 p-3 transition-all duration-300">
              {bookingMode === 'AIRPORT_TRANSFER' ? (
                <DateTimePicker
                  value={pickupDate}
                  compact
                  theme="dark"
                  onChange={(date) => {
                    if (date) {
                      setPickupDate(date);
                      setReturnDate(null);
                      updateSession({ pickupDate: date.toISOString(), returnDate: null });
                    }
                  }}
                />
              ) : (
                <DateTimeRangePicker
                  startDate={pickupDate}
                  endDate={returnDate}
                  minDurationHours={12}
                  layout="stacked"
                  compact
                  theme="dark"
                  onChange={(start, end) => {
                    if (start) {
                      let nextEnd = end;
                      if (nextEnd && (nextEnd.getTime() - start.getTime()) < 12 * 60 * 60 * 1000) {
                        nextEnd = new Date(start.getTime() + 12 * 60 * 60 * 1000);
                      }
                      setPickupDate(start);
                      setReturnDate(nextEnd);
                      updateSession({
                        pickupDate: start.toISOString(),
                        returnDate: nextEnd ? nextEnd.toISOString() : null
                      });
                    } else {
                      setReturnDate(null);
                      updateSession({ returnDate: null });
                    }
                  }}
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {calculatedDistance > 0 && (
        <>
          <div className="bg-[#250903] text-white border border-[#C89D5C]/40 rounded-2xl p-5 mt-6 shadow-xl relative overflow-hidden font-serif">
            <div className="flex items-center justify-between pb-3 border-b border-[#C89D5C]/20 mb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-[#C89D5C]/20 border border-[#C89D5C]/30 flex items-center justify-center text-[#DFB574]">
                  <Navigation size={14} />
                </div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#DFB574]">Route Summary</span>
              </div>
              {isCalculating && <Loader2 size={14} className="animate-spin text-[#DFB574]" />}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              {/* Distance Card */}
              <div className="bg-black/30 backdrop-blur-sm rounded-xl p-3 border border-[#C89D5C]/20">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#E7DFD5]/70 block mb-1">
                  {bookingMode === 'ROUND_TRIP' ? 'Round Trip Distance' : 'One-Way Distance'}
                </span>
                <div className="flex items-baseline gap-1">
                  <span className="text-xl font-black text-[#DFB574]">
                    {bookingMode === 'ROUND_TRIP' ? calculatedDistance * 2 : calculatedDistance}
                  </span>
                  <span className="text-xs font-bold text-[#E7DFD5]">KM</span>
                </div>
                {bookingMode === 'ROUND_TRIP' && (
                  <span className="text-[10px] font-mono text-[#E7DFD5]/70 block mt-1">
                    ({calculatedDistance} KM one-way)
                  </span>
                )}
              </div>

              {/* Duration Card */}
              <div className="bg-black/30 backdrop-blur-sm rounded-xl p-3 border border-[#C89D5C]/20">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#E7DFD5]/70 block mb-1">
                  Est. Drive Time
                </span>
                <div className="flex items-baseline gap-1">
                  <span className="text-xl font-black text-white">{displayDuration}</span>
                </div>
                <span className="text-[10px] font-mono text-[#E7DFD5]/70 block mt-1">
                  via shortest route
                </span>
              </div>
            </div>
          </div>

          {!isCalculating && (
            <div className="mt-6 h-[300px] rounded-2xl overflow-hidden shadow-lg border border-[#E7DFD5]">
              <RouteMap
                sourceLocation={mapToRouteLocation(
                  bookingMode === 'ROUND_TRIP' ? UDAIPUR_CITY : pickupLocation.data || UDAIPUR_CITY
                )}
                destLocation={mapToRouteLocation(
                  bookingMode === 'ROUND_TRIP' ? (destLocations[0]?.data || UDAIPUR_CITY) : dropoffLocation.data || UDAIPUR_CITY
                )}
                routeGeometry={routeGeometry}
              />
            </div>
          )}
        </>
      )}

      {bookingMode === 'AIRPORT_TRANSFER' && atZone && (
        <div className="bg-[#170501]/80 border border-[#C89D5C]/35 rounded-xl p-4 mt-6 font-serif text-[10px] space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-[#C89D5C] font-bold tracking-widest uppercase">SERVICE ZONE</span>
            <span className="text-[#DFB574] font-bold text-sm">{atZone.name}</span>
          </div>
          <p className="text-[#FAF6F0]/70 leading-relaxed normal-case text-[11px]">
            Fares below already reflect your selected direction and area. Wait time, night hours, and meet &amp; greet charges (if any) are shown per vehicle.
          </p>
        </div>
      )}
    </>
  );

  const formatShortTime = (d: Date) =>
    d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });

  const activeRouteLabel =
    bookingMode === 'AIRPORT_TRANSFER'
      ? atPickup.name && atDrop.name
        ? `${atPickup.name} → ${atDrop.name}`
        : `Udaipur ${airportName} Transfer`
      : destLocations.some((d) => d.name.trim())
        ? `Udaipur → ${destLocations.filter((d) => d.name.trim()).map((d) => d.name.split(',')[0]).join(' → ')}`
        : 'Udaipur Round Trip';

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#250903] font-body pt-28 pb-24">
      <div className="container mx-auto px-4 sm:px-6 pt-2">

        {/* ── Grand Royal Panorama Hero Banner (matches Self-Drive page) ── */}
        <div className="relative rounded-3xl overflow-hidden bg-[#250903] text-white p-8 md:p-12 xl:p-14 mb-10 border border-[#C89D5C]/30 shadow-2xl">
          {/* Subtle Warm Atmospheric Glows */}
          <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-radial from-[#C89D5C]/20 via-[#551A0C]/10 to-transparent rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-radial from-[#DFB574]/15 via-transparent to-transparent rounded-full blur-2xl pointer-events-none" />

          <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-8">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 text-[#DFB574] text-[11px] font-bold tracking-[0.25em] uppercase mb-4 px-3.5 py-1.5 rounded-full bg-[#170501]/80 border border-[#C89D5C]/40 backdrop-blur-md">
                <Sparkles size={13} className="text-[#DFB574]" />
                <span>CHAUFFEURED LUXURY JOURNEYS</span>
              </div>

              <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black uppercase tracking-tight text-white leading-tight mb-4">
                ROYAL CHAUFFEUR <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#C89D5C] via-[#DFB574] to-[#C89D5C]">&amp; TRANSFERS</span>
              </h1>

              <p className="text-[#FAF6F0]/80 text-sm md:text-base leading-relaxed max-w-2xl font-normal">
                Impeccable door-to-door luxury journeys across Rajasthan. Commanded by distinguished uniformed chauffeurs, GPS monitored, and transparently priced with zero hidden charges.
              </p>
            </div>

            {/* Active Journey Status Pod */}
            <div className="bg-[#170501]/80 backdrop-blur-md border border-[#C89D5C]/40 rounded-2xl p-5 md:p-6 xl:w-[380px] shrink-0 shadow-xl">
              <div className="text-[10px] text-[#C89D5C] font-bold uppercase tracking-[0.2em] mb-3 flex items-center gap-1.5">
                <Clock size={13} /> ACTIVE JOURNEY SCHEDULE
              </div>

              <div className="space-y-2 text-xs border-b border-[#C89D5C]/20 pb-3 mb-3">
                <div className="flex justify-between gap-3">
                  <span className="text-[#FAF6F0]/60 shrink-0">Service Mode:</span>
                  <span className="font-bold text-white truncate">
                    {bookingMode === 'ROUND_TRIP' ? 'Round Trip Package' : 'Airport Transfer'}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[#FAF6F0]/60 shrink-0">Pickup:</span>
                  <span className="font-bold text-[#DFB574]">
                    {pickupDate.toLocaleDateString('en-GB')} at {formatShortTime(pickupDate)}
                  </span>
                </div>
                {bookingMode === 'ROUND_TRIP' && returnDate && (
                  <div className="flex justify-between gap-3">
                    <span className="text-[#FAF6F0]/60 shrink-0">Return:</span>
                    <span className="font-bold text-[#DFB574]">
                      {returnDate.toLocaleDateString('en-GB')} at {formatShortTime(returnDate)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-3">
                  <span className="text-[#FAF6F0]/60 shrink-0">Route:</span>
                  <span className="font-bold text-white truncate max-w-[210px] text-right">{activeRouteLabel}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-[#DFB574]">
                <CheckCircle2 size={14} className="text-[#C89D5C] shrink-0" />
                <span>30% Advance hold locks in chauffeur instantly</span>
              </div>
            </div>
          </div>

          {/* 4 Pillars of Royal Distinction */}
          <div className="mt-10 pt-6 border-t border-[#C89D5C]/20 grid grid-cols-2 md:grid-cols-4 gap-4 text-left">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#551A0C] border border-[#C89D5C]/40 flex items-center justify-center text-[#DFB574] shrink-0">
                <Shield size={16} />
              </div>
              <div>
                <div className="text-xs font-bold text-white uppercase tracking-wider">Uniformed Chauffeurs</div>
                <div className="text-[10px] text-[#FAF6F0]/60">Vetted &amp; Experienced Drivers</div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#551A0C] border border-[#C89D5C]/40 flex items-center justify-center text-[#DFB574] shrink-0">
                <Clock size={16} />
              </div>
              <div>
                <div className="text-xs font-bold text-white uppercase tracking-wider">On-Time Dispatch</div>
                <div className="text-[10px] text-[#FAF6F0]/60">Doorstep Hotel &amp; Airport Pickup</div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#551A0C] border border-[#C89D5C]/40 flex items-center justify-center text-[#DFB574] shrink-0">
                <Award size={16} />
              </div>
              <div>
                <div className="text-xs font-bold text-white uppercase tracking-wider">Zero Hidden Fees</div>
                <div className="text-[10px] text-[#FAF6F0]/60">GST &amp; Allowance Included</div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#551A0C] border border-[#C89D5C]/40 flex items-center justify-center text-[#DFB574] shrink-0">
                <ShieldCheck size={16} />
              </div>
              <div>
                <div className="text-xs font-bold text-white uppercase tracking-wider">GPS Monitored</div>
                <div className="text-[10px] text-[#FAF6F0]/60">24/7 Live Concierge Support</div>
              </div>
            </div>
          </div>
        </div>

        {/* ── Quick Service Mode & Quota Control Bar (matches Self-Drive toolbar) ── */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 mb-8 bg-[#FEFBF8] border border-[#E7DFD5] rounded-2xl p-3 md:px-5 md:py-3.5 shadow-sm">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            <button
              onClick={() => setBookingMode('ROUND_TRIP')}
              className={`px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer ${
                bookingMode === 'ROUND_TRIP'
                  ? 'bg-[#551A0C] text-[#DFB574] shadow-md border border-[#551A0C]'
                  : 'bg-[#FAF6F0] border border-[#E7DFD5] text-[#551A0C]/80 hover:border-[#C89D5C] hover:text-[#551A0C]'
              }`}
            >
              Round Trip Packages
            </button>
            <button
              onClick={() => setBookingMode('AIRPORT_TRANSFER')}
              className={`px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer ${
                bookingMode === 'AIRPORT_TRANSFER'
                  ? 'bg-[#551A0C] text-[#DFB574] shadow-md border border-[#551A0C]'
                  : 'bg-[#FAF6F0] border border-[#E7DFD5] text-[#551A0C]/80 hover:border-[#C89D5C] hover:text-[#551A0C]'
              }`}
            >
              Airport Transfers
            </button>
          </div>

          {bookingMode === 'ROUND_TRIP' && ROUNDTRIP_PACKAGES.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-[#E7DFD5]">
              <span className="hidden xl:inline text-[10px] font-bold uppercase tracking-[0.18em] text-[#8C6D53] mr-1">
                Daily Quota:
              </span>
              {ROUNDTRIP_PACKAGES.map((pkg) => (
                <button
                  key={pkg.value}
                  type="button"
                  onClick={() => setSelectedRtPackage(pkg.value)}
                  title={pkg.hint}
                  className={`px-3.5 py-2 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer ${
                    selectedRtPackage === pkg.value
                      ? 'bg-[#551A0C] text-[#DFB574] shadow-xs border border-[#C89D5C]/60'
                      : 'bg-[#FAF6F0] border border-[#E7DFD5] text-[#551A0C]/80 hover:border-[#C89D5C] hover:text-[#551A0C]'
                  }`}
                >
                  {pkg.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Main Split Layout */}
        <div className="flex flex-col lg:flex-row items-start gap-8 xl:gap-10">

          {/* Sidebar — desktop only, mobile uses the drawer below */}
          <aside className="hidden lg:block w-[320px] xl:w-[360px] shrink-0 space-y-6 lg:sticky lg:top-28 h-fit z-10">
            <div className="bg-gradient-to-b from-[#2A0E07] via-[#210A05] to-[#160501] border border-[#C89D5C]/35 rounded-3xl p-7 shadow-[0_24px_56px_-18px_rgba(37,9,3,0.55)]">
              <div className="flex items-center gap-2 mb-6 pb-4 border-b border-[#C89D5C]/25">
                <SlidersHorizontal size={16} className="text-[#DFB574]" />
                <h2 className="font-bold text-sm text-[#FAF6F0] uppercase tracking-wide">Route Configurator</h2>
              </div>
              {!isRouteConfigOpen && routeConfiguratorBody}
            </div>
          </aside>

          {/* Main Classes List */}
          <div className="flex-1 min-w-0 w-full">
            {/* Header Bar (matches Self-Drive status bar) */}
            <div className="flex items-center justify-between gap-3 mb-6 bg-[#FEFBF8] border border-[#E7DFD5] rounded-2xl px-5 py-3.5 shadow-xs">
              <div className="text-xs text-[#8C6D53] font-bold uppercase tracking-[0.2em] flex items-center gap-2">
                <span className="text-[#C89D5C]">✦</span>
                <span>Showing {modeFilteredCars.length} chauffeured carriages available</span>
              </div>

              {/* Mobile Route Configurator Button */}
              <button
                type="button"
                onClick={() => setIsRouteConfigOpen(true)}
                className="lg:hidden flex items-center gap-2 bg-[#FAF6F0] border border-[#E7DFD5] rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#551A0C] shadow-xs cursor-pointer"
              >
                <SlidersHorizontal size={14} className="text-[#C89D5C]" /> Route &amp; Dates
              </button>
            </div>

            <div className="space-y-6">

              {paginatedCars.map((car) => {
                const durationDays = returnDate
                  ? Math.max(1, Math.ceil((returnDate.getTime() - pickupDate.getTime()) / (1000 * 60 * 60 * 24)))
                  : 1;

                let flatFare = 0;
                let extraText = '';

                if (bookingMode === 'ROUND_TRIP') {
                  // Use TaxiFareSetting based on car category (fallback to defaults)
                  const setting = taxiSettings.find(s => s.vehicleCategory.toLowerCase() === car.category.toLowerCase()) || {
                    roundTripRatePerKm: car.packages?.[0]?.extraChargePerUnit || 13,
                    roundTripMinKmPerDay: 250,
                    driverAllowancePerDay: car.driverAllowanceOut || 350
                  };

                  const currentPkgVal = carPackages[car.id] || selectedRtPackage || '300-km';
                  const rtPkgObj = ROUNDTRIP_PACKAGES.find(p => p.value === currentPkgVal) || ROUNDTRIP_PACKAGES[0];
                  const minKmPerDay = rtPkgObj.minKmPerDay;
                  const runningDistance = calculatedDistance * 2;

                  let ratePerKm = setting.roundTripRatePerKm;
                  if (rtPkgObj.discountPercent > 0) {
                    ratePerKm = Math.round(setting.roundTripRatePerKm * (1 - rtPkgObj.discountPercent / 100) * 100) / 100;
                  }

                  let billableKm: number;
                  let basicFare: number;

                  if (rtPkgObj.isUnlimited) {
                    billableKm = Math.max(runningDistance, 400 * durationDays);
                    basicFare = Math.round(400 * ratePerKm * durationDays);
                  } else {
                    billableKm = Math.max(runningDistance, minKmPerDay * durationDays);
                    basicFare = Math.round(billableKm * ratePerKm);
                  }

                  const driverAllowancePerDay = setting.driverAllowancePerDay;
                  const driverAllowance = driverAllowancePerDay * durationDays;
                  const gstAmount = Math.round(basicFare * 0.18); // 18% GST

                  flatFare = basicFare + driverAllowance + gstAmount;

                  car._breakdown = {
                    basicFare,
                    driverAllowance,
                    gstAmount,
                    ratePerKm,
                    minKmPerDay,
                    runningDistance,
                    chargedDistance: billableKm,
                    days: durationDays,
                    packageName: rtPkgObj.label,
                    packageValue: rtPkgObj.value,
                    isUnlimited: rtPkgObj.isUnlimited
                  };

                  const destStr = destLocations.map(d => d.name).filter(Boolean).join(' -> ');
                  extraText = `Round Trip: Udaipur -> ${destStr} (${durationDays} Days) • ${rtPkgObj.label}`;
                } else if (bookingMode === 'AIRPORT_TRANSFER') {
                  // AIRPORT TRANSFER logic:
                  // Zone-based flat fare — looked up by service zone + vehicle category + direction.
                  const zoneFare = atZone?.fares?.find((f: any) => normalizeVehicleCategory(f.vehicleCategory) === normalizeVehicleCategory(car.category));

                  const nightApplies = isNightTime(pickupDate);
                  const meetAndGreet = zoneFare?.meetAndGreet || false;
                  const nightFee = nightApplies ? (zoneFare?.nightFee || 0) : 0;
                  const waitChargePer30Min = zoneFare?.waitChargePer30Min || 0;

                  const basePrice = zoneFare ? (atPickupIsAirport ? zoneFare.pickupPrice : zoneFare.dropPrice) : 0;
                  flatFare = basePrice + nightFee;

                  car._airportBreakdown = { basePrice, nightApplies, nightFee, waitChargePer30Min, meetAndGreet, hasFare: !!zoneFare };

                  extraText = `Airport Transfer — ${atZone?.name || 'Zone'}: ${atPickup.name} → ${atDrop.name}`;
                }

                const isAlreadyBooked = car.bookings && car.bookings.length > 0 && car.bookings.some((booking: any) => {
                  if (booking.status === 'CANCELLED') return false;
                  const bStart = new Date(booking.startDate);
                  const bEnd = new Date(booking.endDate);
                  const currentStart = pickupDate;
                  const currentEnd = returnDate || pickupDate;
                  return currentStart <= bEnd && currentEnd >= bStart;
                });

                if (bookingMode === 'ROUND_TRIP' && car._breakdown) {
                  const bd = car._breakdown;
                  const isTabActive = (tab: string) => activeTab === `${car.id}-${tab}`;
                  const toggleTab = (tab: string) => setActiveTab(prev => prev === `${car.id}-${tab}` ? null : `${car.id}-${tab}`);
                  const destStr = destLocations.map(d => d.name).filter(Boolean).join(' -> ');

                  return (
                    <div key={car.id} className="card-luxury bg-white border border-[#D4C3B2] hover:border-[#C89D5C] rounded-2xl lg:rounded-3xl shadow-[0_14px_35px_rgba(42,14,7,0.08),0_2px_6px_rgba(42,14,7,0.04)] hover:shadow-[0_20px_50px_rgba(42,14,7,0.16)] transition-all duration-500 mb-6 overflow-hidden font-body group">
                      <div className="flex flex-col lg:flex-row items-stretch">

                        {/* ── Left Column: Shared Vehicle Stage ── */}
                        <div className="relative w-full shrink-0 p-3 lg:w-[310px] lg:pr-0 xl:w-[340px]">
                          <VehicleStage
                            car={car}
                            showServiceChips={false}
                            unavailableLabel="Booked"
                            className="h-[215px] lg:h-full lg:min-h-[250px]"
                            chips={
                              <span className="flex items-center gap-1 rounded-full bg-[#170501]/85 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wide text-[#FAF6F0] ring-1 ring-[#C89D5C]/35 backdrop-blur-xs">
                                <ShieldCheck size={10} className="text-[#DFB574]" /> Uniformed chauffeur
                              </span>
                            }
                            imageSlot={
                              <Link href={`/cars/${getCarSlug(car)}`} className="relative block h-full w-full">
                                <CarImageSlider
                                  mainImage={car.image || '/placeholder-car.png'}
                                  galleryJson={car.gallery}
                                  alt={getCarDisplay(car).full}
                                  cutout
                                  imageClassName="object-contain w-full h-full drop-shadow-[0_14px_18px_rgba(0,0,0,0.7)] group-hover:scale-105 transition-transform duration-500"
                                  dotsClassName="bottom-1.5 left-1/2 -translate-x-1/2"
                                />
                              </Link>
                            }
                          />
                        </div>

                        {/* ── Center Column: Core Specs & Interactive Package Architecture ── */}
                        <div className="flex-1 flex flex-col justify-between p-5 sm:p-5.5 lg:p-6 bg-white">
                          <div>
                            {/* Header Row: Make & Title */}
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                              <div className="text-[9.5px] font-bold uppercase tracking-[0.2em] text-[#C89D5C] font-mono">
                                ✦ EXECUTIVE CARRIAGE • {getCarDisplay(car).brand || car.make}
                              </div>
                              {destStr && (
                                <div className="inline-flex items-center gap-1.5 text-[9.5px] font-mono font-bold text-[#551A0C] bg-[#F8F3EA] border border-[#D4C3B2] px-2.5 py-0.5 rounded-full shadow-2xs">
                                  <Navigation size={10} className="text-[#C89D5C]" />
                                  <span className="truncate max-w-[220px]">Udaipur → {destStr}</span>
                                </div>
                              )}
                            </div>

                            <h3 className="text-xl sm:text-2xl font-heading font-black text-[#250903] uppercase tracking-wide group-hover:text-[#551A0C] transition-colors leading-tight mb-3">
                              <Link href={`/cars/${getCarSlug(car)}`}>
                                {getCarDisplay(car).full}
                              </Link>
                            </h3>

                            {/* Luxury Spec Pods with Icons */}
                            <div className="flex flex-wrap items-center gap-2 mb-3.5">
                              <div className="flex items-center gap-1.5 bg-[#F8F3EA] border border-[#D4C3B2] px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#350E05] shadow-2xs">
                                <Users size={13} className="text-[#C89D5C]" />
                                <span>{car.seatingCapacity} Seats</span>
                              </div>
                              <div className="flex items-center gap-1.5 bg-[#F8F3EA] border border-[#D4C3B2] px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#350E05] shadow-2xs">
                                <Gauge size={13} className="text-[#C89D5C]" />
                                <span className="capitalize">{car.transmission ? car.transmission.replace(' Gearbox', '') : 'Auto/Manual'}</span>
                              </div>
                              <div className="flex items-center gap-1.5 bg-[#F8F3EA] border border-[#D4C3B2] px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#350E05] shadow-2xs">
                                <Fuel size={13} className="text-[#C89D5C]" />
                                <span className="capitalize">{car.fuelType || 'Diesel'}</span>
                              </div>
                              <div className="flex items-center gap-1.5 bg-[#F8F3EA] border border-[#D4C3B2] px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#350E05] shadow-2xs">
                                <ShieldCheck size={13} className="text-[#C89D5C]" />
                                <span>Uniformed Chauffeur</span>
                              </div>
                            </div>

                            {/* Feature Badges (if any) */}
                            {car.features && car.features.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 mb-3.5">
                                {car.features.slice(0, 4).map((feat: string, idx: number) => (
                                  <span key={idx} className="bg-[#551A0C]/10 text-[#551A0C] text-[9.5px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-md border border-[#551A0C]/20">
                                    {feat}
                                  </span>
                                ))}
                              </div>
                            )}

                            {/* Interactive Per-Car Package Selector Pills */}
                            {ROUNDTRIP_PACKAGES.length > 1 && (
                              <div className="mb-3.5 bg-[#F8F3EA] border border-[#D4C3B2] p-2.5 sm:p-3 rounded-xl shadow-2xs">
                                <div className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#8C6D53] font-mono mb-1.5 flex items-center justify-between">
                                  <span>CHOOSE DAILY QUOTA TIER:</span>
                                  <span className="text-[#551A0C] font-bold">{bd.packageName ? bd.packageName.replace(/\s*\(.*\)/, '') : ''}</span>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {ROUNDTRIP_PACKAGES.map(pkg => {
                                    const isSelected = (carPackages[car.id] || selectedRtPackage || '300-km') === pkg.value;
                                    return (
                                      <button
                                        key={pkg.value}
                                        type="button"
                                        onClick={() => setCarPackages(prev => ({ ...prev, [car.id]: pkg.value }))}
                                        className={`text-[9.5px] font-bold uppercase tracking-wider px-3 py-1 rounded-lg border transition-all cursor-pointer ${
                                          isSelected
                                            ? 'bg-[#551A0C] border-[#551A0C] text-[#DFB574] shadow-xs ring-1 ring-[#C89D5C]/40'
                                            : 'bg-white border-[#D4C3B2] text-[#551A0C] hover:border-[#C89D5C]'
                                        }`}
                                      >
                                        {pkg.minKmPerDay > 0 ? `${pkg.minKmPerDay} KM / Day` : 'Unlimited KM'}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {/* 3-Column Modern Instrument Metrics Grid */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 my-2.5">
                              <div className="bg-[#F8F3EA] border border-[#D4C3B2] hover:border-[#C89D5C] p-2.5 sm:p-3 rounded-xl shadow-2xs transition-colors">
                                <div className="text-[8px] font-bold uppercase tracking-[0.2em] text-[#8C6D53] font-mono mb-0.5">
                                  PACKAGE INCLUSION
                                </div>
                                <div className="font-heading font-black text-sm sm:text-base text-[#250903] leading-tight truncate">
                                  {bd.packageName ? bd.packageName.replace(/\s*\(.*\)/, '') : '300 KM / Day'}
                                </div>
                                <div className="text-[10px] text-[#8C6D53] font-medium mt-0.5 truncate">
                                  {bd.isUnlimited ? 'Unlimited travel' : `${bd.minKmPerDay} KM daily`}
                                </div>
                              </div>

                              <div className="bg-[#F8F3EA] border border-[#D4C3B2] hover:border-[#C89D5C] p-2.5 sm:p-3 rounded-xl shadow-2xs transition-colors">
                                <div className="text-[8px] font-bold uppercase tracking-[0.2em] text-[#8C6D53] font-mono mb-0.5">
                                  CHARGED DISTANCE
                                </div>
                                <div className="font-heading font-black text-sm sm:text-base text-[#250903] leading-tight truncate">
                                  {bd.chargedDistance} KM
                                </div>
                                <div className="text-[10px] text-[#8C6D53] font-medium mt-0.5 truncate">
                                  For {bd.days} Day{bd.days > 1 ? 's' : ''} journey
                                </div>
                              </div>

                              <div className="bg-[#F8F3EA] border border-[#D4C3B2] hover:border-[#C89D5C] p-2.5 sm:p-3 rounded-xl shadow-2xs transition-colors">
                                <div className="text-[8px] font-bold uppercase tracking-[0.2em] text-[#8C6D53] font-mono mb-0.5">
                                  EXTRA DISTANCE TARIFF
                                </div>
                                <div className="font-heading font-black text-sm sm:text-base text-[#250903] leading-tight truncate">
                                  ₹{bd.ratePerKm} / KM
                                </div>
                                <div className="text-[10px] text-[#8C6D53] font-medium mt-0.5 truncate">
                                  Beyond {bd.chargedDistance} KM
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Bottom Inclusions Bar */}
                          <div className="pt-3 border-t border-[#D4C3B2] flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex flex-wrap items-center gap-3">
                              <span className="flex items-center gap-1.5 font-bold text-[#551A0C] text-[11px]">
                                <Check size={13} className="text-[#C89D5C]" strokeWidth={3} />
                                Inc. 18% GST &amp; Driver Allowance
                              </span>
                              <span className="flex items-center gap-1.5 font-semibold text-[#8C6D53] text-[11px]">
                                <span className="text-[#C89D5C]">✦</span>
                                Exc. State Toll &amp; Parking (At Actuals)
                              </span>
                            </div>

                            <button
                              onClick={() => toggleTab("fare")}
                              className="flex items-center gap-1 font-bold uppercase tracking-widest text-[#551A0C] hover:text-[#C89D5C] transition-colors cursor-pointer text-[10px]"
                            >
                              <span>View Breakdown &amp; Terms</span>
                              <ArrowDownUp size={12} className="text-[#C89D5C]" />
                            </button>
                          </div>
                        </div>

                        {/* ── Right Column: Fare & Action Console (Compact) ── */}
                        <div className="shrink-0 lg:w-56 xl:w-64 bg-gradient-to-b from-[#F9F4EB] to-[#ECE1D0] border-t lg:border-t-0 lg:border-l border-[#D4C3B2] p-5 sm:p-5.5 lg:p-6 flex flex-col justify-between items-center text-center">
                          <div className="w-full">
                            <div className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#551A0C]/10 text-[#551A0C] text-[8.5px] font-bold uppercase tracking-widest font-mono mb-2">
                              PACKAGE FARE ({bd.days}D)
                            </div>

                            <div className="text-2xl sm:text-3xl xl:text-[34px] font-heading font-black text-[#250903] leading-none tracking-tight mb-1">
                              ₹{flatFare.toLocaleString()}
                            </div>
                            <div className="text-[10px] text-[#8C6D53] italic font-editorial">
                              all inclusive • no hidden charges
                            </div>
                          </div>

                          <div className="w-full mt-4">
                            {isAlreadyBooked ? (
                              <button
                                disabled
                                className="w-full bg-[#E7DFD5] text-[#8C6D53] font-bold text-xs uppercase tracking-widest py-3.5 px-4 rounded-xl cursor-not-allowed"
                              >
                                Already Booked
                              </button>
                            ) : !returnDate ? (
                              <button
                                onClick={handleSelectDatesPrompt}
                                className="btn-luxury btn-luxury-shine w-full bg-[#551A0C] hover:bg-[#451408] text-[#DFB574] font-bold text-xs uppercase tracking-widest py-3.5 px-4 rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer border border-[#C89D5C]/60 hover:scale-[1.02] active:scale-95"
                              >
                                <Calendar size={14} /> Select Dates First
                              </button>
                            ) : calculatedDistance === 0 ? (
                              <button
                                onClick={handleSelectDatesPrompt}
                                className="w-full bg-[#FAF6F0] text-[#551A0C] border border-[#E7DFD5] hover:border-[#C89D5C] font-bold text-xs uppercase tracking-widest py-3.5 px-4 rounded-xl transition-all cursor-pointer"
                              >
                                Select Valid Route
                              </button>
                            ) : (
                              <button
                                onClick={() => handleBook(car, flatFare, extraText)}
                                className="btn-luxury btn-luxury-shine w-full bg-[#551A0C] hover:bg-[#451408] text-[#DFB574] font-bold text-xs uppercase tracking-widest py-3.5 px-4 rounded-xl transition-all shadow-lg shadow-[#551A0C]/25 flex items-center justify-center gap-2 cursor-pointer border border-[#C89D5C]/60 hover:scale-[1.02] active:scale-95"
                              >
                                Reserve Carriage <ArrowRight size={14} />
                              </button>
                            )}

                            <div className="text-[10px] text-[#8C6D53] mt-2.5 flex items-center justify-center gap-1 font-medium">
                              <ShieldCheck size={13} className="text-[#C89D5C]" />
                              <span>Verified Royal Chauffeur</span>
                            </div>
                          </div>
                        </div>

                      </div>

                      {/* Expandable breakdown tabs (Fare Details, Exclusions, Terms) */}
                      {activeTab?.startsWith(`${car.id}-`) && (
                        <div className="border-t border-[#D4C3B2] px-6 sm:px-8 py-6 bg-[#F8F3EA]">
                          <div className="flex flex-wrap gap-2.5 mb-6">
                            <button 
                              onClick={() => toggleTab("fare")} 
                              className={`px-5 py-2 rounded-full text-xs font-bold uppercase tracking-wider transition-all cursor-pointer border ${
                                isTabActive("fare") 
                                  ? "bg-[#551A0C] border-[#551A0C] text-[#DFB574] shadow-xs" 
                                  : "bg-[#FAF6F0] text-[#551A0C] border-[#E7DFD5] hover:border-[#C89D5C]"
                              }`}
                            >
                              Fare Breakdown
                            </button>
                            <button 
                              onClick={() => toggleTab("exclusion")} 
                              className={`px-5 py-2 rounded-full text-xs font-bold uppercase tracking-wider transition-all cursor-pointer border ${
                                isTabActive("exclusion") 
                                  ? "bg-[#551A0C] border-[#551A0C] text-[#DFB574] shadow-xs" 
                                  : "bg-[#FAF6F0] text-[#551A0C] border-[#E7DFD5] hover:border-[#C89D5C]"
                              }`}
                            >
                              Exclusions
                            </button>
                            <button 
                              onClick={() => toggleTab("terms")} 
                              className={`px-5 py-2 rounded-full text-xs font-bold uppercase tracking-wider transition-all cursor-pointer border ${
                                isTabActive("terms") 
                                  ? "bg-[#551A0C] border-[#551A0C] text-[#DFB574] shadow-xs" 
                                  : "bg-[#FAF6F0] text-[#551A0C] border-[#E7DFD5] hover:border-[#C89D5C]"
                              }`}
                            >
                              Terms &amp; Policies
                            </button>
                          </div>

                          {isTabActive("fare") && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                              <div className="bg-[#FAF6F0] p-5 rounded-2xl border border-[#E7DFD5] space-y-3">
                                <div className="text-[10px] font-bold text-[#8C6D53] uppercase tracking-wider mb-1 font-mono">Invoice Breakdown</div>
                                <div className="flex justify-between items-center"><span className="text-[#8C6D53]">Basic Carriage Rate</span><span className="font-bold text-[#250903]">₹{bd.basicFare.toLocaleString()}</span></div>
                                <div className="flex justify-between items-center"><span className="text-[#8C6D53]">Driver Daily Allowance ({bd.days}D)</span><span className="font-bold text-[#250903]">₹{bd.driverAllowance.toLocaleString()}</span></div>
                                <div className="flex justify-between items-center"><span className="text-[#8C6D53]">Government GST (18%)</span><span className="font-bold text-[#250903]">₹{bd.gstAmount.toLocaleString()}</span></div>
                                <div className="flex justify-between items-center pt-3 border-t border-[#E7DFD5]">
                                  <span className="text-[#551A0C] font-bold uppercase">Total All-Inclusive Fare</span>
                                  <span className="font-black text-[#551A0C] text-lg">₹{flatFare.toLocaleString()}</span>
                                </div>
                              </div>
                              <div className="bg-[#FAF6F0] p-5 rounded-2xl border border-[#E7DFD5] space-y-3">
                                <div className="text-[10px] font-bold text-[#8C6D53] uppercase tracking-wider mb-1 font-mono">Distance &amp; Rate Metrics</div>
                                <div className="flex justify-between items-center"><span className="text-[#8C6D53]">Base Rate / Km</span><span className="font-bold text-[#250903]">₹{bd.ratePerKm} / Km</span></div>
                                <div className="flex justify-between items-center"><span className="text-[#8C6D53]">Duration</span><span className="font-bold text-[#250903]">{bd.days} Day{bd.days > 1 ? 's' : ''}</span></div>
                                <div className="flex justify-between items-center"><span className="text-[#8C6D53]">Calculated Running Route</span><span className="font-bold text-[#250903]">{bd.runningDistance} Km</span></div>
                                <div className="flex justify-between items-center"><span className="text-[#8C6D53]">Minimum Charged Quota</span><span className="font-bold text-[#250903]">{bd.chargedDistance} Km</span></div>
                              </div>
                            </div>
                          )}

                          {isTabActive("exclusion") && (
                            <div className="text-xs text-[#6A5749] p-5 bg-[#FAF6F0] rounded-2xl border border-[#E7DFD5]">
                              <ul className="list-disc pl-5 space-y-2">
                                {exclusionsList.map((item: string, idx: number) => (
                                  <li key={idx} className="leading-relaxed">{item}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {isTabActive("terms") && (
                            <div className="text-xs text-[#6A5749] p-5 bg-[#FAF6F0] rounded-2xl border border-[#E7DFD5]">
                              <ul className="list-disc pl-5 space-y-2">
                                {termsList.map((item: string, idx: number) => (
                                  <li key={idx} className="leading-relaxed">{item}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <div key={car.id} className="card-luxury bg-white border border-[#D4C3B2] hover:border-[#C89D5C] rounded-2xl lg:rounded-3xl shadow-[0_14px_35px_rgba(42,14,7,0.08),0_2px_6px_rgba(42,14,7,0.04)] hover:shadow-[0_20px_50px_rgba(42,14,7,0.16)] transition-all duration-500 mb-6 overflow-hidden font-body group">
                    <div className="flex flex-col lg:flex-row items-stretch">

                      {/* ── Left Column: Shared Vehicle Stage ── */}
                      <div className="relative w-full shrink-0 p-3 lg:w-[310px] lg:pr-0 xl:w-[340px]">
                        <VehicleStage
                          car={car}
                          showServiceChips={false}
                          unavailableLabel="Booked"
                          className="h-[215px] lg:h-full lg:min-h-[250px]"
                          chips={
                            <span className="flex items-center gap-1 rounded-full bg-[#170501]/85 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wide text-[#FAF6F0] ring-1 ring-[#C89D5C]/35 backdrop-blur-xs">
                              <ShieldCheck size={10} className="text-[#DFB574]" /> Airport transfer
                            </span>
                          }
                          imageSlot={
                            <Link href={`/cars/${getCarSlug(car)}`} className="relative block h-full w-full">
                              <CarImageSlider
                                mainImage={car.image || '/placeholder-car.png'}
                                galleryJson={car.gallery}
                                alt={getCarDisplay(car).full}
                                cutout
                                imageClassName="object-contain w-full h-full drop-shadow-[0_14px_18px_rgba(0,0,0,0.7)] group-hover:scale-105 transition-transform duration-500"
                                dotsClassName="bottom-1.5 left-1/2 -translate-x-1/2"
                              />
                            </Link>
                          }
                        />
                      </div>

                      {/* ── Center Column: Info & Airport Perks ── */}
                      <div className="flex-1 flex flex-col justify-between p-5 sm:p-5.5 lg:p-6 bg-white">
                        <div>
                          <div className="text-[9.5px] font-bold uppercase tracking-[0.2em] text-[#C89D5C] font-mono mb-1.5">
                            ✦ AIRPORT TERMINAL CONCIERGE • {getCarDisplay(car).brand || car.make}
                          </div>

                          <h3 className="text-xl sm:text-2xl font-heading font-black text-[#250903] uppercase tracking-wide group-hover:text-[#551A0C] transition-colors leading-tight mb-3">
                            <Link href={`/cars/${getCarSlug(car)}`}>
                              {getCarDisplay(car).full}
                            </Link>
                          </h3>

                          <div className="flex flex-wrap items-center gap-2 mb-3.5">
                            <div className="flex items-center gap-1.5 bg-[#F8F3EA] border border-[#D4C3B2] px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#350E05] shadow-2xs">
                              <Users size={13} className="text-[#C89D5C]" />
                              <span>{car.seatingCapacity} Seats</span>
                            </div>
                            <div className="flex items-center gap-1.5 bg-[#F8F3EA] border border-[#D4C3B2] px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#350E05] shadow-2xs">
                              <Gauge size={13} className="text-[#C89D5C]" />
                              <span className="capitalize">{car.transmission ? car.transmission.replace(' Gearbox', '') : 'Auto/Manual'}</span>
                            </div>
                            <div className="flex items-center gap-1.5 bg-[#F8F3EA] border border-[#D4C3B2] px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#350E05] shadow-2xs">
                              <Fuel size={13} className="text-[#C89D5C]" />
                              <span className="capitalize">{car.fuelType || 'Diesel'}</span>
                            </div>
                            <div className="flex items-center gap-1.5 bg-[#F8F3EA] border border-[#D4C3B2] px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#350E05] shadow-2xs">
                              <ShieldCheck size={13} className="text-[#C89D5C]" />
                              <span>Gate Meet &amp; Greet</span>
                            </div>
                          </div>

                          {/* 3 Modern Airport Highlight Pods */}
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 my-2.5">
                            <div className="bg-[#F8F3EA] border border-[#D4C3B2] hover:border-[#C89D5C] p-2.5 sm:p-3 rounded-xl shadow-2xs transition-colors">
                              <div className="text-[8px] font-bold uppercase tracking-[0.2em] text-[#8C6D53] font-mono mb-0.5">
                                COMPLIMENTARY WAIT
                              </div>
                              <div className="font-heading font-black text-sm sm:text-base text-[#250903] leading-tight truncate">
                                30 Mins Free
                              </div>
                              <div className="text-[10px] text-[#8C6D53] font-medium mt-0.5 truncate">
                                Terminal arrival buffer
                              </div>
                            </div>

                            <div className="bg-[#F8F3EA] border border-[#D4C3B2] hover:border-[#C89D5C] p-2.5 sm:p-3 rounded-xl shadow-2xs transition-colors">
                              <div className="text-[8px] font-bold uppercase tracking-[0.2em] text-[#8C6D53] font-mono mb-0.5">
                                FLIGHT TRACKING
                              </div>
                              <div className="font-heading font-black text-sm sm:text-base text-[#250903] leading-tight truncate">
                                Real-Time Sync
                              </div>
                              <div className="text-[10px] text-[#8C6D53] font-medium mt-0.5 truncate">
                                Adjusted for delays
                              </div>
                            </div>

                            <div className="bg-[#F8F3EA] border border-[#D4C3B2] hover:border-[#C89D5C] p-2.5 sm:p-3 rounded-xl shadow-2xs transition-colors">
                              <div className="text-[8px] font-bold uppercase tracking-[0.2em] text-[#8C6D53] font-mono mb-0.5">
                                HOSPITALITY
                              </div>
                              <div className="font-heading font-black text-sm sm:text-base text-[#250903] leading-tight truncate">
                                Nameboard Gate
                              </div>
                              <div className="text-[10px] text-[#8C6D53] font-medium mt-0.5 truncate">
                                Luggage escort service
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Bottom Inclusions Bar */}
                        <div className="pt-3 border-t border-[#D4C3B2] flex flex-wrap items-center gap-3 text-xs">
                          <span className="flex items-center gap-1.5 font-bold text-[#551A0C] text-[11px]">
                            <Check size={13} className="text-[#C89D5C]" strokeWidth={3} />
                            30 min free wait included
                          </span>
                          {car._airportBreakdown?.meetAndGreet && (
                            <span className="flex items-center gap-1.5 font-semibold text-[#6A5749] text-[11px]">
                              <span className="text-[#C89D5C]">✦</span>
                              Terminal Gate Meet &amp; Greet
                            </span>
                          )}
                          {car._airportBreakdown?.nightFee > 0 && (
                            <span className="flex items-center gap-1.5 font-semibold text-[#8C6D53] text-[11px]">
                              <span className="text-[#C89D5C]">✦</span>
                              Night fee: ₹{car._airportBreakdown.nightFee.toLocaleString()}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* ── Right Column: Fare & Action Console (Compact) ── */}
                      <div className="shrink-0 lg:w-56 xl:w-64 bg-gradient-to-b from-[#F9F4EB] to-[#ECE1D0] border-t lg:border-t-0 lg:border-l border-[#D4C3B2] p-5 sm:p-5.5 lg:p-6 flex flex-col justify-between items-center text-center">
                        <div className="w-full">
                          <div className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#551A0C]/10 text-[#551A0C] text-[8.5px] font-bold uppercase tracking-widest font-mono mb-2">
                            FLAT AIRPORT FARE
                          </div>

                          {car._airportBreakdown?.hasFare ? (
                            <>
                              <div className="text-2xl sm:text-3xl xl:text-[34px] font-heading font-black text-[#250903] leading-none tracking-tight mb-1">
                                ₹{flatFare.toLocaleString()}
                              </div>
                              <div className="text-[10px] text-[#8C6D53] italic font-editorial">
                                all inclusive • fixed tariff
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="text-2xl font-black text-[#A8988A] leading-none">—</div>
                              <div className="text-[9.5px] text-red-600 bg-red-50 border border-red-200 rounded-lg px-2 py-1 mt-1.5">
                                No fare configured
                              </div>
                            </>
                          )}
                        </div>

                        <div className="w-full mt-4">
                          <button
                            onClick={() => !isAlreadyBooked && handleBook(car, flatFare, extraText)}
                            disabled={isAlreadyBooked || !atZoneId || !car._airportBreakdown?.hasFare}
                            className={`w-full font-bold text-xs uppercase tracking-wider py-3.5 px-4 rounded-xl transition-all shadow-md ${
                              isAlreadyBooked || !atZoneId || !car._airportBreakdown?.hasFare
                                ? 'bg-[#E7DFD5] text-[#8C6D53] cursor-not-allowed'
                                : 'btn-luxury btn-luxury-shine bg-[#551A0C] hover:bg-[#451408] text-[#DFB574] border border-[#C89D5C]/60 shadow-lg shadow-[#551A0C]/25 hover:scale-[1.02] active:scale-95 cursor-pointer'
                            }`}
                          >
                            {isAlreadyBooked 
                              ? 'Already Booked' 
                              : !atZoneId 
                              ? 'Select Area First' 
                              : !car._airportBreakdown?.hasFare 
                              ? 'Not Available' 
                              : 'Reserve Transfer →'}
                          </button>

                          <div className="text-[10px] text-[#8C6D53] mt-2.5 flex items-center justify-center gap-1 font-medium">
                            <ShieldCheck size={13} className="text-[#C89D5C]" />
                            <span>Punctual Dabok (UDR) Fleet</span>
                          </div>
                        </div>
                      </div>

                    </div>
                  </div>
                );
              })}



              {/* Pagination Controls */}
              {totalPages > 1 && (
                <div className="flex justify-center items-center gap-2 mt-12 border-t border-[#D4C3B2] pt-8">
                  <button
                    onClick={() => {
                      setCurrentPage(prev => Math.max(1, prev - 1));
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    disabled={currentPage === 1}
                    className="w-10 h-10 rounded-xl border border-[#D4C3B2] bg-white flex items-center justify-center text-[#551A0C] hover:border-[#C89D5C] hover:text-[#551A0C] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-sm font-serif"
                  >
                    &larr;
                  </button>

                  {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                    <button
                      key={page}
                      onClick={() => {
                        setCurrentPage(page);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className={`w-10 h-10 rounded-xl border text-xs font-serif font-bold transition-all cursor-pointer shadow-sm ${currentPage === page
                        ? 'bg-[#551A0C] border-[#551A0C] text-[#DFB574] shadow-md'
                        : 'border-[#D4C3B2] bg-white text-[#551A0C] hover:border-[#C89D5C]'
                        }`}
                    >
                      {page}
                    </button>
                  ))}

                  <button
                    onClick={() => {
                      setCurrentPage(prev => Math.min(totalPages, prev + 1));
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    disabled={currentPage === totalPages}
                    className="w-10 h-10 rounded-xl border border-[#D4C3B2] bg-white flex items-center justify-center text-[#551A0C] hover:border-[#C89D5C] hover:text-[#551A0C] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-sm font-serif"
                  >
                    &rarr;
                  </button>
                </div>
              )}

            </div>
          </div>

        </div>

        {/* Mobile Route Configurator Drawer */}
        {isRouteConfigOpen && (
          <>
            <div
              className="fixed inset-0 bg-[#250903]/60 backdrop-blur-sm z-[100] lg:hidden"
              onClick={() => setIsRouteConfigOpen(false)}
            />
            <div className="fixed top-0 left-0 h-full w-full max-w-sm bg-gradient-to-b from-[#2A0E07] via-[#210A05] to-[#160501] border-r border-[#C89D5C]/35 shadow-2xl z-[101] flex flex-col lg:hidden font-serif">
              <div className="flex items-center justify-between p-6 border-b border-[#C89D5C]/25 shrink-0">
                <h2 className="font-bold text-sm text-[#FAF6F0] uppercase tracking-widest">Route Configurator</h2>
                <button
                  onClick={() => setIsRouteConfigOpen(false)}
                  className="w-9 h-9 rounded-full bg-[#170501]/80 border border-[#C89D5C]/35 flex items-center justify-center text-[#DFB574] hover:text-white transition-colors cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-6">
                {routeConfiguratorBody}
              </div>
              <div className="p-6 border-t border-[#C89D5C]/25 shrink-0">
                <button
                  onClick={() => setIsRouteConfigOpen(false)}
                  className="w-full btn-luxury-shine bg-gradient-to-r from-[#DFB574] to-[#C89D5C] text-[#240C06] px-4 py-3 rounded-xl text-[10px] font-extrabold uppercase tracking-widest shadow-md cursor-pointer border border-[#DFB574]/60"
                >
                  Done
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
