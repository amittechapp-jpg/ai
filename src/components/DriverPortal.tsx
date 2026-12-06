import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileCheck2,
  History,
  LogOut,
  MapPin,
  Navigation,
  PhoneCall,
  Power,
  ShieldAlert,
  ShieldCheck,
  Truck,
  Upload,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { HARYANA_DISTRICTS } from '../data/haryanaDistricts';
import { apiRequest, fileToDataUrl, playEmergencyAlertBeep } from '../lib/api';
import type {
  AmbulanceCategory,
  AuthUser,
  BookingRecord,
  DriverDocumentRecord,
  DriverPaymentRecord,
  DriverRecord,
  PlatformSettings,
} from '../types';

interface DriverPortalProps {
  settings: PlatformSettings;
  categories: AmbulanceCategory[];
  token: string | null;
  authUser: AuthUser | null;
  onAuthSuccess: (token: string, user: AuthUser) => void;
  onLogout: () => void;
}

interface DashboardPayload {
  driver: DriverRecord;
  payment: DriverPaymentRecord | null;
  documents: DriverDocumentRecord[];
  newRequests: BookingRecord[];
  myBookings: BookingRecord[];
}

export const DriverPortal: React.FC<DriverPortalProps> = ({
  settings,
  categories,
  token,
  authUser,
  onAuthSuccess,
  onLogout,
}) => {
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Registration Form State
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [houseNumber, setHouseNumber] = useState('');
  const [village, setVillage] = useState('');
  const [district, setDistrict] = useState<string>('Gurugram');
  const [address, setAddress] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [ambulanceType, setAmbulanceType] = useState('bls');
  const [licenceNumber, setLicenceNumber] = useState('');
  const [permitDetails, setPermitDetails] = useState('');
  const [fitnessDetails, setFitnessDetails] = useState('');
  const [insuranceDetails, setInsuranceDetails] = useState('');
  const [uploads, setUploads] = useState<
    Record<string, { fileName: string; mimeType: string; fileData: string }>
  >({});

  // Dashboard State
  const [dashData, setDashData] = useState<DashboardPayload | null>(null);
  const [dashLoading, setDashLoading] = useState(false);
  const [dashError, setDashError] = useState('');
  const [dashTab, setDashTab] = useState<'requests' | 'active' | 'history' | 'profile'>('requests');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [actionBusyId, setActionBusyId] = useState<number | null>(null);
  const [actionMsg, setActionMsg] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const prevRequestCount = useRef<number>(0);

  const bookableCategories = categories.filter(
    (c) => c.isBookable && c.slug !== 'air' && c.slug !== 'train'
  );

  const loadDashboard = useCallback(async () => {
    if (!token || !authUser?.driverId) return;
    setDashLoading(true);
    setDashError('');
    try {
      const res = await apiRequest<DashboardPayload>('/api/driver/dashboard', { token });
      setDashData(res);
      if (
        res.newRequests.length > prevRequestCount.current &&
        soundEnabled &&
        res.driver.isOnline
      ) {
        playEmergencyAlertBeep();
      }
      prevRequestCount.current = res.newRequests.length;
    } catch (err) {
      setDashError(err instanceof Error ? err.message : 'Unable to load driver dashboard.');
    } finally {
      setDashLoading(false);
    }
  }, [token, authUser?.driverId, soundEnabled]);

  useEffect(() => {
    if (token && authUser?.driverId) {
      loadDashboard();
    } else {
      setDashData(null);
    }
  }, [token, authUser?.driverId, loadDashboard]);

  useEffect(() => {
    if (!token || !authUser?.driverId) return;
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${protocol}://${window.location.host}/ws?token=${encodeURIComponent(token)}`);
    wsRef.current = ws;

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.event === 'booking:new') {
          if (soundEnabled) playEmergencyAlertBeep();
          loadDashboard();
        } else if (
          msg.event === 'booking:taken' ||
          msg.event === 'booking:status' ||
          msg.event === 'driver:approved'
        ) {
          loadDashboard();
        }
      } catch {
        // ignore
      }
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [token, authUser?.driverId, soundEnabled, loadDashboard]);

  const handleFileChange = async (docType: string, fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setAuthError('');
    try {
      const encoded = await fileToDataUrl(fileList[0]);
      setUploads((prev) => ({ ...prev, [docType]: encoded }));
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'File upload failed.');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/driver-login', {
        method: 'POST',
        body: { identifier: loginIdentifier, password: loginPassword },
      });
      onAuthSuccess(res.token, res.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');

    const requiredDocs = [
      'profile_photo',
      'vehicle_photo',
      'driving_licence',
      'vehicle_permit',
      'fitness_certificate',
      'insurance',
    ];
    for (const key of requiredDocs) {
      if (!uploads[key]) {
        setAuthError('Please upload all required photos and compliance documents.');
        return;
      }
    }

    setAuthLoading(true);
    try {
      const documents = Object.entries(uploads).map(([docType, file]) => ({
        docType,
        ...file,
      }));
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/driver-register', {
        method: 'POST',
        body: {
          fullName,
          mobile,
          email,
          password,
          houseNumber,
          village,
          district,
          address,
          vehicleNumber,
          ambulanceType,
          licenceNumber,
          permitDetails,
          fitnessDetails,
          insuranceDetails,
          documents,
        },
      });
      onAuthSuccess(res.token, res.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleToggleOnline = async () => {
    if (!token || !dashData) return;
    setActionMsg('');
    try {
      const res = await apiRequest<{ driver: DriverRecord }>('/api/driver/toggle-online', {
        method: 'POST',
        token,
        body: { isOnline: !dashData.driver.isOnline },
      });
      setDashData((prev) => (prev ? { ...prev, driver: res.driver } : null));
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Unable to toggle online status.');
    }
  };

  const handleAcceptBooking = async (bookingId: number) => {
    if (!token) return;
    setActionBusyId(bookingId);
    setActionMsg('');
    try {
      await apiRequest(`/api/driver/bookings/${bookingId}/accept`, {
        method: 'POST',
        token,
      });
      setDashTab('active');
      await loadDashboard();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Could not claim booking.');
      await loadDashboard();
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRejectBooking = async (bookingId: number) => {
    if (!token) return;
    setActionBusyId(bookingId);
    setActionMsg('');
    try {
      await apiRequest(`/api/driver/bookings/${bookingId}/reject`, {
        method: 'POST',
        token,
        body: { reason: 'Driver currently unavailable' },
      });
      await loadDashboard();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Could not reject booking.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleUpdateTripStatus = async (
    bookingId: number,
    status: 'en_route' | 'completed' | 'cancelled'
  ) => {
    if (!token) return;
    setActionBusyId(bookingId);
    setActionMsg('');
    try {
      await apiRequest(`/api/driver/bookings/${bookingId}/status`, {
        method: 'POST',
        token,
        body: { status },
      });
      await loadDashboard();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setActionBusyId(null);
    }
  };

  // ==============================================================
  // UNAUTHENTICATED: DRIVER LOGIN & REGISTRATION (499 HIDDEN)
  // ==============================================================
  if (!token || !authUser?.driverId) {
    return (
      <div className="min-h-[calc(100vh-64px)] bg-slate-50 py-10 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-4xl">
          <div className="mb-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
            <div>
              <p className="text-xs font-semibold tracking-wide text-teal-700">
                Road Ambulance Driver Partner Portal
              </p>
              <h1 className="mt-1 font-display text-3xl font-bold text-slate-900">
                Driver Partner Portal
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Register your road ambulance across Haryana and receive verified patient dispatch alerts.
              </p>
            </div>

            <div className="inline-flex rounded-xl bg-slate-200/80 p-1 self-start">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('login');
                  setAuthError('');
                }}
                className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors min-h-[40px] ${
                  authTab === 'login'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Driver Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('register');
                  setAuthError('');
                }}
                className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors min-h-[40px] ${
                  authTab === 'register'
                    ? 'bg-teal-700 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Register Road Ambulance
              </button>
            </div>
          </div>

          {authTab === 'login' ? (
            <form
              onSubmit={handleLogin}
              className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-4"
            >
              <h2 className="font-display text-xl font-bold text-slate-900">
                Sign In to Driver Dashboard
              </h2>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Registered Email or Mobile Number
                </label>
                <input
                  type="text"
                  required
                  value={loginIdentifier}
                  onChange={(e) => setLoginIdentifier(e.target.value)}
                  placeholder="Email or 10-digit mobile"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-teal-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-teal-700 focus:outline-none"
                />
              </div>
              {authError && (
                <p className="text-xs font-medium text-rose-600">{authError}</p>
              )}
              <button
                type="submit"
                disabled={authLoading}
                className="w-full rounded-xl bg-[#071A1D] py-3 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-60 min-h-[44px]"
              >
                {authLoading ? 'Signing In...' : 'Sign In'}
              </button>
              <p className="text-center text-xs text-slate-500">
                New road ambulance partner?{' '}
                <button
                  type="button"
                  onClick={() => setAuthTab('register')}
                  className="font-semibold text-teal-700 hover:underline"
                >
                  Register here
                </button>
              </p>
            </form>
          ) : (
            <form
              onSubmit={handleRegister}
              className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-8"
            >
              {/* Section 1 */}
              <div className="space-y-4">
                <h2 className="font-display text-lg font-bold text-slate-900 border-b border-slate-200 pb-2">
                  01. Driver Personal & Address Details
                </h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Mobile Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Password (min 8 chars) *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      House Number *
                    </label>
                    <input
                      type="text"
                      required
                      value={houseNumber}
                      onChange={(e) => setHouseNumber(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Village / Town *
                    </label>
                    <input
                      type="text"
                      required
                      value={village}
                      onChange={(e) => setVillage(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      District *
                    </label>
                    <select
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      {HARYANA_DISTRICTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Street Address *
                    </label>
                    <input
                      type="text"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2 */}
              <div className="space-y-4">
                <h2 className="font-display text-lg font-bold text-slate-900 border-b border-slate-200 pb-2">
                  02. Road Ambulance & Compliance Details
                </h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Vehicle Registration Number *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. HR26AB1234"
                      value={vehicleNumber}
                      onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Road Ambulance Category *
                    </label>
                    <select
                      value={ambulanceType}
                      onChange={(e) => setAmbulanceType(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      {bookableCategories.map((c) => (
                        <option key={c.slug} value={c.slug}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Driving Licence Number & Validity *
                    </label>
                    <input
                      type="text"
                      required
                      value={licenceNumber}
                      onChange={(e) => setLicenceNumber(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Vehicle Permit Details *
                    </label>
                    <input
                      type="text"
                      required
                      value={permitDetails}
                      onChange={(e) => setPermitDetails(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Vehicle Fitness Certificate Details *
                    </label>
                    <input
                      type="text"
                      required
                      value={fitnessDetails}
                      onChange={(e) => setFitnessDetails(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Insurance Policy Details *
                    </label>
                    <input
                      type="text"
                      required
                      value={insuranceDetails}
                      onChange={(e) => setInsuranceDetails(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Section 3 */}
              <div className="space-y-4">
                <h2 className="font-display text-lg font-bold text-slate-900 border-b border-slate-200 pb-2">
                  03. Upload Photos & Required Documents (Max 1.8 MB each)
                </h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    { key: 'profile_photo', label: 'Driver Profile Photo *', accept: 'image/*' },
                    { key: 'vehicle_photo', label: 'Road Ambulance Photo *', accept: 'image/*' },
                    { key: 'driving_licence', label: 'Driving Licence Copy *', accept: 'image/*,.pdf' },
                    { key: 'vehicle_permit', label: 'Vehicle Permit Copy *', accept: 'image/*,.pdf' },
                    { key: 'fitness_certificate', label: 'Fitness Certificate *', accept: 'image/*,.pdf' },
                    { key: 'insurance', label: 'Insurance Document *', accept: 'image/*,.pdf' },
                  ].map((item) => {
                    const uploaded = uploads[item.key];
                    return (
                      <label
                        key={item.key}
                        className={`flex cursor-pointer flex-col justify-between rounded-xl border p-4 transition-colors ${
                          uploaded
                            ? 'border-teal-300 bg-teal-50/70'
                            : 'border-slate-300 bg-slate-50 hover:border-slate-400'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800">{item.label}</span>
                          {uploaded ? (
                            <CheckCircle2 className="h-4 w-4 text-teal-700 shrink-0" />
                          ) : (
                            <Upload className="h-4 w-4 text-slate-500 shrink-0" />
                          )}
                        </div>
                        <span className="mt-2 truncate text-[11px] text-slate-500">
                          {uploaded ? uploaded.fileName : 'Tap to upload image or PDF'}
                        </span>
                        <input
                          type="file"
                          accept={item.accept}
                          className="sr-only"
                          onChange={(e) => handleFileChange(item.key, e.target.files)}
                        />
                      </label>
                    );
                  })}
                </div>
              </div>

              {authError && (
                <p className="flex items-center gap-1.5 text-sm font-medium text-rose-600">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full rounded-xl bg-teal-700 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60 min-h-[48px]"
              >
                {authLoading ? 'Submitting Registration...' : 'Submit Driver Registration for Review'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // ==============================================================
  // AUTHENTICATED DRIVER PORTAL
  // ==============================================================
  if (dashLoading && !dashData) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center bg-slate-50">
        <p className="text-sm font-medium text-slate-600">Loading driver workspace...</p>
      </div>
    );
  }

  if (!dashData) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 bg-slate-50 px-4">
        <p className="text-sm text-rose-600">{dashError || 'Unable to load driver profile.'}</p>
        <button
          type="button"
          onClick={loadDashboard}
          className="rounded-lg bg-[#071A1D] px-4 py-2 text-xs font-semibold text-white"
        >
          Retry
        </button>
      </div>
    );
  }

  const { driver, documents, newRequests, myBookings } = dashData;
  const isApproved = driver.approvalStatus === 'approved' && driver.isActive;
  const activeBookings = myBookings.filter((b) => ['accepted', 'en_route'].includes(b.status));
  const historyBookings = myBookings.filter((b) =>
    ['completed', 'cancelled'].includes(b.status)
  );

  // Pending / Rejected / Suspended View (499 hidden)
  if (!isApproved) {
    return (
      <div className="min-h-[calc(100vh-64px)] bg-slate-50 py-10 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <p className="text-xs font-semibold text-slate-500">
                Driver Registration Status
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
                {driver.fullName}
              </h1>
              <p className="text-xs text-slate-500 font-mono">
                {driver.vehicleNumber} · {driver.district} · {driver.ambulanceType.toUpperCase()}
              </p>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>

          {(driver.approvalStatus === 'pending_review' ||
            driver.approvalStatus === 'pending_payment') && (
            <div className="rounded-xl border border-teal-200 bg-teal-50 p-5 space-y-2">
              <div className="flex items-center gap-2 text-teal-900 font-bold text-base">
                <Clock className="w-5 h-5" />
                Registration Submitted — Pending Admin Approval
              </div>
              <p className="text-sm text-teal-800 leading-relaxed">
                Our administrator is reviewing your Driving Licence, Vehicle Permit, Fitness Certificate, and Insurance documents. Once approved, your dispatch dashboard activates automatically.
              </p>
            </div>
          )}

          {driver.approvalStatus === 'rejected' && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 space-y-2">
              <div className="flex items-center gap-2 text-rose-900 font-bold text-base">
                <ShieldAlert className="w-5 h-5" />
                Registration Rejected
              </div>
              <p className="text-sm text-rose-800">
                Reason: {driver.rejectionReason || 'Documents did not pass verification.'}
              </p>
            </div>
          )}

          {driver.approvalStatus === 'suspended' && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 space-y-2">
              <div className="flex items-center gap-2 text-amber-900 font-bold text-base">
                <ShieldAlert className="w-5 h-5" />
                Account Temporarily Suspended
              </div>
              <p className="text-sm text-amber-800">
                Please contact Admin support at {settings.primaryPhone}.
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={loadDashboard}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Refresh Approval Status
          </button>
        </div>
      </div>
    );
  }

  // ==============================================================
  // APPROVED ACTIVE DRIVER MOBILE-APP-LIKE DASHBOARD
  // ==============================================================
  return (
    <div className="min-h-[calc(100vh-64px)] bg-slate-100 pb-24 lg:pb-10">
      <div className="bg-[#071A1D] text-white border-b border-white/10">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {driver.profilePhotoUrl ? (
              <img
                src={driver.profilePhotoUrl}
                alt={driver.fullName}
                referrerPolicy="no-referrer"
                className="h-11 w-11 rounded-full object-cover border border-white/25"
              />
            ) : (
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-teal-900">
                <User className="h-5 w-5 text-teal-200" />
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-base font-bold">{driver.fullName}</h1>
                <span className="text-xs text-teal-300 font-semibold">· Approved</span>
              </div>
              <p className="text-xs text-slate-300 font-mono">
                {driver.vehicleNumber} · {driver.ambulanceType.toUpperCase()} · {driver.district}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              aria-label="Toggle Alert Sound"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 min-h-[40px]"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              <span className="hidden sm:inline">{soundEnabled ? 'Sound On' : 'Muted'}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleOnline}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors min-h-[40px] ${
                driver.isOnline
                  ? 'bg-teal-600 text-white hover:bg-teal-700'
                  : 'bg-slate-700 text-slate-200 hover:bg-slate-600'
              }`}
            >
              <Power className="w-4 h-4" />
              {driver.isOnline ? 'Online · Receiving Requests' : 'Offline · Go Online'}
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 min-h-[40px]"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </div>

      {/* Desktop Sub-Nav Tabs */}
      <div className="hidden lg:block border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-8 flex items-center gap-6">
          {[
            { id: 'requests' as const, label: `New Requests (${newRequests.length})` },
            { id: 'active' as const, label: `Active Trips (${activeBookings.length})` },
            { id: 'history' as const, label: `Booking History (${historyBookings.length})` },
            { id: 'profile' as const, label: 'Driver Profile & Documents' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setDashTab(item.id)}
              className={`border-b-2 py-3.5 text-sm font-semibold transition-colors ${
                dashTab === item.id
                  ? 'border-teal-700 text-teal-800'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
        {newRequests.length > 0 && (
          <motion.div
            animate={{ opacity: [1, 0.55, 1] }}
            transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
            className="flex items-center justify-between gap-4 rounded-xl border-2 border-rose-600 bg-rose-600 px-5 py-3.5 text-white shadow-lg"
          >
            <div className="flex items-center gap-3">
              <Bell className="h-5 w-5 shrink-0" />
              <div>
                <p className="font-display text-sm font-bold">
                  Incoming Road Ambulance Request ({newRequests.length})
                </p>
                <p className="text-xs text-rose-100">
                  First driver to accept claims the dispatch immediately.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDashTab('requests')}
              className="rounded-lg bg-white px-3.5 py-2 text-xs font-bold text-rose-700 whitespace-nowrap"
            >
              View Request
            </button>
          </motion.div>
        )}

        {actionMsg && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
            {actionMsg}
          </div>
        )}

        {dashTab === 'requests' && (
          <div className="space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Incoming Eligible Road Dispatch Requests
            </h2>
            {!driver.isOnline && (
              <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
                You are currently <strong>Offline</strong>. Switch to <strong>Online</strong> above to receive live patient alerts.
              </div>
            )}
            {newRequests.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                <Truck className="mx-auto h-8 w-8 text-slate-400" />
                <p className="mt-3 text-sm font-semibold text-slate-800">
                  No pending requests matching {driver.ambulanceType.toUpperCase()} right now.
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Keep this dashboard open — new requests appear automatically with an audible chime.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {newRequests.map((bk) => (
                  <div
                    key={bk.id}
                    className="rounded-2xl border-2 border-rose-500 bg-white p-5 shadow-sm space-y-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-mono font-bold text-rose-600">
                          {bk.bookingCode} · {bk.bookingMode.toUpperCase()}
                        </span>
                        <h3 className="mt-1 font-display text-lg font-bold text-slate-900">
                          {bk.patientName}
                        </h3>
                      </div>
                      <span className="text-xs font-mono font-semibold text-slate-600">
                        {bk.district}
                      </span>
                    </div>

                    <div className="space-y-2 text-sm text-slate-700 border-t border-slate-100 pt-3">
                      <p className="flex items-start gap-2">
                        <MapPin className="mt-0.5 h-4 w-4 text-rose-600 shrink-0" />
                        <span>
                          <strong>Pickup:</strong>{' '}
                          {bk.houseNumber ? `H.No ${bk.houseNumber}, ` : ''}
                          {bk.village ? `${bk.village}, ` : ''}
                          {bk.pickupAddress} ({bk.pickupLocation})
                        </span>
                      </p>
                      <p className="flex items-start gap-2">
                        <Navigation className="mt-0.5 h-4 w-4 text-teal-700 shrink-0" />
                        <span>
                          <strong>Destination:</strong> {bk.destinationAddress}
                        </span>
                      </p>
                      {bk.instructions && (
                        <p className="text-xs text-slate-600 bg-slate-50 rounded-lg p-2.5">
                          Note: {bk.instructions}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <button
                        type="button"
                        disabled={actionBusyId === bk.id}
                        onClick={() => handleRejectBooking(bk.id)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white py-3 text-sm font-bold text-slate-700 hover:bg-slate-50 min-h-[48px] disabled:opacity-50"
                      >
                        <X className="w-4 h-4" />
                        REJECT
                      </button>
                      <button
                        type="button"
                        disabled={actionBusyId === bk.id}
                        onClick={() => handleAcceptBooking(bk.id)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 py-3 text-sm font-bold text-white hover:bg-teal-800 min-h-[48px] disabled:opacity-50"
                      >
                        <Check className="w-4 h-4" />
                        {actionBusyId === bk.id ? 'Claiming...' : 'ACCEPT'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {dashTab === 'active' && (
          <div className="space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Accepted & En-Route Bookings
            </h2>
            {activeBookings.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-600">
                No active trips right now. Accept an incoming request to begin dispatch.
              </div>
            ) : (
              <div className="space-y-4">
                {activeBookings.map((bk) => (
                  <div
                    key={bk.id}
                    className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div>
                        <span className="font-mono text-xs font-bold text-teal-700">
                          {bk.bookingCode} · {bk.status.toUpperCase()}
                        </span>
                        <h3 className="font-display text-xl font-bold text-slate-900">
                          {bk.patientName}
                        </h3>
                      </div>
                      <a
                        href={`tel:${bk.mobile}`}
                        className="inline-flex items-center gap-2 rounded-xl bg-[#071A1D] px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-900 min-h-[44px]"
                      >
                        <PhoneCall className="w-4 h-4" />
                        Call Patient ({bk.mobile})
                      </a>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-slate-700">
                      <div>
                        <p className="text-xs text-slate-500">Pickup Location</p>
                        <p className="font-medium text-slate-900">
                          {bk.houseNumber ? `H.No ${bk.houseNumber}, ` : ''}
                          {bk.village ? `${bk.village}, ` : ''}
                          {bk.pickupAddress}, {bk.district}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">{bk.pickupLocation}</p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Destination</p>
                        <p className="font-medium text-slate-900">{bk.destinationAddress}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
                      {bk.status === 'accepted' && (
                        <button
                          type="button"
                          disabled={actionBusyId === bk.id}
                          onClick={() => handleUpdateTripStatus(bk.id, 'en_route')}
                          className="rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 min-h-[44px]"
                        >
                          Mark En Route to Pickup
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={actionBusyId === bk.id}
                        onClick={() => handleUpdateTripStatus(bk.id, 'completed')}
                        className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 min-h-[44px]"
                      >
                        Mark Trip Completed
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {dashTab === 'history' && (
          <div className="space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Completed & Cancelled History
            </h2>
            {historyBookings.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-600">
                No completed or cancelled bookings recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Booking ID</th>
                      <th className="px-4 py-3">Patient</th>
                      <th className="px-4 py-3">Route</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {historyBookings.map((bk) => (
                      <tr key={bk.id}>
                        <td className="px-4 py-3 font-mono text-xs font-semibold">
                          {bk.bookingCode}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{bk.patientName}</div>
                          <div className="text-xs text-slate-500 font-mono">{bk.mobile}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {bk.district} → {bk.destinationAddress}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold capitalize">
                          {bk.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {dashTab === 'profile' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Driver & Road Vehicle Details
              </h2>
              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-slate-500">Full Name</dt>
                  <dd className="font-semibold text-slate-900">{driver.fullName}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Mobile</dt>
                  <dd className="font-mono font-semibold text-slate-900">{driver.mobile}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Vehicle Plate</dt>
                  <dd className="font-mono font-semibold text-slate-900">{driver.vehicleNumber}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">District</dt>
                  <dd className="font-semibold text-slate-900">{driver.district}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Approval Status</dt>
                  <dd className="font-semibold text-teal-700 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Active Road Partner
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Submitted Compliance Documents
              </h2>
              <ul className="divide-y divide-slate-100 text-xs">
                {documents.map((doc) => (
                  <li key={doc.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <span className="font-semibold text-slate-900 capitalize">
                        {doc.docType.replace(/_/g, ' ')}
                      </span>
                      <span className="block text-slate-500">{doc.fileName}</span>
                    </div>
                    <span className="inline-flex items-center gap-1 font-semibold text-teal-700">
                      <FileCheck2 className="w-4 h-4" />
                      {doc.verified ? 'Verified' : 'Uploaded'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* Mobile Bottom Thumb Navigation Bar */}
      <nav
        aria-label="Driver Mobile Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 grid grid-cols-4 h-16 border-t border-slate-200 bg-white/95 backdrop-blur-md"
      >
        {[
          { id: 'requests' as const, label: 'Requests', icon: Bell, badge: newRequests.length },
          { id: 'active' as const, label: 'Active', icon: ClipboardList, badge: activeBookings.length },
          { id: 'history' as const, label: 'History', icon: History, badge: 0 },
          { id: 'profile' as const, label: 'Profile', icon: User, badge: 0 },
        ].map((item) => {
          const Icon = item.icon;
          const active = dashTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setDashTab(item.id)}
              className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] ${
                active ? 'text-teal-700 font-bold' : 'text-slate-600'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] tracking-tight">{item.label}</span>
              {item.badge > 0 && (
                <span className="absolute top-1.5 right-5 font-mono text-[10px] font-bold text-rose-600">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
};
