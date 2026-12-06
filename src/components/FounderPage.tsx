import React from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  FileCheck2,
  Mail,
  MapPin,
  MessageSquare,
  PhoneCall,
  Radio,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import type { AppView, PlatformMilestones, PlatformSettings } from '../types';

interface FounderPageProps {
  settings: PlatformSettings;
  milestones: PlatformMilestones;
  onNavigate: (view: AppView, sectionId?: string) => void;
}

const ACHIEVEMENTS = [
  {
    badge: 'STATEWIDE NETWORK',
    title: 'Unified All 22 Districts of Haryana Under One Road Dispatch Grid',
    desc: 'Established district-level emergency and scheduled transfer coverage spanning urban hubs like Gurugram, Faridabad, Panipat, and rural tehsils across Haryana.',
  },
  {
    badge: 'ZERO-DELAY DISPATCH',
    title: 'Real-Time Atomic WebSocket Allocation & 45-Second Escalation Protocol',
    desc: 'Engineered single-driver atomic booking claims so two ambulances are never double-assigned, backed by an automatic 45-second central dispatch escalation safety net.',
  },
  {
    badge: 'SAFETY & COMPLIANCE',
    title: '4-Document Verified Driver Onboarding Standard',
    desc: 'Instituted mandatory manual review of Driving Licence, Vehicle Permit, Fitness Certificate, and Insurance prior to granting live patient dispatch access.',
  },
  {
    badge: 'DIRECT TRANSPARENCY',
    title: 'Zero-Middleman Patient-to-Driver Direct Calling',
    desc: 'Eliminated opaque call-center delays by revealing verified driver contact numbers and HR-registered vehicle numbers to patient families immediately upon acceptance.',
  },
  {
    badge: 'MOBILE ACCESSIBILITY',
    title: 'Installable JEEVAN24 Progressive Web App for Rural & Highway Access',
    desc: 'Built lightweight mobile-first PWA infrastructure with one-tap GPS coordinate capture so families on state highways can request road ambulances in seconds.',
  },
];

