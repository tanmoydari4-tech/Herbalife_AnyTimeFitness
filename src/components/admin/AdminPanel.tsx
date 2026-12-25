import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../../context/AppContext';
import { getT } from '../../i18n/translations';
import {
  MemberProfile,
  EventItem,
  BookingItem,
  PaymentItem,
  QualificationRecord,
  QualificationRule,
  SupportTicketItem,
  AnnouncementItem,
  AdminSettings,
  UserRoleType,
} from '../../types';
import {
  listAllProfiles,
  listAllRoles,
  listAllEventsAdmin,
  listAllBookingsAdmin,
  listAllPaymentsAdmin,
  listAllQualificationRecordsAdmin,
  listQualificationRules,
  listAllSupportTicketsAdmin,
  listAllAnnouncementsAdmin,
  saveAdminSettings,
  seedDemoDataToFirestore,
} from '../../services/firestoreService';
import { apiGetAdminBundle } from '../../services/portalApi';
import { LanguageSwitch, StatusLabel } from '../CommonUI';
import { AdminOperationsView } from './AdminOperationsView';
import { AdminInsightsView } from './AdminInsightsView';
import { CoachAdminManager } from './CoachAdminManager';
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  Calendar,
  Ticket,
  CreditCard,
  Award,
  LifeBuoy,
  Megaphone,
  BarChart3,
  Settings,
  UserCheck,
  ArrowLeft,
  LogOut,
  Menu,
  X,
  RefreshCw,
  Database,
} from 'lucide-react';

type AdminTab =
  | 'overview'
  | 'coaches'
  | 'members'
  | 'events'
  | 'bookings'
  | 'payments'
  | 'qualification'
  | 'helpdesk'
  | 'announcements'
  | 'reports'
  | 'settings'
  | 'profile';

