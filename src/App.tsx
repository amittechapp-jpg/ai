import { useCallback, useEffect, useState } from 'react';
import { signOut } from 'firebase/auth';
import { AdminDashboard } from './components/AdminDashboard';
import { DriverPortal } from './components/DriverPortal';
import { FounderPage } from './components/FounderPage';
import { HeroBookingSection } from './components/HeroBookingSection';
import { LandingSections } from './components/LandingSections';
import { Navbar } from './components/Navbar';
import { OfflineIndicator } from './components/PWAInstallButton';
import { apiRequest } from './lib/api';
import { auth } from './lib/firebase';
import type {
  AmbulanceCategory,
  AppView,
  AuthUser,
  PlatformMilestones,
  PlatformSettings,
  TestimonialRecord,
} from './types';

const DEFAULT_SETTINGS: PlatformSettings = {
  brandName: 'JEEVAN24',
  tagline: 'Emergency Road Ambulance Service, Just One Click Away.',
  founderName: 'Amit Kumar',
  primaryPhone: '9350883147',
  whatsappPhone: '7056837513',
  contactEmail: 'amittechapp@gmail.com',
  serviceArea: 'All 22 Districts of Haryana, India',
  announcement: 'JEEVAN24 · 24/7 Road Ambulance Dispatch Across All 22 Districts of Haryana',
  heroTitle: 'YOUR ROAD AMBULANCE, JUST ONE CLICK AWAY.',
  heroSubtitle: 'Fast, reliable and convenient road ambulance booking across Haryana with JEEVAN24.',
  aboutHeading: 'Emergency Road Care for Everyone Who Needs It',
  aboutBody:
    'JEEVAN24 connects patients and families with verified nearby road ambulance drivers across Haryana.',
  driverRegistrationFee: '499',
  logoUrl: '',
};

const DEFAULT_MILESTONES: PlatformMilestones = {
  districtsCovered: 22,
  activeCategoriesCount: 6,
  verifiedDriversCount: 0,
  completedTripsCount: 0,
};

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('home');
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_SETTINGS);
  const [categories, setCategories] = useState<AmbulanceCategory[]>([]);
  const [testimonials, setTestimonials] = useState<TestimonialRecord[]>([]);
  const [milestones, setMilestones] = useState<PlatformMilestones>(DEFAULT_MILESTONES);
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>('bls');

  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);

  const loadBootstrap = useCallback(async () => {
    try {
      const data = await apiRequest<{
        settings: PlatformSettings;
        categories: AmbulanceCategory[];
        testimonials: TestimonialRecord[];
        milestones?: PlatformMilestones;
      }>('/api/bootstrap');
      setSettings((prev) => ({ ...prev, ...data.settings }));
      setCategories(data.categories);
      setTestimonials(data.testimonials);
      if (data.milestones) {
        setMilestones(data.milestones);
      }
    } catch (err) {
      console.error('Bootstrap fetch error:', err);
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  const handleNavigate = (view: AppView, sectionId?: string) => {
    setActiveView(view);
    if (view === 'home' && sectionId) {
      setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleBookCategory = (slug: string) => {
    setSelectedCategorySlug(slug);
    handleNavigate('home', 'booking-card');
  };

  const handleAuthSuccess = (token: string, user: AuthUser) => {
    setAuthToken(token);
    setAuthUser(user);
  };

  const handleLogout = async () => {
    setAuthToken(null);
    setAuthUser(null);
    try {
      await signOut(auth);
    } catch {
      // ignore if signed in with driver credentials
    }
  };

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <Navbar settings={settings} activeView={activeView} onNavigate={handleNavigate} />

      <main>
        {activeView === 'home' && (
          <>
            <HeroBookingSection
              settings={settings}
              categories={categories}
              selectedCategorySlug={selectedCategorySlug}
              onSelectCategorySlug={setSelectedCategorySlug}
              onNavigate={handleNavigate}
            />
            <LandingSections
              settings={settings}
              categories={categories}
              testimonials={testimonials}
              onBookCategory={handleBookCategory}
              onNavigate={handleNavigate}
            />
          </>
        )}

        {activeView === 'founder' && (
          <FounderPage
            settings={settings}
            milestones={milestones}
            onNavigate={handleNavigate}
          />
        )}

        {activeView === 'driver' && (
          <DriverPortal
            settings={settings}
            categories={categories}
            token={authToken}
            authUser={authUser}
            onAuthSuccess={handleAuthSuccess}
            onLogout={handleLogout}
          />
        )}

        {activeView === 'admin' && (
          <AdminDashboard
            token={authToken}
            authUser={authUser}
            onAuthSuccess={handleAuthSuccess}
            onLogout={handleLogout}
            onPlatformDataChanged={loadBootstrap}
          />
        )}
      </main>

      <OfflineIndicator />
    </div>
  );
}