export const FounderPage: React.FC<FounderPageProps> = ({
  settings,
  milestones,
  onNavigate,
}) => {
  const founderName = settings.founderName || 'Amit Kumar';
  const brandName = settings.brandName || 'JEEVAN24';

  const recordCards = [
    {
      label: 'Districts Covered',
      value: `${milestones.districtsCovered}`,
      sub: 'All Haryana Districts',
      icon: MapPin,
    },
    {
      label: 'Road Fleet Categories',
      value: `${milestones.activeCategoriesCount || 5}+`,
      sub: 'BLS · ALS · ICU · O2 · Transfer',
      icon: Truck,
    },
    {
      label: 'Verified Active Drivers',
      value: `${milestones.verifiedDriversCount}`,
      sub: 'Live Approved Fleet',
      icon: ShieldCheck,
    },
    {
      label: 'Completed Road Trips',
      value: `${milestones.completedTripsCount}`,
      sub: 'Logged Platform Dispatches',
      icon: CheckCircle2,
    },
    {
      label: 'Document Verification',
      value: '4-Step',
      sub: 'DL · Permit · Fitness · Insurance',
      icon: FileCheck2,
    },
    {
      label: 'Dispatch Availability',
      value: '24×7',
      sub: '45s Central Escalation SLA',
      icon: Clock,
    },
  ];

  return (
    <div className="min-h-[calc(100vh-64px)] bg-slate-50">
      {/* Deep Medical Teal Header Banner */}
      <section className="bg-[#071A1D] py-14 sm:py-20 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => onNavigate('home', 'top')}
            className="inline-flex items-center gap-2 text-xs font-semibold text-teal-300 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Home
          </button>

          <div className="mt-6 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="lg:col-span-7 space-y-4"
            >
              <p className="text-xs font-semibold tracking-wide text-teal-300">
                Founder & Operations Director · Haryana, India
              </p>
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl [text-wrap:balance]">
                {founderName}
              </h1>
              <p className="text-base font-medium text-rose-300">
                Founder – {brandName}
              </p>
              <p className="text-base text-slate-200 leading-relaxed max-w-2xl">
                “Every minute during a road medical emergency matters. Through {brandName}, we built a transparent, dependable road ambulance dispatch bridge connecting Haryana families directly with verified local drivers.”
              </p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.45 }}
              className="lg:col-span-5"
            >
              <div className="overflow-hidden rounded-2xl border border-white/15 bg-slate-900 shadow-2xl">
                <div className="aspect-square w-full overflow-hidden">
                  <img
                    src="/src/assets/images/founder_amit_kumar_1796540584468.jpg"
                    alt={`${founderName}, Founder of ${brandName}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-top"
                  />
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Records & Operational Benchmarks */}
      <section className="border-b border-slate-200 bg-white py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-rose-600">
              Platform Records & Verified Benchmarks
            </p>
            <h2 className="mt-1.5 font-display text-2xl font-bold text-slate-900 sm:text-3xl">
              {founderName}&apos;s Operational Track Record
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {recordCards.map((rec) => {
              const Icon = rec.icon;
              return (
                <div
                  key={rec.label}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-500">{rec.label}</span>
                    <Icon className="h-4 w-4 text-teal-700 shrink-0" />
                  </div>
                  <div className="mt-3 font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
                    {rec.value}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-600 leading-snug">{rec.sub}</div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Achievements & Mission + Contact */}
      <section className="py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-12">
          {/* Achievements Grid */}
          <div>
            <div className="flex items-center gap-2 text-teal-700">
              <Award className="h-5 w-5" />
              <span className="text-xs font-semibold tracking-wide">
                Achievements & Leadership Milestones
              </span>
            </div>
            <h2 className="mt-2 font-display text-2xl font-bold text-slate-900 sm:text-3xl">
              Key Achievements Behind {brandName}
            </h2>

            <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {ACHIEVEMENTS.map((item, idx) => (
                <motion.div
                  key={item.title}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.3, delay: idx * 0.05 }}
                  className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold tracking-wider text-rose-600">
                        {item.badge}
                      </span>
                      <span className="font-mono text-xs text-slate-400 tabular-nums">
                        0{idx + 1}
                      </span>
                    </div>
                    <h3 className="mt-3 font-display text-base font-bold text-slate-900 leading-snug">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                  </div>
                </motion.div>
              ))}

              <div className="rounded-2xl border border-teal-800 bg-[#071A1D] p-6 text-white flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 text-teal-300">
                    <Radio className="h-4 w-4" />
                    <span className="font-mono text-[11px] font-bold tracking-wider">
                      HARYANA MISSION
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-lg font-bold text-white">
                    100% Dedicated Road Ambulance Platform
                  </h3>
                  <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                    Every feature of {brandName}—from GPS landmark detection to verified driver vehicle numbers—is built for real-world emergency road response across Haryana.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('home', 'booking-card')}
                  className="mt-5 w-full rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white hover:bg-rose-700 transition-colors"
                >
                  Open Live Booking Form
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-7 sm:p-9 space-y-5">
              <h2 className="font-display text-2xl font-bold text-slate-900">
                Why {founderName} Founded {brandName}
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                Across towns, villages, and highways in Haryana, families often lose critical minutes calling disconnected contacts to locate an available ambulance. {founderName} launched {brandName} to bring verified road ambulance drivers across all 22 districts into one responsive digital dispatch platform.
              </p>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                By keeping bookings simple—both for urgent roadside emergencies and scheduled inter-hospital road transfers—and verifying every partner driver’s licence, permit, fitness certificate, and insurance before activation, the platform prioritizes patient safety and direct driver communication.
              </p>

              <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="mt-0.5 h-5 w-5 text-teal-700 shrink-0" />
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Verified Road Fleet</h3>
                    <p className="mt-1 text-xs text-slate-600">
                      Every road ambulance driver undergoes compliance document checks before going online.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 text-teal-700 shrink-0" />
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Direct Coordination</h3>
                    <p className="mt-1 text-xs text-slate-600">
                      Instant driver contact details shared with patients as soon as a request is accepted.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Founder & Operations Desk
                </h3>
                <div className="space-y-3 text-sm">
                  <a
                    href={`tel:${settings.primaryPhone}`}
                    className="flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 hover:border-teal-600 transition-colors"
                  >
                    <PhoneCall className="h-4 w-4 text-rose-600 shrink-0" />
                    <div>
                      <span className="block text-xs text-slate-500">Primary Contact</span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {settings.primaryPhone}
                      </span>
                    </div>
                  </a>
                  <a
                    href={`https://wa.me/91${settings.whatsappPhone.replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 hover:border-teal-600 transition-colors"
                  >
                    <MessageSquare className="h-4 w-4 text-teal-700 shrink-0" />
                    <div>
                      <span className="block text-xs text-slate-500">WhatsApp Desk</span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {settings.whatsappPhone}
                      </span>
                    </div>
                  </a>
                  <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-3.5">
                    <Mail className="h-4 w-4 text-slate-600 shrink-0" />
                    <div>
                      <span className="block text-xs text-slate-500">Email</span>
                      <span className="font-medium text-slate-900">{settings.contactEmail}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-3.5">
                    <MapPin className="h-4 w-4 text-slate-600 shrink-0" />
                    <div>
                      <span className="block text-xs text-slate-500">Service Region</span>
                      <span className="font-medium text-slate-900">{settings.serviceArea}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('home', 'booking-card')}
                  className="w-full rounded-xl bg-rose-600 py-3.5 text-sm font-bold text-white hover:bg-rose-700 transition-colors min-h-[48px]"
                >
                  Book a Road Ambulance Now
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('driver')}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white py-3 text-sm font-semibold text-slate-900 hover:bg-slate-100 transition-colors min-h-[44px]"
                >
                  <Truck className="w-4 h-4 text-teal-700" />
                  Join as a Road Ambulance Driver
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
