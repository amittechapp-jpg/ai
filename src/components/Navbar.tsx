import React, { useState } from 'react';
import { Menu, PhoneCall, X } from 'lucide-react';
import type { AppView, PlatformSettings } from '../types';
import { BrandMark } from './BrandMark';

interface NavbarProps {
  settings: PlatformSettings;
  activeView: AppView;
  onNavigate: (view: AppView, sectionId?: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ settings, activeView, onNavigate }) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNavClick = (view: AppView, sectionId?: string) => {
    setMobileOpen(false);
    onNavigate(view, sectionId);
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200/90 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-4 py-3 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line Brand Title */}
        <button
          type="button"
          onClick={() => handleNavClick('home', 'top')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded-md"
        >
          <BrandMark logoUrl={settings.logoUrl} size={32} />
          <span className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            {settings.brandName || 'JEEVAN24'}
          </span>
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden lg:flex items-center gap-5 text-[13px] font-medium text-slate-600"
        >
          <button
            type="button"
            onClick={() => handleNavClick('home', 'top')}
            className={`hover:text-teal-800 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1 ${
              activeView === 'home' ? 'text-teal-900 font-semibold' : ''
            }`}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('home', 'services')}
            className="hover:text-teal-800 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1"
          >
            Road Services
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('home', 'booking-card')}
            className="hover:text-teal-800 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1"
          >
            Book Now
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('founder')}
            className={`hover:text-teal-800 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1 ${
              activeView === 'founder' ? 'text-teal-700 font-semibold' : ''
            }`}
          >
            Founder
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('home', 'contact')}
            className="hover:text-teal-800 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1"
          >
            Contact
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('driver')}
            className={`hover:text-teal-800 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 py-1 ${
              activeView === 'driver' ? 'text-rose-600 font-semibold' : ''
            }`}
          >
            Driver Login
          </button>
        </nav>

        {/* Zone 3: Single Primary Emergency Call Action + Mobile Menu Trigger */}
        <div className="flex items-center gap-2 shrink-0">
          <a
            href={`tel:${settings.primaryPhone}`}
            className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-700 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Emergency Call</span>
            <span className="font-mono tabular-nums">{settings.primaryPhone}</span>
          </a>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle Menu"
            className="inline-flex lg:hidden items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 min-h-[40px] min-w-[40px]"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-1">
          {[
            { label: 'Home', view: 'home' as AppView, section: 'top' },
            { label: 'Book a Road Ambulance', view: 'home' as AppView, section: 'booking-card' },
            { label: 'Road Ambulance Services', view: 'home' as AppView, section: 'services' },
            { label: 'Founder Page (Amit Kumar)', view: 'founder' as AppView },
            { label: 'About Us', view: 'home' as AppView, section: 'about' },
            { label: 'Contact Us', view: 'home' as AppView, section: 'contact' },
            { label: 'Driver Login / Registration', view: 'driver' as AppView },
            { label: 'Admin Control Panel', view: 'admin' as AppView },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => handleNavClick(item.view, item.section)}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-800 hover:bg-slate-50 min-h-[44px]"
            >
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </header>
  );
};
