import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  HeartPulse,
  Mail,
  MapPin,
  MessageSquare,
  Navigation,
  PhoneCall,
  ShieldCheck,
  Smartphone,
  Truck,
  UserCheck,
  Wind,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type {
  AmbulanceCategory,
  AppView,
  PlatformSettings,
  TestimonialRecord,
} from '../types';
import { BrandMark } from './BrandMark';

interface LandingSectionsProps {
  settings: PlatformSettings;
  categories: AmbulanceCategory[];
  testimonials: TestimonialRecord[];
  onBookCategory: (slug: string) => void;
  onNavigate: (view: AppView) => void;
}

const DISPLAY_ROAD_SLUGS = ['road', 'bls', 'als', 'icu', 'oxygen', 'transfer'];

const SERVICE_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  road: Truck,
  bls: ShieldCheck,
  als: Activity,
  icu: HeartPulse,
  oxygen: Wind,
  transfer: Navigation,
};

export const LandingSections: React.FC<LandingSectionsProps> = ({
  settings,
  categories,
  testimonials,
  onBookCategory,
  onNavigate,
}) => {
  const [expandedServiceSlug, setExpandedServiceSlug] = useState<string | null>(null);
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);

  const [showReviewForm, setShowReviewForm] = useState(false);
  const [revBookingCode, setRevBookingCode] = useState('');
  const [revMobile, setRevMobile] = useState('');
  const [revAuthor, setRevAuthor] = useState('');
  const [revRole, setRevRole] = useState('Patient Family');
  const [revQuote, setRevQuote] = useState('');
  const [revStatus, setRevStatus] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [revSubmitting, setRevSubmitting] = useState(false);

  const displayedServices = DISPLAY_ROAD_SLUGS.map((slug) =>
    categories.find((c) => c.slug === slug)
  ).filter((c): c is AmbulanceCategory => Boolean(c));

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRevStatus(null);
    setRevSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/testimonials', {
        method: 'POST',
        body: {
          bookingCode: revBookingCode,
          mobile: revMobile,
          authorName: revAuthor,
          authorRole: revRole,
          quote: revQuote,
        },
      });
      setRevStatus({ type: 'ok', msg: res.message });
      setRevBookingCode('');
      setRevMobile('');
      setRevAuthor('');
      setRevQuote('');
    } catch (err) {
      setRevStatus({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Unable to submit review.',
      });
    } finally {
      setRevSubmitting(false);
    }
  };

  return (
    <>
      {/* D. ROAD AMBULANCE SERVICES ONLY */}
      <section id="services" className="bg-white py-16 sm:py-24 border-b border-slate-200">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-rose-600">
              Dedicated Road Fleet Across Haryana
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl [text-wrap:balance]">
              Our Road Ambulance Services
            </h2>
            <p className="mt-3 text-base text-slate-600 leading-relaxed">
              Specialized road ambulance units ready for rapid emergency response, critical care ICU transport, oxygen support, and scheduled inter-hospital road transfers.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {displayedServices.map((service, index) => {
              const Icon = SERVICE_ICON_MAP[service.slug] || Truck;
              const isExpanded = expandedServiceSlug === service.slug;

              return (
                <motion.article
                  key={service.id}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.35, delay: index * 0.04 }}
                  className={`flex flex-col overflow-hidden rounded-2xl border transition-colors ${
                    service.isActive
                      ? 'border-slate-200 bg-white hover:border-teal-300'
                      : 'border-slate-200 bg-slate-50/70 opacity-85'
                  }`}
                >
                  <div className="flex flex-1 flex-col p-6">
                    <div className="flex items-center justify-between gap-3">
                      <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-800 border border-teal-200">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-teal-800">
                          {service.shortCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {service.isActive ? 'Operational Road Unit' : 'Currently Inactive'}
                        </span>
                      </div>
                    </div>

                    <h3 className="mt-4 font-display text-xl font-bold text-slate-900">
                      {service.name}
                    </h3>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed flex-1">
                      {service.description}
                    </p>

                    {isExpanded && (
                      <div className="mt-4 border-t border-slate-200 pt-3 text-xs text-slate-600 space-y-1">
                        <p>
                          <strong className="text-slate-800">Equipment:</strong>{' '}
                          {service.equipmentSummary}
                        </p>
                        <p>
                          <strong className="text-slate-800">Tariff Structure:</strong>{' '}
                          {service.baseFareLabel}
                        </p>
                      </div>
                    )}

                    <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedServiceSlug(isExpanded ? null : service.slug)
                        }
                        className="text-xs font-semibold text-slate-700 hover:text-teal-800"
                      >
                        {isExpanded ? 'Hide Specifications' : 'Explore Service'}
                      </button>

                      {service.isActive ? (
                        <button
                          type="button"
                          onClick={() =>
                            onBookCategory(service.isBookable ? service.slug : 'bls')
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors"
                        >
                          Book Road Unit
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <span className="text-xs font-medium text-slate-500">
                          Unavailable
                        </span>
                      )}
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        </div>
      </section>

      {/* E. ABOUT OUR SERVICE (Founder moved to dedicated page) */}
      <section id="about" className="bg-slate-50 py-16 sm:py-24 border-b border-slate-200">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold tracking-wide text-teal-700">
                About {settings.brandName || 'JEEVAN24'}
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl [text-wrap:balance]">
                {settings.aboutHeading || 'Emergency Road Care for Everyone Who Needs It'}
              </h2>
              <p className="mt-5 text-base text-slate-600 leading-relaxed">
                {settings.aboutBody}
              </p>
              <p className="mt-4 text-base text-slate-600 leading-relaxed">
                Every partner driver completes document verification—Driving Licence, Vehicle Permit, Fitness Certificate, and Insurance—prior to Admin approval so families receive dependable road transport across Haryana.
              </p>

              <div className="mt-8 grid grid-cols-1 gap-6 border-t border-slate-200 pt-6 sm:grid-cols-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Direct Driver Coordination
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    Once a nearby road driver accepts your booking, you receive their direct contact number and vehicle registration immediately.
                  </p>
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Admin Escalation Safety Net
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    If no online driver claims a request promptly, central dispatch receives an alert to assign an available road unit manually.
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-7 space-y-5">
                <div className="flex items-center gap-3 text-teal-700">
                  <UserCheck className="w-6 h-6 shrink-0" />
                  <span className="text-xs font-semibold tracking-wide">
                    Founder & Leadership
                  </span>
                </div>
                <h3 className="font-display text-2xl font-bold text-slate-900">
                  Meet Founder {settings.founderName || 'Amit Kumar'}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Explore Amit Kumar&apos;s leadership records, Haryana road ambulance achievements, and direct contact details on the dedicated Founder page.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('founder')}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#071A1D] px-5 py-3 text-sm font-semibold text-white hover:bg-teal-900 transition-colors min-h-[44px]"
                >
                  Open Founder Page
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* F. HOW IT WORKS */}
      <section id="how-it-works" className="bg-white py-16 sm:py-24 border-b border-slate-200">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-rose-600">
              Dispatch Workflow
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              How It Works
            </h2>
            <p className="mt-3 text-base text-slate-600">
              Four clear steps from emergency request to hospital arrival.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                num: '01',
                title: 'Search or Request Road Ambulance',
                desc: 'Select Emergency Now for immediate dispatch or Schedule a Transfer for planned hospital road transport.',
              },
              {
                num: '02',
                title: 'Enter Pickup & Destination Details',
                desc: 'Provide patient name, mobile, house/village/district details, or capture GPS coordinates in one click.',
              },
              {
                num: '03',
                title: 'Nearby Road Driver Receives Alert',
                desc: 'Approved online drivers matching your road ambulance category receive an instant live dispatch alert.',
              },
              {
                num: '04',
                title: 'Driver Accepts & Contacts Patient',
                desc: 'The first driver to accept claims the booking atomically and calls the patient directly.',
              },
            ].map((step, idx) => (
              <motion.div
                key={step.num}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.35, delay: idx * 0.06 }}
                className="rounded-2xl border border-slate-200 bg-slate-50/60 p-6"
              >
                <span className="font-mono text-2xl font-bold text-rose-600 tabular-nums">
                  {step.num}
                </span>
                <h3 className="mt-4 font-display text-lg font-bold text-slate-900">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{step.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* G. WHY CHOOSE US */}
      <section className="bg-[#071A1D] py-16 sm:py-24 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-teal-300">
              Platform Advantages
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Why Families & Drivers Trust Us
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: Clock,
                title: 'Easy Online Booking',
                desc: 'Submit emergency or scheduled road ambulance requests in under 60 seconds without navigating confusing directories.',
              },
              {
                icon: Smartphone,
                title: 'Mobile-Friendly Experience',
                desc: 'Installable PWA built for Android, iPhone, tablets, and desktop screens with thumb-friendly controls.',
              },
              {
                icon: MapPin,
                title: 'Nearby Road Driver Network',
                desc: 'District-aware routing connects patients across all 22 Haryana districts with nearby active road ambulances.',
              },
              {
                icon: Truck,
                title: 'Multiple Road Ambulance Categories',
                desc: 'Dedicated Basic Life Support, Advanced Life Support, ICU, Oxygen, and Patient Transfer road vehicles.',
              },
              {
                icon: ShieldCheck,
                title: 'Transparent Booking Information',
                desc: 'Unique Booking IDs, verified driver vehicle numbers, and clear service category specifications.',
              },
              {
                icon: CheckCircle2,
                title: 'Simple Driver Onboarding',
                desc: 'Streamlined document verification workflow so verified road ambulance operators can start receiving trips.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-white/15 bg-white/5 p-6"
                >
                  <Icon className="h-5 w-5 text-teal-300" />
                  <h3 className="mt-4 font-display text-lg font-bold text-white">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm text-slate-300 leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* H. VERIFIED TESTIMONIALS */}
      <section className="bg-white py-16 sm:py-24 border-b border-slate-200">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-rose-600">
                Verified Patient & Family Feedback
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                Community Reviews
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Only genuine feedback submitted with a verified Booking ID is published here.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowReviewForm((prev) => !prev)}
              className="rounded-lg border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap self-start"
            >
              {showReviewForm ? 'Close Review Form' : 'Submit Verified Review'}
            </button>
          </div>

          {showReviewForm && (
            <form
              onSubmit={handleReviewSubmit}
              className="mt-8 rounded-2xl border border-slate-200 bg-slate-50 p-6 space-y-4"
            >
              <h3 className="font-display text-base font-bold text-slate-900">
                Submit Verified Booking Feedback
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                <input
                  type="text"
                  required
                  placeholder="Booking ID (e.g. J24-2026-...)"
                  value={revBookingCode}
                  onChange={(e) => setRevBookingCode(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono uppercase"
                />
                <input
                  type="tel"
                  required
                  placeholder="Booking Mobile Number"
                  value={revMobile}
                  onChange={(e) => setRevMobile(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="Your Full Name"
                  value={revAuthor}
                  onChange={(e) => setRevAuthor(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder="Role (e.g. Patient Family)"
                  value={revRole}
                  onChange={(e) => setRevRole(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <textarea
                rows={3}
                required
                placeholder="Share your real experience with road ambulance arrival and driver coordination..."
                value={revQuote}
                onChange={(e) => setRevQuote(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
              {revStatus && (
                <p
                  className={`text-xs font-medium ${
                    revStatus.type === 'ok' ? 'text-teal-700' : 'text-rose-600'
                  }`}
                >
                  {revStatus.msg}
                </p>
              )}
              <button
                type="submit"
                disabled={revSubmitting}
                className="rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {revSubmitting ? 'Submitting...' : 'Submit Review for Verification'}
              </button>
            </form>
          )}

          {testimonials.length === 0 ? (
            <div className="mt-10 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center">
              <p className="text-sm font-semibold text-slate-800">
                No published patient testimonials yet.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                We never display placeholder or fabricated reviews. Families who complete a trip can submit a verified review using their Booking ID.
              </p>
            </div>
          ) : (
            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
              {testimonials.map((t) => (
                <blockquote
                  key={t.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6"
                >
                  <p className="text-sm text-slate-700 leading-relaxed">“{t.quote}”</p>
                  <footer className="mt-5 border-t border-slate-100 pt-4">
                    <div className="font-display text-sm font-bold text-slate-900">
                      {t.authorName}
                    </div>
                    <div className="text-xs text-slate-500">
                      {t.authorRole} · {t.district}, Haryana · Verified Booking
                    </div>
                  </footer>
                </blockquote>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* I. CONTACT SECTION */}
      <section id="contact" className="bg-slate-50 py-16 sm:py-24 border-b border-slate-200">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="text-xs font-semibold tracking-wide text-rose-600">
                24/7 Dispatch & Partner Support
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900">
                Contact {settings.brandName || 'JEEVAN24'}
              </h2>
              <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                Reach our road ambulance coordination desk or driver onboarding support across Haryana. Contact numbers remain editable directly from Admin Settings.
              </p>
              <p className="mt-4 text-sm font-semibold text-slate-900">
                Founder: {settings.founderName || 'Amit Kumar'}
              </p>
              <p className="text-xs text-slate-500">{settings.serviceArea}</p>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <a
                href={`tel:${settings.primaryPhone}`}
                className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 hover:border-teal-300 transition-colors"
              >
                <PhoneCall className="mt-0.5 h-5 w-5 text-rose-600 shrink-0" />
                <div>
                  <span className="text-xs text-slate-500">Primary Emergency Phone</span>
                  <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {settings.primaryPhone}
                  </div>
                  <span className="mt-1 inline-block text-xs font-semibold text-rose-600">
                    Tap to Call Now
                  </span>
                </div>
              </a>

              <a
                href={`https://wa.me/91${settings.whatsappPhone.replace(/\D/g, '')}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 hover:border-teal-300 transition-colors"
              >
                <MessageSquare className="mt-0.5 h-5 w-5 text-teal-700 shrink-0" />
                <div>
                  <span className="text-xs text-slate-500">WhatsApp Coordination</span>
                  <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {settings.whatsappPhone}
                  </div>
                  <span className="mt-1 inline-block text-xs font-semibold text-teal-700">
                    Message on WhatsApp
                  </span>
                </div>
              </a>

              <a
                href={`mailto:${settings.contactEmail}`}
                className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 hover:border-teal-300 transition-colors sm:col-span-2"
              >
                <Mail className="mt-0.5 h-5 w-5 text-teal-700 shrink-0" />
                <div>
                  <span className="text-xs text-slate-500">Official Email & Service Region</span>
                  <div className="mt-1 text-base font-bold text-slate-900">
                    {settings.contactEmail}
                  </div>
                  <span className="text-xs text-slate-500">{settings.serviceArea}</span>
                </div>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* J. QUIET FOOTER */}
      <footer className="bg-[#041012] text-slate-300 py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
            <div className="max-w-sm">
              <div className="flex items-center gap-2.5">
                <BrandMark logoUrl={settings.logoUrl} size={30} />
                <span className="font-display text-base font-bold text-white">
                  {settings.brandName || 'JEEVAN24'}
                </span>
              </div>
              <p className="mt-3 text-xs text-slate-400 leading-relaxed">
                {settings.tagline || 'Emergency Ambulance Service, Just One Click Away.'}
              </p>
              <p className="mt-2 text-xs text-slate-500">
                Founder: {settings.founderName || 'Amit Kumar'} · Haryana, India
              </p>
            </div>

            <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 text-xs">
              <div className="space-y-2.5">
                <p className="font-semibold text-white">Platform</p>
                <a href="#about" className="block hover:text-white">
                  About Us
                </a>
                <button
                  type="button"
                  onClick={() => onNavigate('founder')}
                  className="block text-left hover:text-white"
                >
                  Founder Page
                </button>
                <a href="#services" className="block hover:text-white">
                  Road Ambulance Services
                </a>
                <a href="#contact" className="block hover:text-white">
                  Contact Us
                </a>
              </div>
              <div className="space-y-2.5">
                <p className="font-semibold text-white">Partner & Admin</p>
                <button
                  type="button"
                  onClick={() => onNavigate('driver')}
                  className="block text-left hover:text-white"
                >
                  Driver Registration
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('driver')}
                  className="block text-left hover:text-white"
                >
                  Driver Login
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="block text-left hover:text-white"
                >
                  Admin Login
                </button>
              </div>
              <div className="space-y-2.5">
                <p className="font-semibold text-white">Policies</p>
                <button
                  type="button"
                  onClick={() => setLegalModal('privacy')}
                  className="block text-left hover:text-white"
                >
                  Privacy Policy
                </button>
                <button
                  type="button"
                  onClick={() => setLegalModal('terms')}
                  className="block text-left hover:text-white"
                >
                  Terms and Conditions
                </button>
              </div>
            </div>
          </div>

          <div className="mt-10 border-t border-white/10 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
            <p>
              © {new Date().getFullYear()} {settings.brandName || 'JEEVAN24'}. All rights reserved.
            </p>
            <p>Road Ambulance Dispatch Network · Haryana, India</p>
          </div>
        </div>
      </footer>

      {/* Privacy & Terms Modal */}
      {legalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {legalModal === 'privacy' ? 'Privacy Policy' : 'Terms and Conditions'}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm text-slate-600 leading-relaxed">
              {legalModal === 'privacy' ? (
                <>
                  <p>
                    <strong>Patient Booking Information:</strong> Patient names, contact numbers, pickup addresses, and optional GPS coordinates are collected solely to dispatch nearby verified road ambulances and coordinate medical transport across Haryana.
                  </p>
                  <p>
                    <strong>Driver Documents & Confidentiality:</strong> Driving licences, vehicle permits, fitness certificates, insurance policies, and photographs uploaded by drivers are restricted to authorized platform administrators for compliance review.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    <strong>Dispatch Platform Role:</strong> {settings.brandName || 'JEEVAN24'} connects patients with independent verified road ambulance owners and drivers across Haryana.
                  </p>
                  <p>
                    <strong>Driver Account Verification:</strong> Partner accounts activate strictly after document verification and approval by an authorized administrator.
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
