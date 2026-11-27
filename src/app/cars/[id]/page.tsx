import { prisma } from '@/lib/prisma';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { ArrowLeft, Check, ChevronRight, Fuel, MapPin, Users, Cog, KeyRound, UserRound, Plane, Tag, Route, Gauge, Wallet } from 'lucide-react';
import UnifiedCarBookingSidebar from '@/components/UnifiedCarBookingSidebar';
import CarDetailsGallery from '@/components/CarDetailsGallery';
import VehicleCollections from '@/components/VehicleCollections';
import { generateCarMetadata, buildCarJsonLd, getSeoForPath } from '@/lib/seo';
import { getCarSlug, getCarDisplay } from '@/lib/utils';
import FloatingBackdrop from '@/components/FloatingBackdrop';
import MobileBookBar from './MobileBookBar';

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

export const revalidate = 300;

export async function generateStaticParams() {
  const cars = await prisma.car.findMany({
    select: { id: true, make: true, model: true }
  });
  
  const params: { id: string }[] = [];
  cars.forEach(car => {
    params.push({ id: car.id });
    params.push({ id: getCarSlug(car) });
  });
  
  return params;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return generateCarMetadata(id);
}

export default async function CarDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  // Try to find the car directly by CUID first
  let car = await prisma.car.findUnique({
    where: { id },
    include: {
      city: true,
      packages: {
        orderBy: { basePrice: 'asc' }
      }
    }
  });

  // If not found by CUID, try matching the slugified make + model
  if (!car) {
    const carsList = await prisma.car.findMany({
      select: { id: true, make: true, model: true }
    });
    const matchedCar = carsList.find(c => getCarSlug(c) === id);
    if (matchedCar) {
      car = await prisma.car.findUnique({
        where: { id: matchedCar.id },
        include: {
          city: true,
          packages: {
            orderBy: { basePrice: 'asc' }
          }
        }
      });
    }
  }

  const [cities, taxiSettings, airportZones, selfDriveLocations] = await Promise.all([
    prisma.city.findMany({ orderBy: { name: 'asc' } }),
    prisma.taxiFareSetting.findMany(),
    prisma.airportZone.findMany({ include: { fares: true } }),
    prisma.selfDriveLocation.findMany({ orderBy: { order: 'asc' } })
  ]);

  if (!car) {
    notFound();
  }

  const relatedCars = await prisma.car.findMany({
    where: {
      category: car.category,
      id: { not: car.id },
    },
    take: 10,
    include: {
      city: true,
      packages: {
        orderBy: { basePrice: 'asc' }
      }
    },
  });

  const carJsonLd = buildCarJsonLd(car);

  const display = getCarDisplay(car);
  const categoryLabel = (car.category || '').replace(/\bClass\b/gi, '').trim();
  const services: { icon: React.ReactNode; label: string }[] = [];
  if (car.serviceTypes?.includes('SELF_DRIVE')) services.push({ icon: <KeyRound size={13} />, label: 'Self-drive' });
  if (car.serviceTypes?.some((t: string) => t === 'WITH_DRIVER' || t === 'TAXI')) services.push({ icon: <UserRound size={13} />, label: 'With driver' });
  if (car.serviceTypes?.includes('AIRPORT_TRANSFER')) services.push({ icon: <Plane size={13} />, label: 'Airport transfer' });

  const specs = [
    { icon: <Users size={20} />, label: 'Capacity', value: `${car.seatingCapacity} seats` },
    { icon: <Fuel size={20} />, label: 'Fuel', value: car.fuelType },
    { icon: <Cog size={20} />, label: 'Transmission', value: (car.transmission || '').replace(' Gearbox', '') },
    ...(categoryLabel ? [{ icon: <Tag size={20} />, label: 'Category', value: categoryLabel }] : []),
    ...(car.city?.name ? [{ icon: <MapPin size={20} />, label: 'Based in', value: car.city.name }] : []),
  ];

  const features: string[] = (car.features || []).filter(Boolean);
  const hasOverview = !!car.content && car.content.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim().length > 0;
  const unitOf = (pkg: any) => (pkg.type === 'KM' ? 'km' : 'hr');

  return (
    <div className="relative isolate overflow-x-clip border-t border-[#E7DFD5] bg-[#FAF6F0] pb-28 pt-32 font-serif text-[#250903] lg:pb-24">
      <FloatingBackdrop tone="light" variant="a" road={false} subtle />
      {carJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: carJsonLd }}
        />
      )}
      <div className="container mx-auto px-4">

        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="mb-10 flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[#8C6D53]">
          <Link href="/self-drive" className="flex items-center gap-1.5 transition-colors hover:text-[#551A0C]">
            <ArrowLeft size={12} className="text-[#C89D5C]" /> Back to fleet
          </Link>
          <ChevronRight size={10} className="mx-1 text-[#C89D5C] opacity-60" />
          <span className="text-[#551A0C]">{display.full}</span>
        </nav>

        <div className="grid grid-cols-1 gap-12 lg:grid-cols-3 lg:gap-14">

          {/* Main content */}
          <div className="space-y-16 lg:col-span-2">

            {/* Header */}
            <header>
              <div className="mb-5 flex flex-wrap items-center gap-2">
                {categoryLabel && (
                  <span className="rounded-full bg-[#551A0C] px-4 py-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#DFB574]">{categoryLabel}</span>
                )}
                {services.map((sv) => (
                  <span key={sv.label} className="flex items-center gap-1.5 rounded-full border border-[#C89D5C]/40 bg-[#FEFBF8] px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-[#551A0C]">
                    <span className="text-[#C89D5C]">{sv.icon}</span> {sv.label}
                  </span>
                ))}
                <span className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest ${car.availability ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-700/20' : 'bg-amber-50 text-amber-800 ring-1 ring-amber-700/20'}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${car.availability ? 'bg-emerald-600' : 'bg-amber-600'}`} />
                  {car.availability ? 'Available' : 'Currently booked'}
                </span>
              </div>

              {display.brand && (
                <div className="mb-2 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.3em] text-[#C89D5C]">
                  <span className="h-px w-8 bg-[#C89D5C]" /> {display.brand}
                </div>
              )}
              <h1 className="font-heading text-5xl font-black leading-[0.95] tracking-tight text-[#551A0C] md:text-7xl">
                {display.name}
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-[#6A5749]">
                {car.seatingCapacity} seats, {String(car.fuelType || '').toLowerCase()} power and {(car.transmission || '').replace(' Gearbox', '').toLowerCase()} transmission
                {car.city?.name ? `, ready in ${car.city.name}` : ''}.
              </p>
            </header>

            {/* Gallery */}
            <CarDetailsGallery mainImage={car.image} galleryJson={car.gallery} alt={display.full} />

            {/* Spec sheet */}
            <section aria-labelledby="specs-h">
              <h2 id="specs-h" className="mb-7 flex items-center gap-3 font-heading text-2xl font-extrabold tracking-tight text-[#551A0C]">
                <span className="h-px w-8 bg-[#C89D5C]" /> At a glance
              </h2>
              <dl className="grid grid-cols-2 gap-4 md:grid-cols-3">
                {specs.map((sp) => (
                  <div key={sp.label} className="group rounded-3xl border border-[#E7DFD5] bg-[#FFFDFA] p-6 transition-all duration-300 hover:-translate-y-1 hover:border-[#C89D5C] hover:shadow-[0_18px_40px_-22px_rgba(85,26,12,0.45)]">
                    <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FFF4DF] to-[#F0DDB8] text-[#8A5A1F] shadow-inner">{sp.icon}</span>
                    <dt className="text-[10px] font-bold uppercase tracking-widest text-[#8C6D53]">{sp.label}</dt>
                    <dd className="mt-1 font-heading text-lg font-extrabold capitalize text-[#250903]">{sp.value}</dd>
                  </div>
                ))}
              </dl>
            </section>

            {/* Plans & inclusions (real package data) */}
            {car.packages.length > 0 && (
              <section aria-labelledby="plans-h">
                <h2 id="plans-h" className="mb-7 flex items-center gap-3 font-heading text-2xl font-extrabold tracking-tight text-[#551A0C]">
                  <span className="h-px w-8 bg-[#C89D5C]" /> Plans &amp; inclusions
                </h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  {car.packages.map((pkg, i) => (
                    <div key={pkg.id} className="relative overflow-hidden rounded-3xl border border-[#E7DFD5] bg-[#FFFDFA] p-6">
                      <span aria-hidden className="pointer-events-none absolute -right-2 -top-5 select-none font-heading text-[90px] font-black leading-none text-transparent [-webkit-text-stroke:1px_rgba(200,157,92,0.25)]">{String(i + 1).padStart(2, '0')}</span>
                      <div className="relative">
                        <div className="text-[10px] font-bold uppercase tracking-widest text-[#8C6D53]">{pkg.name}</div>
                        <div className="mt-1 font-heading text-3xl font-black text-[#551A0C]">{inr(pkg.basePrice)}</div>
                        <ul className="mt-5 space-y-2.5 text-[13px] text-[#350E05]">
                          {pkg.limitValue ? (
                            <li className="flex items-center gap-2.5"><Route size={14} className="text-[#C89D5C]" /> {pkg.limitValue} {unitOf(pkg)} included</li>
                          ) : null}
                          {pkg.extraChargePerUnit ? (
                            <li className="flex items-center gap-2.5"><Gauge size={14} className="text-[#C89D5C]" /> {inr(pkg.extraChargePerUnit)} per extra {unitOf(pkg)}</li>
                          ) : null}
                          {pkg.deposit > 0 ? (
                            <li className="flex items-center gap-2.5"><Wallet size={14} className="text-[#C89D5C]" /> {inr(pkg.deposit)} refundable deposit</li>
                          ) : null}
                        </ul>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Features */}
            {features.length > 0 && (
              <section aria-labelledby="feat-h">
                <h2 id="feat-h" className="mb-7 flex items-center gap-3 font-heading text-2xl font-extrabold tracking-tight text-[#551A0C]">
                  <span className="h-px w-8 bg-[#C89D5C]" /> Features
                </h2>
                <ul className="flex flex-wrap gap-3">
                  {features.map((feature) => (
                    <li key={feature} className="flex items-center gap-2.5 rounded-full border border-[#E7DFD5] bg-[#FFFDFA] py-2.5 pl-3 pr-5 text-sm font-semibold text-[#551A0C] transition-colors hover:border-[#C89D5C]">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#551A0C] text-[#DFB574]"><Check size={13} strokeWidth={3} /></span>
                      {feature}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Overview: admin-authored rich text, shown only when it has real text */}
            {hasOverview && (
              <section aria-labelledby="ov-h">
                <h2 id="ov-h" className="mb-7 flex items-center gap-3 font-heading text-2xl font-extrabold tracking-tight text-[#551A0C]">
                  <span className="h-px w-8 bg-[#C89D5C]" /> About this vehicle
                </h2>
                <div
                  className="prose max-w-none text-[15px] leading-relaxed text-[#6A5749] prose-headings:text-[#551A0C] prose-strong:text-[#250903] prose-a:text-[#551A0C]"
                  dangerouslySetInnerHTML={{ __html: car.content as string }}
                />
              </section>
            )}
          </div>

          {/* Booking card (column spans the full row so the card can stay sticky) */}
          <div id="booking" className="scroll-mt-28 lg:col-span-1">
            <Suspense fallback={<div className="animate-pulse rounded-3xl border border-[#E7DFD5] bg-[#FEFBF8] p-8 text-center text-xs uppercase tracking-widest text-[#8C6D53]">Loading booking options...</div>}>
              <UnifiedCarBookingSidebar
                car={car}
                packages={car.packages}
                taxiSettings={taxiSettings}
                airportZones={airportZones}
                selfDriveLocations={selfDriveLocations}
                airportName={cities.find(c => c.name === 'Udaipur')?.airportName || 'the Airport'}
              />
            </Suspense>
          </div>
        </div>
      </div>

      {/* Related vehicles (full-bleed dark section) */}
      {relatedCars.length > 0 && (
        <div className="mt-24">
          <VehicleCollections
            cars={relatedCars}
            title={<>YOU MAY ALSO <span className="font-editorial italic font-normal text-[#DFB574] lowercase">like</span></>}
            subtitle="More in this category"
            description="Other vehicles from the same category, ready for your journey."
            hideTabs={true}
          />
        </div>
      )}

      <MobileBookBar car={car} />
    </div>
  );
}
