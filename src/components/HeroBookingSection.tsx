import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  LocateFixed,
  MapPin,
  PhoneCall,
  Search,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { HARYANA_DISTRICTS } from '../data/haryanaDistricts';
import { apiRequest } from '../lib/api';
import type { AmbulanceCategory, AppView, BookingRecord, PlatformSettings } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface HeroBookingSectionProps {
  settings: PlatformSettings;
  categories: AmbulanceCategory[];
  selectedCategorySlug: string;
  onSelectCategorySlug: (slug: string) => void;
  onNavigate: (view: AppView) => void;
}

interface AssignedDriverInfo {
  fullName: string;
  mobile: string;
  vehicleNumber: string;
  ambulanceType: string;
  district: string;
}

const HERO_SLIDES = [
  {
    src: '/src/assets/images/hero_ambulance_highway_1796540583967.jpg',
    caption: '24/7 Highway Emergency Road Ambulance · Haryana',
  },
  {
    src: '/src/assets/images/service_road_ambulance_1796540583920.jpg',
    caption: 'Equipped BLS, ALS, ICU & Oxygen Road Units',
  },
];

export const HeroBookingSection: React.FC<HeroBookingSectionProps> = ({
  settings,
  categories,
  selectedCategorySlug,
  onSelectCategorySlug,
  onNavigate,
}) => {
  const bookableCategories = categories.filter(
    (c) => c.isActive && c.isBookable && c.slug !== 'air' && c.slug !== 'train'
  );

  const [heroImgIdx, setHeroImgIdx] = useState(0);
  const [tab, setTab] = useState<'emergency' | 'scheduled' | 'track'>('emergency');
  const [patientName, setPatientName] = useState('');
  const [mobile, setMobile] = useState('');
  const [houseNumber, setHouseNumber] = useState('');
  const [village, setVillage] = useState('');
  const [district, setDistrict] = useState<string>('Gurugram');
  const [pickupAddress, setPickupAddress] = useState('');
  const [pickupLocation, setPickupLocation] = useState('');
  const [destinationAddress, setDestinationAddress] = useState('');
  const [scheduledFor, setScheduledFor] = useState('');
  const [instructions, setInstructions] = useState('');
  const [coords, setCoords] = useState<{ lat: string; lng: string } | null>(null);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoMessage, setGeoMessage] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [confirmedBooking, setConfirmedBooking] = useState<BookingRecord | null>(null);
  const [notifiedCount, setNotifiedCount] = useState<number>(0);
  const [assignedDriver, setAssignedDriver] = useState<AssignedDriverInfo | null>(null);

  const [trackCode, setTrackCode] = useState('');
  const [trackMobile, setTrackMobile] = useState('');
  const [trackError, setTrackError] = useState('');
  const [trackLoading, setTrackLoading] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setHeroImgIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (
      bookableCategories.length > 0 &&
      !bookableCategories.some((c) => c.slug === selectedCategorySlug)
    ) {
      onSelectCategorySlug(bookableCategories[0].slug);
    }
  }, [bookableCategories, selectedCategorySlug, onSelectCategorySlug]);

  useEffect(() => {
    if (!confirmedBooking) return;
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const wsUrl = `${protocol}://${window.location.host}/ws?bookingCode=${encodeURIComponent(
      confirmedBooking.bookingCode
    )}&mobile=${encodeURIComponent(confirmedBooking.mobile)}`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.event === 'booking:taken' && msg.payload?.bookingCode === confirmedBooking.bookingCode) {
          setConfirmedBooking((prev) =>
            prev ? { ...prev, status: 'accepted', assignedDriverId: msg.payload.assignedDriverId } : prev
          );
          if (msg.payload.assignedDriver) {
            setAssignedDriver(msg.payload.assignedDriver);
          }
        } else if (
          msg.event === 'booking:status' &&
          msg.payload?.bookingCode === confirmedBooking.bookingCode
        ) {
          setConfirmedBooking((prev) =>
            prev ? { ...prev, status: msg.payload.status } : prev
          );
        }
      } catch {
        // ignore parse errors
      }
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [confirmedBooking?.bookingCode, confirmedBooking?.mobile]);

  const handleDetectLocation = () => {
    setGeoMessage('');
    if (!('geolocation' in navigator)) {
      setGeoMessage('Location detection is not supported by this browser.');
      return;
    }
    setGeoLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        setCoords({ lat, lng });
        setPickupLocation((prev) =>
          prev ? `${prev} (GPS: ${lat}, ${lng})` : `GPS Coordinates: ${lat}, ${lng}`
        );
        setGeoMessage(`GPS location captured (${lat}, ${lng})`);
        setGeoLoading(false);
      },
      () => {
        setGeoMessage('Location permission denied. Please type your landmark or address.');
        setGeoLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);

    try {
      const data = await apiRequest<{
        booking: BookingRecord;
        notifiedDriversCount: number;
      }>('/api/bookings', {
        method: 'POST',
        body: {
          patientName,
          mobile,
          bookingMode: tab === 'scheduled' ? 'scheduled' : 'emergency',
          scheduledFor: tab === 'scheduled' ? scheduledFor : null,
          houseNumber,
          village,
          district,
          pickupAddress,
          pickupLocation: pickupLocation || `${village ? village + ', ' : ''}${district}`,
          destinationAddress,
          ambulanceType: selectedCategorySlug,
          instructions,
          latitude: coords?.lat || null,
          longitude: coords?.lng || null,
        },
      });
      setConfirmedBooking(data.booking);
      setNotifiedCount(data.notifiedDriversCount);
      setAssignedDriver(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to submit booking.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrackBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError('');
    setTrackLoading(true);
    try {
      const data = await apiRequest<{
        booking: BookingRecord;
        assignedDriver: AssignedDriverInfo | null;
      }>(
        `/api/bookings/track/${encodeURIComponent(trackCode.trim())}?mobile=${encodeURIComponent(
          trackMobile.trim()
        )}`
      );
      setConfirmedBooking(data.booking);
      setAssignedDriver(data.assignedDriver);
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : 'Booking not found.');
    } finally {
      setTrackLoading(false);
    }
  };

  const statusTextMap: Record<BookingRecord['status'], string> = {
    pending: 'Searching & Notifying Nearby Road Drivers',
    unassigned_escalated: 'Escalated to Central Dispatch Team',
    accepted: 'Road Ambulance Driver Assigned',
    en_route: 'Road Ambulance En Route to Pickup',
    completed: 'Trip Completed',
    cancelled: 'Booking Cancelled',
  };

  return (
    <section
      id="top"
      className="relative overflow-hidden bg-[#071A1D] text-white"
    >
      {/* Minimal 2-Image Background Road Ambulance Slider + Measured Contrast Scrim */}
      <div className="absolute inset-0">
        <AnimatePresence mode="wait">
          <motion.img
            key={HERO_SLIDES[heroImgIdx].src}
            src={HERO_SLIDES[heroImgIdx].src}
            alt={HERO_SLIDES[heroImgIdx].caption}
            referrerPolicy="no-referrer"
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.42 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.9 }}
            className="h-full w-full object-cover object-center"
          />
        </AnimatePresence>
        <div className="absolute inset-0 bg-gradient-to-r from-[#071A1D]/95 via-[#071A1D]/82 to-[#071A1D]/68" />
        <motion.div
          aria-hidden="true"
          animate={{ opacity: [0.12, 0.28, 0.12] }}
          transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full bg-rose-600/25 blur-3xl"
        />
        <motion.div
          aria-hidden="true"
          animate={{ opacity: [0.1, 0.24, 0.1] }}
          transition={{ duration: 4, delay: 2, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute top-1/3 right-0 h-80 w-80 rounded-full bg-teal-400/20 blur-3xl"
        />
      </div>

      {/* Announcement Strip */}
      {settings.announcement && (
        <div className="relative z-10 border-b border-white/10 bg-[#041012]/70">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-2 text-xs text-slate-200 sm:px-6 lg:px-8">
            <p className="truncate">{settings.announcement}</p>
            <span className="hidden sm:inline font-mono text-teal-300 shrink-0">
              {settings.serviceArea}
            </span>
          </div>
        </div>
      )}

      <div className="relative z-10 mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
          {/* Left Hero Content */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6 lg:pt-4"
          >
            <p className="text-xs font-medium tracking-wide text-teal-300">
              Haryana Road Ambulance Network · All 22 Districts Covered · 24/7 Dispatch
            </p>

            <h1
              className="mt-4 font-display font-extrabold tracking-tight text-white [text-wrap:balance]"
              style={{ fontSize: 'clamp(2.25rem, 4vw, 3.75rem)', lineHeight: 1.08 }}
            >
              {settings.heroTitle || 'YOUR ROAD AMBULANCE, JUST ONE CLICK AWAY.'}
            </h1>

            <p className="mt-5 max-w-xl text-base sm:text-lg text-slate-200 leading-relaxed">
              {settings.heroSubtitle ||
                'Fast, reliable and convenient road ambulance booking across Haryana.'}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('driver')}
                className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 shadow-sm hover:bg-slate-100 transition-colors min-h-[44px]"
              >
                <Truck className="w-4 h-4 text-teal-700" />
                Become a Driver Partner
              </button>
              <a
                href={`tel:${settings.primaryPhone}`}
                className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/15 transition-colors min-h-[44px]"
              >
                <PhoneCall className="w-4 h-4 text-rose-400" />
                Direct Helpline: {settings.primaryPhone}
              </a>
              <PWAInstallButton variant="light" />
            </div>

            <dl className="mt-10 grid grid-cols-1 gap-6 border-t border-white/15 pt-8 sm:grid-cols-3">
              <div>
                <dt className="text-xs text-slate-300">Road Coverage</dt>
                <dd className="mt-1 font-display text-lg font-bold text-white">
                  All 22 Districts
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-300">Booking Modes</dt>
                <dd className="mt-1 font-display text-lg font-bold text-white">
                  Emergency & Transfer
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-300">Dispatch Fleet</dt>
                <dd className="mt-1 font-display text-lg font-bold text-white">
                  100% Road Units
                </dd>
              </div>
            </dl>

            {/* Subtle Background Slider Controls */}
            <div className="mt-8 flex items-center justify-between gap-4 rounded-xl border border-white/15 bg-[#041012]/65 px-4 py-2.5 backdrop-blur-sm">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="font-mono text-[11px] font-semibold text-teal-300 tabular-nums shrink-0">
                  0{heroImgIdx + 1}/0{HERO_SLIDES.length}
                </span>
                <span className="truncate text-xs text-slate-200">
                  {HERO_SLIDES[heroImgIdx].caption}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setHeroImgIdx((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)
                  }
                  aria-label="Previous background image"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 text-white hover:bg-white/10 transition-colors"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setHeroImgIdx((prev) => (prev + 1) % HERO_SLIDES.length)}
                  aria-label="Next background image"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 text-white hover:bg-white/10 transition-colors"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </motion.div>

          {/* Right Glassmorphism Booking Card */}
          <motion.div
            id="booking-card"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08 }}
            className="lg:col-span-6 rounded-2xl border border-white/20 bg-white/95 p-5 sm:p-7 text-slate-900 shadow-2xl backdrop-blur-xl"
          >
            {confirmedBooking ? (
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                  <div>
                    <p className="text-xs font-semibold text-teal-700 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      Road Ambulance Booking Registered
                    </p>
                    <h2 className="mt-1 font-display text-2xl font-bold text-slate-900 font-mono tabular-nums">
                      {confirmedBooking.bookingCode}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmedBooking(null);
                      setAssignedDriver(null);
                    }}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    New Booking
                  </button>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span>Current Status</span>
                    <span className="font-mono uppercase">{confirmedBooking.bookingMode}</span>
                  </div>
                  <p className="text-base font-bold text-slate-900">
                    {statusTextMap[confirmedBooking.status]}
                  </p>
                  {confirmedBooking.status === 'pending' && (
                    <p className="text-xs text-slate-600">
                      Request saved and sent to {notifiedCount} online eligible road driver(s) in our network. Admin central dispatch is also alerted.
                    </p>
                  )}
                </div>

                {assignedDriver ? (
                  <div className="rounded-xl border border-teal-200 bg-teal-50 p-4 space-y-2">
                    <p className="text-xs font-semibold text-teal-800 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4" />
                      Assigned Road Ambulance & Driver
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-slate-900">
                      <div>
                        <span className="text-xs text-slate-500 block">Driver Name</span>
                        <span className="font-semibold">{assignedDriver.fullName}</span>
                      </div>
                      <div>
                        <span className="text-xs text-slate-500 block">Vehicle Number</span>
                        <span className="font-mono font-semibold">{assignedDriver.vehicleNumber}</span>
                      </div>
                    </div>
                    <a
                      href={`tel:${assignedDriver.mobile}`}
                      className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
                    >
                      <PhoneCall className="w-4 h-4" />
                      Call Assigned Driver ({assignedDriver.mobile})
                    </a>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-xs text-slate-600">
                    <span>Need urgent coordination right away?</span>
                    <a
                      href={`tel:${settings.primaryPhone}`}
                      className="font-semibold text-rose-600 hover:underline whitespace-nowrap"
                    >
                      Call {settings.primaryPhone}
                    </a>
                  </div>
                )}

                <dl className="grid grid-cols-2 gap-3 text-xs border-t border-slate-200 pt-4">
                  <div>
                    <dt className="text-slate-500">Patient</dt>
                    <dd className="font-semibold text-slate-900">{confirmedBooking.patientName}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Road Category</dt>
                    <dd className="font-semibold text-slate-900 uppercase">
                      {confirmedBooking.ambulanceType}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-slate-500">Pickup</dt>
                    <dd className="font-medium text-slate-800">
                      {confirmedBooking.houseNumber ? `H.No ${confirmedBooking.houseNumber}, ` : ''}
                      {confirmedBooking.village ? `${confirmedBooking.village}, ` : ''}
                      {confirmedBooking.pickupAddress} ({confirmedBooking.district})
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-slate-500">Destination</dt>
                    <dd className="font-medium text-slate-800">
                      {confirmedBooking.destinationAddress}
                    </dd>
                  </div>
                </dl>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setTab('emergency')}
                    className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap min-h-[40px] ${
                      tab === 'emergency'
                        ? 'bg-rose-600 text-white shadow-sm'
                        : 'text-slate-700 hover:text-slate-950'
                    }`}
                  >
                    Emergency Now
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('scheduled')}
                    className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap min-h-[40px] ${
                      tab === 'scheduled'
                        ? 'bg-teal-700 text-white shadow-sm'
                        : 'text-slate-700 hover:text-slate-950'
                    }`}
                  >
                    Schedule a Transfer
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('track')}
                    className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap min-h-[40px] ${
                      tab === 'track'
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    Track ID
                  </button>
                </div>

                {tab === 'track' ? (
                  <form onSubmit={handleTrackBooking} className="mt-5 space-y-4">
                    <div>
                      <h2 className="font-display text-lg font-bold text-slate-900">
                        Track Road Ambulance Booking
                      </h2>
                      <p className="text-xs text-slate-500">
                        Enter your Booking ID and the mobile number used during booking.
                      </p>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Booking ID
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. J24-2026-12345"
                        value={trackCode}
                        onChange={(e) => setTrackCode(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono uppercase focus:border-teal-700 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Patient Mobile Number
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="10-digit mobile number"
                        value={trackMobile}
                        onChange={(e) => setTrackMobile(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-teal-700 focus:outline-none"
                      />
                    </div>
                    {trackError && (
                      <p className="flex items-center gap-1.5 text-xs font-medium text-rose-600">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        {trackError}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={trackLoading}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 min-h-[44px]"
                    >
                      <Search className="w-4 h-4" />
                      {trackLoading ? 'Checking Status...' : 'Check Live Status'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleBookingSubmit} className="mt-5 space-y-3.5">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Patient Full Name *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="Full name"
                          value={patientName}
                          onChange={(e) => setPatientName(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Mobile Number *
                        </label>
                        <input
                          type="tel"
                          required
                          placeholder="10-digit mobile"
                          value={mobile}
                          onChange={(e) => setMobile(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono focus:border-teal-700 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          House No.
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. 42 / Sec 14"
                          value={houseNumber}
                          onChange={(e) => setHouseNumber(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Village / Locality
                        </label>
                        <input
                          type="text"
                          placeholder="Village or town"
                          value={village}
                          onChange={(e) => setVillage(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          District *
                        </label>
                        <select
                          value={district}
                          onChange={(e) => setDistrict(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        >
                          {HARYANA_DISTRICTS.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Pickup Address *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Street, ward, or nearest road"
                        value={pickupAddress}
                        onChange={(e) => setPickupAddress(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-semibold text-slate-700">
                          Pickup Location / Landmark
                        </label>
                        <button
                          type="button"
                          onClick={handleDetectLocation}
                          disabled={geoLoading}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
                        >
                          <LocateFixed className="w-3.5 h-3.5" />
                          {geoLoading ? 'Detecting...' : 'Detect GPS'}
                        </button>
                      </div>
                      <div className="relative">
                        <MapPin className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                        <input
                          type="text"
                          placeholder="Landmark or GPS coordinates"
                          value={pickupLocation}
                          onChange={(e) => setPickupLocation(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                      </div>
                      {geoMessage && (
                        <p className="mt-1 text-[11px] text-slate-500">{geoMessage}</p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Destination Hospital / Address *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="Hospital name & city"
                          value={destinationAddress}
                          onChange={(e) => setDestinationAddress(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Road Ambulance Type *
                        </label>
                        <select
                          value={selectedCategorySlug}
                          onChange={(e) => onSelectCategorySlug(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        >
                          {bookableCategories.map((cat) => (
                            <option key={cat.slug} value={cat.slug}>
                              {cat.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {tab === 'scheduled' && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Preferred Date & Time *
                        </label>
                        <div className="relative">
                          <CalendarClock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                          <input
                            type="datetime-local"
                            required
                            value={scheduledFor}
                            onChange={(e) => setScheduledFor(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Additional Medical Instructions
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Oxygen requirement, floor access, stretcher or patient condition notes"
                        value={instructions}
                        onChange={(e) => setInstructions(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                      />
                    </div>

                    {formError && (
                      <p className="flex items-center gap-1.5 text-xs font-medium text-rose-600">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        {formError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={submitting || bookableCategories.length === 0}
                      className={`w-full rounded-xl px-5 py-3.5 text-sm font-bold text-white shadow-md transition-colors min-h-[48px] disabled:opacity-60 ${
                        tab === 'scheduled'
                          ? 'bg-teal-700 hover:bg-teal-800'
                          : 'bg-rose-600 hover:bg-rose-700'
                      }`}
                    >
                      {submitting
                        ? 'Dispatching Road Ambulance...'
                        : tab === 'scheduled'
                        ? 'Schedule Road Ambulance'
                        : 'Book Emergency Road Ambulance'}
                    </button>
                  </form>
                )}
              </>
            )}
          </motion.div>
        </div>
      </div>
    </section>
  );
};