interface AdminPanelProps {
  onSwitchToMember: () => void;
  onGoHome: () => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({ onSwitchToMember, onGoHome }) => {
  const {
    user,
    authSource,
    profile,
    isAdmin,
    isMainAdmin,
    coachUserId,
    getBearerToken,
    language,
    setLanguage,
    settings,
    refreshSettings,
    logout,
    showToast,
  } = useApp();
  const t = getT(language);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [roles, setRoles] = useState<Record<string, UserRoleType>>({});
  const [events, setEvents] = useState<EventItem[]>([]);
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [qualRecords, setQualRecords] = useState<QualificationRecord[]>([]);
  const [qualRules, setQualRules] = useState<QualificationRule[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicketItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);

  // Settings local form
  const [draftSettings, setDraftSettings] = useState<AdminSettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setDraftSettings(settings);
  }, [settings]);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      if (authSource === 'local') {
        const token = await getBearerToken();
        if (!token) return;
        const bundle = await apiGetAdminBundle(token);
        setMembers(bundle.members || []);
        setRoles({});
        setEvents(bundle.events || []);
        setBookings(bundle.bookings || []);
        setPayments(bundle.payments || []);
        setQualRecords(bundle.qualificationRecords || []);
        setQualRules(bundle.qualificationRules || []);
        setSupportTickets(bundle.supportTickets || []);
        setAnnouncements(bundle.announcements || []);
      } else {
        const [mList, rMap, evList, bList, pList, qRecs, qRules, sList, aList] = await Promise.all([
          listAllProfiles(),
          listAllRoles(),
          listAllEventsAdmin(),
          listAllBookingsAdmin(),
          listAllPaymentsAdmin(),
          listAllQualificationRecordsAdmin(),
          listQualificationRules(),
          listAllSupportTicketsAdmin(),
          listAllAnnouncementsAdmin(),
        ]);
        setMembers(mList);
        setRoles(rMap);
        setEvents(evList);
        setBookings(bList);
        setPayments(pList);
        setQualRecords(qRecs);
        setQualRules(qRules);
        setSupportTickets(sList);
        setAnnouncements(aList);
      }
    } catch (err) {
      console.error('Admin load error:', err);
      showToast('Some admin collections could not be loaded.', 'error');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, authSource, getBearerToken, showToast]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#F8FAF8] flex items-center justify-center p-6">
        <div className="bg-white border border-[#DCE6DF] rounded-xl p-8 max-w-md text-center space-y-4">
          <h2 className="text-lg font-bold text-[#0B3B24]">Administrator Access Required</h2>
          <p className="text-sm text-[#4A6355]">
            Your account does not currently have administrator privileges.
          </p>
          <button
            type="button"
            onClick={onSwitchToMember}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#15803D] rounded-lg"
          >
            Return to Member Portal
          </button>
        </div>
      </div>
    );
  }

  const handleSeedDemo = async () => {
    if (!profile || authSource !== 'firebase') return;
    setSeeding(true);
    try {
      await seedDemoDataToFirestore(profile);
      await refreshSettings();
      await loadAdminData();
      showToast('Demo events, qualification rules, announcements & sample records seeded!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Seeding failed.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isMainAdmin) return;
    setSavingSettings(true);
    try {
      await saveAdminSettings(draftSettings, user.uid);
      await refreshSettings();
      showToast('Website settings saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed saving settings.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  // Required 7 Admin Dashboard Statistics
  const stats = [
    { label: 'Total Members', value: members.length },
    {
      label: 'Active Members',
      value: members.filter((m) => m.accountStatus === 'active').length,
    },
    { label: 'Total Events', value: events.length },
    { label: 'Total Bookings', value: bookings.length },
    {
      label: 'Pending Payments',
      value: payments.filter((p) => p.status === 'pending').length,
      highlight: true,
    },
    {
      label: 'Confirmed Bookings',
      value: bookings.filter((b) => b.bookingStatus === 'confirmed').length,
    },
    {
      label: 'Open Support Tickets',
      value: supportTickets.filter((s) => s.status !== 'Closed' && s.status !== 'Resolved').length,
    },
  ];

  const allNavItems: { id: AdminTab; label: string; icon: React.ReactNode; mainOnly?: boolean }[] = [
    { id: 'overview', label: t.adminNav.overview, icon: <LayoutDashboard className="w-4 h-4" /> },
    {
      id: 'coaches',
      label: language === 'bn' ? 'কোচ অ্যাডমিন (ID/Pass)' : 'Coach Admins',
      icon: <ShieldCheck className="w-4 h-4" />,
      mainOnly: true,
    },
    { id: 'members', label: t.adminNav.members, icon: <Users className="w-4 h-4" /> },
    { id: 'events', label: t.adminNav.events, icon: <Calendar className="w-4 h-4" /> },
    { id: 'bookings', label: t.adminNav.bookings, icon: <Ticket className="w-4 h-4" /> },
    { id: 'payments', label: t.adminNav.payments, icon: <CreditCard className="w-4 h-4" /> },
    { id: 'qualification', label: t.adminNav.qualification, icon: <Award className="w-4 h-4" /> },
    { id: 'helpdesk', label: t.adminNav.helpdesk, icon: <LifeBuoy className="w-4 h-4" /> },
    { id: 'announcements', label: t.adminNav.announcements, icon: <Megaphone className="w-4 h-4" /> },
    { id: 'reports', label: t.adminNav.reports, icon: <BarChart3 className="w-4 h-4" /> },
    {
      id: 'settings',
      label: t.adminNav.settings,
      icon: <Settings className="w-4 h-4" />,
      mainOnly: true,
    },
    { id: 'profile', label: t.adminNav.profile, icon: <UserCheck className="w-4 h-4" /> },
  ];
  const navItems = allNavItems.filter((item) => !item.mainOnly || isMainAdmin);

  const sidebar = (
    <div className="flex flex-col h-full bg-[#072617] text-white">
      <div className="px-5 h-16 flex items-center justify-between border-b border-white/10">
        <button
          type="button"
          onClick={onGoHome}
          className="text-base font-bold tracking-tight text-white whitespace-nowrap"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {isMainAdmin ? 'Main Admin Console' : 'Coach Admin Console'}
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden text-white/75"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-4 py-3 border-b border-white/10 text-xs">
        <div className="font-semibold text-white truncate">{profile?.fullName || 'Admin'}</div>
        <div className="font-mono text-white/65 truncate mt-0.5">
          {isMainAdmin ? 'MAIN ADMIN' : `COACH · ${coachUserId || profile?.memberId}`}
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                active
                  ? 'bg-white text-[#072617] font-semibold'
                  : 'text-white/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              {item.icon}
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/10 space-y-2">
        <button
          type="button"
          onClick={onSwitchToMember}
          className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-xs font-semibold bg-[#15803D] hover:bg-[#199447] text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t.adminNav.switchToMember}</span>
        </button>
        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-white/75 hover:bg-white/10"
        >
          <LogOut className="w-4 h-4" />
          <span>{t.auth.signOut}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAF8] flex">
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">{sidebar}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">{sidebar}</div>
          <div className="flex-1 bg-black/45" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 bg-white border-b border-[#E2EAE4] px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#0B3B24]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-xs text-[#5F7A6A] hidden sm:inline">
              {isMainAdmin ? 'Main Admin /' : 'Coach Admin /'}
            </span>
            <h1 className="text-base font-bold text-[#0B3B24] truncate">
              {navItems.find((n) => n.id === activeTab)?.label}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={loadAdminData}
              className="p-2 text-[#4A6355] hover:text-[#0B3B24] rounded-lg border border-[#E2EAE4]"
              title="Refresh data"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <LanguageSwitch language={language} onChange={setLanguage} />
          </div>
        </header>

        <main className="flex-1 p-6 max-w-[1260px] w-full mx-auto space-y-6">
          {/* MODULE 1: DASHBOARD OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Main Admin Coach Credential Quick Card */}
              {isMainAdmin && (
                <div className="bg-[#0B3B24] text-white rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="w-5 h-5 text-[#86EFAC] shrink-0 mt-0.5" />
                    <div>
                      <h3 className="text-sm font-bold">
                        {language === 'bn'
                          ? 'কোচ অ্যাডমিন ইউজার আইডি ও পাসওয়ার্ড ম্যানেজমেন্ট'
                          : 'Coach Admin User ID & Password Control'}
                      </h3>
                      <p className="text-xs text-white/80 mt-0.5">
                        {language === 'bn'
                          ? 'মেইন অ্যাডমিন হিসেবে নতুন কোচ অ্যাডমিনের ইউজার আইডি ও পাসওয়ার্ড তৈরি করুন, পরিবর্তন করুন বা সাসপেন্ড করুন।'
                          : 'Create Coach Admin accounts with custom User IDs and Passwords, reset credentials, or manage coach access.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('coaches')}
                    className="px-4 py-2 text-xs font-semibold text-[#0B3B24] bg-white hover:bg-[#EAF3EC] rounded-lg whitespace-nowrap"
                  >
                    {language === 'bn' ? 'কোচ অ্যাডমিন সেট করুন' : 'Manage Coach Admins'}
                  </button>
                </div>
              )}

              {/* Demo Seed Banner (Firestore Main Admin) */}
              {authSource === 'firebase' && (
                <div className="bg-white border border-[#DCE6DF] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <Database className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" />
                    <div>
                      <h3 className="text-sm font-bold text-[#0B3B24]">
                        Sample Demo Data Control
                      </h3>
                      <p className="text-xs text-[#4A6355] mt-0.5">
                        Populate 3 clearly labelled demo events, ticket categories, qualification
                        reference guides, announcements, and sample volume history into Firestore
                        for testing.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={handleSeedDemo}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg disabled:opacity-60 whitespace-nowrap"
                  >
                    {seeding ? 'Loading Demo Data...' : t.common.seedDemo}
                  </button>
                </div>
              )}

              {/* 7 Admin Dashboard KPIs */}
              <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-4">
                {stats.map((s) => (
                  <div
                    key={s.label}
                    className="bg-white border border-[#E2EAE4] rounded-xl p-4 flex flex-col justify-between"
                  >
                    <div className="text-xs text-[#4A6355]">{s.label}</div>
                    <div
                      className={`text-2xl font-bold font-mono tabular-nums mt-2 ${
                        s.highlight && s.value > 0 ? 'text-[#B45309]' : 'text-[#0B3B24]'
                      }`}
                    >
                      {s.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* Quick Action Queues */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-[#E2EAE4] rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-[#E2EAE4] flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#0B3B24]">
                      Pending Payment Approvals
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('payments')}
                      className="text-xs font-semibold text-[#15803D] hover:underline"
                    >
                      Manage all
                    </button>
                  </div>
                  <div className="divide-y divide-[#EDF2EE]">
                    {payments
                      .filter((p) => p.status === 'pending')
                      .slice(0, 5)
                      .map((p) => (
                        <div
                          key={p.id}
                          className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <div className="font-semibold text-[#0B3B24]">{p.memberName}</div>
                            <div className="text-[#4A6355] font-mono">
                              {p.bookingCode} · UTR: {p.upiTransactionId || 'Cash'}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-mono font-bold text-[#0B3B24]">₹{p.amount}</div>
                            <StatusLabel status="PENDING" />
                          </div>
                        </div>
                      ))}
                    {payments.filter((p) => p.status === 'pending').length === 0 && (
                      <div className="p-8 text-center text-xs text-[#4A6355]">
                        No pending payments to verify.
                      </div>
                    )}
                  </div>
                </div>

                <div className="bg-white border border-[#E2EAE4] rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-[#E2EAE4] flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#0B3B24]">Open Support Tickets</h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('helpdesk')}
                      className="text-xs font-semibold text-[#15803D] hover:underline"
                    >
                      Open Help Desk Queue
                    </button>
                  </div>
                  <div className="divide-y divide-[#EDF2EE]">
                    {supportTickets
                      .filter((s) => s.status !== 'Closed' && s.status !== 'Resolved')
                      .slice(0, 5)
                      .map((tk) => (
                        <div
                          key={tk.id}
                          className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-[#0B3B24] truncate">
                              {tk.subject}
                            </div>
                            <div className="text-[#4A6355]">
                              {tk.ticketNumber} · {tk.memberName} · {tk.category}
                            </div>
                          </div>
                          <StatusLabel status={tk.status} />
                        </div>
                      ))}
                    {supportTickets.filter((s) => s.status !== 'Closed' && s.status !== 'Resolved')
                      .length === 0 && (
                      <div className="p-8 text-center text-xs text-[#4A6355]">
                        No open support tickets.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* MAIN ADMIN MODULE: COACH ADMINS (USER ID & PASSWORD) */}
          {activeTab === 'coaches' && isMainAdmin && <CoachAdminManager />}

          {/* MODULES 2-5 */}
          {(activeTab === 'members' ||
            activeTab === 'events' ||
            activeTab === 'bookings' ||
            activeTab === 'payments') && (
            <AdminOperationsView
              section={activeTab}
              members={members}
              roles={roles}
              events={events}
              bookings={bookings}
              payments={payments}
              onRefresh={loadAdminData}
            />
          )}

          {/* MODULES 6-9 */}
          {(activeTab === 'qualification' ||
            activeTab === 'helpdesk' ||
            activeTab === 'announcements' ||
            activeTab === 'reports') && (
            <AdminInsightsView
              section={activeTab}
              members={members}
              events={events}
              bookings={bookings}
              payments={payments}
              qualRecords={qualRecords}
              qualRules={qualRules}
              supportTickets={supportTickets}
              announcements={announcements}
              onRefresh={loadAdminData}
            />
          )}

          {/* MODULE 10: WEBSITE SETTINGS (MAIN ADMIN ONLY) */}
          {activeTab === 'settings' && isMainAdmin && (
            <form
              onSubmit={handleSaveSettings}
              className="max-w-2xl bg-white border border-[#E2EAE4] rounded-xl p-6 space-y-5"
            >
              <div>
                <h3 className="text-base font-bold text-[#0B3B24]">Website & Payment Settings</h3>
                <p className="text-xs text-[#4A6355] mt-0.5">
                  Changes here immediately update UPI QR codes, WhatsApp support links, and member
                  registration approval behavior across the portal.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                    Platform Name
                  </label>
                  <input
                    type="text"
                    required
                    value={draftSettings.platformName}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, platformName: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                    WhatsApp Support Number (with country code)
                  </label>
                  <input
                    type="text"
                    required
                    value={draftSettings.whatsappNumber}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, whatsappNumber: e.target.value })
                    }
                    placeholder="+919830012345"
                    className="w-full px-3 py-2 text-sm font-mono border border-[#D4E0D8] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                    Official UPI ID (for QR Code generation)
                  </label>
                  <input
                    type="text"
                    required
                    value={draftSettings.upiId}
                    onChange={(e) => setDraftSettings({ ...draftSettings, upiId: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#D4E0D8] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                    UPI Payee Name
                  </label>
                  <input
                    type="text"
                    required
                    value={draftSettings.upiPayeeName}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, upiPayeeName: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                    Support Email
                  </label>
                  <input
                    type="email"
                    required
                    value={draftSettings.supportEmail}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, supportEmail: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                    Support Hours
                  </label>
                  <input
                    type="text"
                    value={draftSettings.supportHours}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, supportHours: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-3 pt-2 border-t border-[#EDF2EE]">
                <label className="flex items-center gap-2.5 text-sm text-[#0B3B24]">
                  <input
                    type="checkbox"
                    checked={draftSettings.requireMemberApproval}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        requireMemberApproval: e.target.checked,
                      })
                    }
                  />
                  <span>Require admin approval before new member registrations can book events</span>
                </label>
                <label className="flex items-center gap-2.5 text-sm text-[#0B3B24]">
                  <input
                    type="checkbox"
                    checked={draftSettings.enableOnlineGateway}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        enableOnlineGateway: e.target.checked,
                      })
                    }
                  />
                  <span>Enable Online Payment Gateway option in Event Booking modal</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={savingSettings}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg"
              >
                {savingSettings ? 'Saving...' : 'Save Website Settings'}
              </button>
            </form>
          )}

          {/* MODULE 11: ADMIN PROFILE */}
          {activeTab === 'profile' && (
            <div className="max-w-xl bg-white border border-[#E2EAE4] rounded-xl p-6 space-y-4">
              <h3 className="text-base font-bold text-[#0B3B24]">
                {isMainAdmin ? 'Main Administrator Profile' : 'Coach Admin Profile'}
              </h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between py-2 border-b border-[#EDF2EE]">
                  <span className="text-[#4A6355]">Full Name</span>
                  <span className="font-semibold text-[#0B3B24]">{profile?.fullName}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-[#EDF2EE]">
                  <span className="text-[#4A6355]">
                    {isMainAdmin ? 'Email' : 'Coach Admin User ID'}
                  </span>
                  <span className="font-mono text-[#0B3B24]">
                    {isMainAdmin ? profile?.email : coachUserId || profile?.memberId}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-[#EDF2EE]">
                  <span className="text-[#4A6355]">Member / Coach Code</span>
                  <span className="font-mono text-[#0B3B24]">{profile?.memberId}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-[#EDF2EE]">
                  <span className="text-[#4A6355]">Role Access</span>
                  <StatusLabel
                    status={isMainAdmin ? 'MAIN ADMIN' : 'COACH ADMIN'}
                    tone="green"
                  />
                </div>
              </div>
              <p className="text-xs text-[#4A6355] leading-relaxed">
                {isMainAdmin
                  ? 'Main Admin permissions are cryptographically enforced server-side and in Firestore Security Rules.'
                  : 'Coach Admin sessions are issued with server-signed tokens and managed by the Main Admin.'}
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
