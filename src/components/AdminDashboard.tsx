import React, { useCallback, useEffect, useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import {
  AlertTriangle,
  Check,
  Download,
  Eye,
  FileText,
  Globe,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  MessageSquareQuote,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiRequest } from '../lib/api';
import type {
  AmbulanceCategory,
  AuthUser,
  BookingRecord,
  DriverDocumentRecord,
  DriverPaymentRecord,
  DriverRecord,
  NotificationRecord,
  PlatformSettings,
  TestimonialRecord,
} from '../types';

interface AdminDashboardProps {
  token: string | null;
  authUser: AuthUser | null;
  onAuthSuccess: (token: string, user: AuthUser) => void;
  onLogout: () => void;
  onPlatformDataChanged: () => void;
}

interface AdminOverview {
  stats: {
    totalPatients: number;
    totalDrivers: number;
    pendingDrivers: number;
    approvedDrivers: number;
    rejectedDrivers: number;
    totalBookings: number;
    activeBookings: number;
    completedBookings: number;
    cancelledBookings: number;
    verifiedPaymentsTotalInr: number;
  };
  drivers: DriverRecord[];
  payments: DriverPaymentRecord[];
  bookings: BookingRecord[];
  notifications: NotificationRecord[];
  settings: PlatformSettings;
  categories: AmbulanceCategory[];
  testimonials: TestimonialRecord[];
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  token,
  authUser,
  onAuthSuccess,
  onLogout,
  onPlatformDataChanged,
}) => {
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);

  const [tab, setTab] = useState<
    'overview' | 'drivers' | 'bookings' | 'payments' | 'website' | 'testimonials'
  >('overview');

  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const [driverFilter, setDriverFilter] = useState<string>('all');
  const [selectedDriverDocs, setSelectedDriverDocs] = useState<{
    driver: DriverRecord;
    docs: DriverDocumentRecord[];
  } | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [assignSelections, setAssignSelections] = useState<Record<number, string>>({});
  const [cmsForm, setCmsForm] = useState<PlatformSettings | null>(null);
  const [cmsSaving, setCmsSaving] = useState(false);

  const loadOverview = useCallback(async () => {
    if (!token || authUser?.role !== 'admin') return;
    setLoading(true);
    try {
      const res = await apiRequest<AdminOverview>('/api/admin/overview', { token });
      setData(res);
      setCmsForm(res.settings);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to load admin data.');
    } finally {
      setLoading(false);
    }
  }, [token, authUser?.role]);

  useEffect(() => {
    if (token && authUser?.role === 'admin') {
      loadOverview();
    } else {
      setData(null);
    }
  }, [token, authUser?.role, loadOverview]);

  useEffect(() => {
    if (!token || authUser?.role !== 'admin') return;
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${protocol}://${window.location.host}/ws?token=${encodeURIComponent(token)}`);
    ws.onmessage = () => {
      loadOverview();
    };
    return () => ws.close();
  }, [token, authUser?.role, loadOverview]);

  const handleGoogleSignIn = async () => {
    setLoginError('');
    setLoginBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      const me = await apiRequest<{ user: AuthUser }>('/api/auth/me', { token: idToken });
      if (me.user.role !== 'admin') {
        await signOut(auth);
        setLoginError(
          `Signed in as ${me.user.email}, which does not have administrator privileges.`
        );
        return;
      }
      onAuthSuccess(idToken, me.user);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleInspectDocuments = async (driver: DriverRecord) => {
    if (!token) return;
    try {
      const res = await apiRequest<{ documents: DriverDocumentRecord[] }>(
        `/api/admin/drivers/${driver.id}/documents`,
        { token }
      );
      setSelectedDriverDocs({ driver, docs: res.documents });
      setRejectReason('');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not load documents.');
    }
  };

  const handleDriverAction = async (
    driverId: number,
    action: 'approve' | 'reject' | 'suspend' | 'activate' | 'deactivate',
    reason?: string
  ) => {
    if (!token) return;
    setStatusMsg('');
    try {
      await apiRequest(`/api/admin/drivers/${driverId}/action`, {
        method: 'POST',
        token,
        body: { action, reason },
      });
      setSelectedDriverDocs(null);
      setStatusMsg(`Driver #${driverId} updated (${action}).`);
      await loadOverview();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleAssignBooking = async (bookingId: number) => {
    if (!token) return;
    const driverId = Number(assignSelections[bookingId]);
    if (!driverId) {
      setStatusMsg('Select an active approved driver before assigning.');
      return;
    }
    try {
      await apiRequest(`/api/admin/bookings/${bookingId}/assign`, {
        method: 'POST',
        token,
        body: { driverId },
      });
      setStatusMsg(`Booking #${bookingId} assigned to Driver #${driverId}.`);
      await loadOverview();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Assignment failed.');
    }
  };

  const handleCancelBooking = async (bookingId: number) => {
    if (!token) return;
    try {
      await apiRequest(`/api/admin/bookings/${bookingId}/cancel`, {
        method: 'POST',
        token,
        body: { reason: 'Cancelled from Admin Control Panel' },
      });
      await loadOverview();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Cancel failed.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !cmsForm) return;
    setCmsSaving(true);
    setStatusMsg('');
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        token,
        body: { settings: cmsForm },
      });
      setStatusMsg('Website settings saved and published.');
      await loadOverview();
      onPlatformDataChanged();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setCmsSaving(false);
    }
  };

  const handleToggleCategory = async (cat: AmbulanceCategory, field: 'isActive' | 'isBookable') => {
    if (!token) return;
    try {
      await apiRequest(`/api/admin/categories/${cat.id}`, {
        method: 'PUT',
        token,
        body: { [field]: !cat[field] },
      });
      await loadOverview();
      onPlatformDataChanged();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not update category.');
    }
  };

  const handleExportCsv = async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/admin/export/drivers', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'jeevan24-drivers.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'CSV export failed.');
    }
  };

  const handleToggleTestimonial = async (t: TestimonialRecord) => {
    if (!token) return;
    try {
      await apiRequest(`/api/admin/testimonials/${t.id}/toggle`, {
        method: 'POST',
        token,
        body: { isPublished: !t.isPublished },
      });
      await loadOverview();
      onPlatformDataChanged();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to update review.');
    }
  };

  if (!token || authUser?.role !== 'admin') {
    return (
      <div className="min-h-[calc(100vh-64px)] bg-slate-50 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm space-y-6">
          <div>
            <p className="text-xs font-semibold text-rose-600">Restricted Access</p>
            <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
              Admin & Super Admin Control Panel
            </h1>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Sign in with the authorized administrator Google account to manage road ambulance driver approvals, bookings, and website settings.
            </p>
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loginBusy}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#071A1D] px-4 py-3 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-60 min-h-[48px]"
          >
            <ShieldCheck className="w-4 h-4 text-teal-400" />
            {loginBusy ? 'Verifying Google Session...' : 'Sign in with Google'}
          </button>

          {loginError && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
              {loginError}
            </p>
          )}
        </div>
      </div>
    );
  }

  if (loading && !data) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center bg-slate-50">
        <p className="text-sm font-medium text-slate-600">Loading Admin Control Panel...</p>
      </div>
    );
  }

  if (!data) return null;

  const activeDrivers = data.drivers.filter((d) => d.approvalStatus === 'approved' && d.isActive);
  const filteredDrivers =
    driverFilter === 'all'
      ? data.drivers
      : data.drivers.filter((d) => d.approvalStatus === driverFilter);

  return (
    <div className="min-h-[calc(100vh-64px)] bg-slate-100">
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">Super Admin · {authUser.email}</p>
            <h1 className="font-display text-xl font-bold text-slate-900">
              JEEVAN24 Dispatch Operations
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={loadOverview}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Refresh Data
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#071A1D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-900"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex items-center gap-6 overflow-x-auto">
          {[
            { id: 'overview' as const, label: 'Overview', icon: LayoutDashboard },
            { id: 'drivers' as const, label: `Drivers (${data.stats.totalDrivers})`, icon: Truck },
            { id: 'bookings' as const, label: `Bookings (${data.stats.totalBookings})`, icon: FileText },
            { id: 'payments' as const, label: 'Fee Ledger', icon: IndianRupee },
            { id: 'website' as const, label: 'Website & Services', icon: Globe },
            { id: 'testimonials' as const, label: 'Reviews', icon: MessageSquareQuote },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 border-b-2 py-3 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  tab === item.id
                    ? 'border-teal-700 text-teal-800'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
        {statusMsg && (
          <div className="flex items-center justify-between rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-xs font-medium text-teal-900">
            <span>{statusMsg}</span>
            <button type="button" onClick={() => setStatusMsg('')}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {[
                { label: 'Total Patients', val: data.stats.totalPatients },
                { label: 'Total Drivers', val: data.stats.totalDrivers },
                { label: 'Pending Reviews', val: data.stats.pendingDrivers },
                { label: 'Approved Drivers', val: data.stats.approvedDrivers },
                { label: 'Rejected Drivers', val: data.stats.rejectedDrivers },
                { label: 'Total Bookings', val: data.stats.totalBookings },
                { label: 'Active Bookings', val: data.stats.activeBookings },
                { label: 'Completed Trips', val: data.stats.completedBookings },
                { label: 'Cancelled Trips', val: data.stats.cancelledBookings },
                { label: 'Active Road Units', val: activeDrivers.length },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="rounded-xl border border-slate-200 bg-white p-4"
                >
                  <p className="text-xs text-slate-500">{kpi.label}</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {kpi.val}
                  </p>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="font-display text-base font-bold text-slate-900">
                Recent Dispatch & Verification Alerts
              </h2>
              {data.notifications.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">No alerts yet.</p>
              ) : (
                <ul className="mt-4 divide-y divide-slate-100">
                  {data.notifications.map((n) => (
                    <li key={n.id} className="py-3 flex items-start justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                        <p className="text-xs text-slate-600">{n.message}</p>
                      </div>
                      <span className="font-mono text-[11px] text-slate-400 shrink-0">
                        {new Date(n.createdAt).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {tab === 'drivers' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 rounded-xl bg-white p-1 border border-slate-200">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'pending_review', label: 'Pending Approval' },
                  { id: 'approved', label: 'Approved' },
                  { id: 'rejected', label: 'Rejected' },
                  { id: 'suspended', label: 'Suspended' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setDriverFilter(f.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      driverFilter === f.id
                        ? 'bg-[#071A1D] text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Driver</th>
                    <th className="px-4 py-3">Vehicle & District</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredDrivers.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-500">
                        No drivers match this filter.
                      </td>
                    </tr>
                  ) : (
                    filteredDrivers.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{d.fullName}</div>
                          <div className="text-xs text-slate-500 font-mono">
                            {d.mobile} · {d.email}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <div className="font-mono font-semibold text-slate-900">
                            {d.vehicleNumber} ({d.ambulanceType.toUpperCase()})
                          </div>
                          <div className="text-slate-500">{d.district}</div>
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold capitalize">
                          {d.approvalStatus.replace(/_/g, ' ')} ·{' '}
                          {d.isActive ? 'Active' : 'Inactive'}
                        </td>
                        <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleInspectDocuments(d)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Review Docs
                          </button>
                          {d.approvalStatus !== 'approved' && (
                            <button
                              type="button"
                              onClick={() => handleDriverAction(d.id, 'approve')}
                              className="rounded-lg bg-teal-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                            >
                              Approve
                            </button>
                          )}
                          {d.isActive ? (
                            <button
                              type="button"
                              onClick={() => handleDriverAction(d.id, 'suspend')}
                              className="rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                            >
                              Suspend
                            </button>
                          ) : (
                            d.approvalStatus === 'suspended' && (
                              <button
                                type="button"
                                onClick={() => handleDriverAction(d.id, 'activate')}
                                className="rounded-lg bg-teal-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                              >
                                Activate
                              </button>
                            )
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'bookings' && (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3">Booking ID</th>
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Pickup → Destination</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Manual Dispatch / Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.bookings.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                      No ambulance bookings yet.
                    </td>
                  </tr>
                ) : (
                  data.bookings.map((b) => (
                    <tr key={b.id}>
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-bold text-slate-900">
                          {b.bookingCode}
                        </div>
                        <div className="text-[11px] uppercase text-slate-500">
                          {b.ambulanceType} · {b.bookingMode}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-semibold text-slate-900">{b.patientName}</div>
                        <div className="font-mono text-slate-500">{b.mobile}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 max-w-xs">
                        <div>
                          <strong>From:</strong> {b.district} ({b.pickupAddress})
                        </div>
                        <div>
                          <strong>To:</strong> {b.destinationAddress}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">
                        <span
                          className={
                            b.status === 'unassigned_escalated'
                              ? 'text-rose-600'
                              : b.status === 'completed'
                              ? 'text-teal-700'
                              : 'text-slate-800'
                          }
                        >
                          {b.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {['pending', 'unassigned_escalated'].includes(b.status) ? (
                          <div className="flex items-center gap-2">
                            <select
                              value={assignSelections[b.id] || ''}
                              onChange={(e) =>
                                setAssignSelections((prev) => ({
                                  ...prev,
                                  [b.id]: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs bg-white"
                            >
                              <option value="">Select Driver...</option>
                              {activeDrivers.map((drv) => (
                                <option key={drv.id} value={drv.id}>
                                  {drv.fullName} ({drv.vehicleNumber})
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => handleAssignBooking(b.id)}
                              className="rounded-lg bg-[#071A1D] px-2.5 py-1.5 text-xs font-semibold text-white"
                            >
                              Assign
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCancelBooking(b.id)}
                              className="rounded-lg border border-rose-300 px-2 py-1.5 text-xs font-semibold text-rose-600"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          b.status !== 'completed' &&
                          b.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => handleCancelBooking(b.id)}
                              className="rounded-lg border border-rose-300 px-2.5 py-1 text-xs font-semibold text-rose-600"
                            >
                              Cancel Trip
                            </button>
                          )
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'payments' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Private Registration Fee Ledger (Admin Only)
                </h2>
                <p className="text-xs text-slate-500">
                  Internal record view. Fee visibility remains hidden on public pages.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-2 rounded-lg bg-[#071A1D] px-4 py-2 text-xs font-semibold text-white hover:bg-teal-900"
              >
                <Download className="w-3.5 h-3.5" />
                Export Registration Records (CSV)
              </button>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Order ID</th>
                    <th className="px-4 py-3">Transaction ID</th>
                    <th className="px-4 py-3">Driver ID</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Provider</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.payments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                        No payment transactions recorded.
                      </td>
                    </tr>
                  ) : (
                    data.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-3 font-mono text-xs">{p.orderId}</td>
                        <td className="px-4 py-3 font-mono text-xs">
                          {p.transactionId || 'Pending'}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">#{p.driverId}</td>
                        <td className="px-4 py-3 font-mono text-xs font-bold tabular-nums">
                          ₹{p.amountInr} ({p.feeType})
                        </td>
                        <td className="px-4 py-3 text-xs capitalize">{p.provider}</td>
                        <td className="px-4 py-3 text-xs font-semibold capitalize">
                          {p.status}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'website' && cmsForm && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleSaveSettings}
              className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
            >
              <h2 className="font-display text-lg font-bold text-slate-900">
                Website Content & Contact Numbers
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Brand Name
                  </label>
                  <input
                    type="text"
                    value={cmsForm.brandName}
                    onChange={(e) => setCmsForm({ ...cmsForm, brandName: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Founder Name
                  </label>
                  <input
                    type="text"
                    value={cmsForm.founderName}
                    onChange={(e) => setCmsForm({ ...cmsForm, founderName: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Primary Emergency Contact Number
                  </label>
                  <input
                    type="tel"
                    value={cmsForm.primaryPhone}
                    onChange={(e) => setCmsForm({ ...cmsForm, primaryPhone: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    WhatsApp Contact Number
                  </label>
                  <input
                    type="tel"
                    value={cmsForm.whatsappPhone}
                    onChange={(e) => setCmsForm({ ...cmsForm, whatsappPhone: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Contact Email
                  </label>
                  <input
                    type="email"
                    value={cmsForm.contactEmail}
                    onChange={(e) => setCmsForm({ ...cmsForm, contactEmail: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Custom Logo Image URL (Optional)
                  </label>
                  <input
                    type="url"
                    placeholder="https://... (leave empty for default emblem)"
                    value={cmsForm.logoUrl}
                    onChange={(e) => setCmsForm({ ...cmsForm, logoUrl: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Website Announcement Banner
                </label>
                <input
                  type="text"
                  value={cmsForm.announcement}
                  onChange={(e) => setCmsForm({ ...cmsForm, announcement: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Hero Heading
                </label>
                <input
                  type="text"
                  value={cmsForm.heroTitle}
                  onChange={(e) => setCmsForm({ ...cmsForm, heroTitle: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Hero Subtitle
                </label>
                <input
                  type="text"
                  value={cmsForm.heroSubtitle}
                  onChange={(e) => setCmsForm({ ...cmsForm, heroSubtitle: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  About Us Description
                </label>
                <textarea
                  rows={3}
                  value={cmsForm.aboutBody}
                  onChange={(e) => setCmsForm({ ...cmsForm, aboutBody: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={cmsSaving}
                className="rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {cmsSaving ? 'Saving...' : 'Save Website Settings'}
              </button>
            </form>

            <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Road Ambulance Categories
              </h2>
              <p className="text-xs text-slate-500">
                Activate or deactivate road ambulance service categories.
              </p>
              <ul className="divide-y divide-slate-100">
                {data.categories.map((cat) => (
                  <li key={cat.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-sm text-slate-900">{cat.name}</div>
                      <div className="text-xs text-slate-500">{cat.shortCode}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleCategory(cat, 'isActive')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        cat.isActive
                          ? 'bg-teal-700 text-white'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {cat.isActive ? 'Active' : 'Inactive'}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {tab === 'testimonials' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Verified Patient Reviews Moderation
            </h2>
            {data.testimonials.length === 0 ? (
              <p className="text-sm text-slate-500">
                No verified patient reviews submitted yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.testimonials.map((t) => (
                  <div key={t.id} className="py-4 flex flex-wrap items-start justify-between gap-4">
                    <div className="max-w-2xl">
                      <p className="text-sm text-slate-800">“{t.quote}”</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {t.authorName} · {t.authorRole} · {t.district}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleTestimonial(t)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        t.isPublished
                          ? 'bg-teal-700 text-white'
                          : 'bg-slate-200 text-slate-800'
                      }`}
                    >
                      {t.isPublished ? 'Published on Homepage' : 'Publish to Homepage'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {selectedDriverDocs && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-3xl rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto space-y-5">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="font-display text-xl font-bold text-slate-900">
                  {selectedDriverDocs.driver.fullName} — Document Verification
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  {selectedDriverDocs.driver.vehicleNumber} · Licence:{' '}
                  {selectedDriverDocs.driver.licenceNumber} · Permit:{' '}
                  {selectedDriverDocs.driver.permitDetails}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDriverDocs(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {selectedDriverDocs.docs.map((doc) => (
                <div
                  key={doc.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                    <span className="capitalize">{doc.docType.replace(/_/g, ' ')}</span>
                    <span className="text-slate-500 truncate max-w-[140px]">{doc.fileName}</span>
                  </div>
                  {doc.fileData && doc.mimeType.startsWith('image/') ? (
                    <img
                      src={doc.fileData}
                      alt={doc.docType}
                      className="h-44 w-full rounded-lg object-cover border border-slate-200 bg-white"
                    />
                  ) : (
                    <div className="flex h-24 items-center justify-center rounded-lg border border-slate-200 bg-white text-xs text-slate-600">
                      PDF Document Attached ({doc.fileName})
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="border-t border-slate-200 pt-4 space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleDriverAction(selectedDriverDocs.driver.id, 'approve')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800"
                >
                  <Check className="w-4 h-4" />
                  Approve & Activate Driver
                </button>
                <div className="flex flex-1 items-center gap-2 min-w-[260px]">
                  <input
                    type="text"
                    placeholder="Rejection reason (optional)"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      handleDriverAction(selectedDriverDocs.driver.id, 'reject', rejectReason)
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-rose-700"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Reject
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
