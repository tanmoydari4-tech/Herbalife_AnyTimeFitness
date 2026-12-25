import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../../context/AppContext';
import { getT } from '../../i18n/translations';
import {
  EventItem,
  BookingItem,
  BookingTicketItem,
  PaymentItem,
  QualificationRecord,
  QualificationRule,
  SupportTicketItem,
  AnnouncementItem,
} from '../../types';
import {
  listPublishedEvents,
  listMemberBookings,
  listMemberTickets,
  listMemberPayments,
  listMemberQualificationRecords,
  listQualificationRules,
  listMemberSupportTickets,
  listPublishedAnnouncements,
  markNotificationRead,
  updateOwnProfile,
  seedDemoDataToFirestore,
  formatFirestoreDate,
} from '../../services/firestoreService';
import {
  apiGetMemberBundle,
  apiMarkNotificationRead,
  apiUpdateOwnProfile,
} from '../../services/portalApi';
import { DEMO_EVENTS, DEMO_QUALIFICATION_RULES, DEMO_ANNOUNCEMENTS } from '../../data/demoData';
import { LanguageSwitch, StatusLabel } from '../CommonUI';
import { MemberEventsView } from './MemberEventsView';
import { MemberQualificationView } from './MemberQualificationView';
import { MemberHelpDeskView } from './MemberHelpDeskView';
import {
  LayoutDashboard,
  Calendar,
  Ticket,
  CreditCard,
  Award,
  LifeBuoy,
  Bell,
  User,
  Shield,
  LogOut,
  Menu,
  X,
  Home,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';

export type MemberTab =
  | 'overview'
  | 'events'
  | 'bookings'
  | 'payments'
  | 'qualification'
  | 'helpdesk'
  | 'notifications'
  | 'profile';

interface MemberPortalProps {
  initialTab?: MemberTab;
  preselectEventId?: string;
  onGoHome: () => void;
  onSwitchToAdmin: () => void;
}

export const MemberPortal: React.FC<MemberPortalProps> = ({
  initialTab = 'overview',
  preselectEventId,
  onGoHome,
  onSwitchToAdmin,
}) => {
  const {
    user,
    authSource,
    profile,
    isAdmin,
    language,
    setLanguage,
    settings,
    notifications,
    setNotifications,
    unreadCount,
    refreshProfile,
    updateLocalProfile,
    getBearerToken,
    refreshNotifications,
    logout,
    showToast,
  } = useApp();
  const t = getT(language);

  const [activeTab, setActiveTab] = useState<MemberTab>(initialTab);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const [events, setEvents] = useState<EventItem[]>(DEMO_EVENTS);
  const [usingDemoEvents, setUsingDemoEvents] = useState(true);
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [tickets, setTickets] = useState<BookingTicketItem[]>([]);
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [qualRecords, setQualRecords] = useState<QualificationRecord[]>([]);
  const [qualRules, setQualRules] = useState<QualificationRule[]>(DEMO_QUALIFICATION_RULES);
  const [supportTickets, setSupportTickets] = useState<SupportTicketItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>(DEMO_ANNOUNCEMENTS);

  // Profile form
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editPhoto, setEditPhoto] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (profile) {
      setEditName(profile.fullName || '');
      setEditPhone(profile.phone || '');
      setEditCity(profile.city || '');
      setEditPhoto(profile.photoUrl || '');
    }
  }, [profile]);

  const loadAllMemberData = useCallback(async () => {
    if (!user && authSource !== 'local') return;
    setLoading(true);
    try {
      if (authSource === 'local') {
        const token = await getBearerToken();
        if (!token) return;
        const bundle = await apiGetMemberBundle(token);
        if (bundle.events.length > 0) {
          setEvents(bundle.events);
          setUsingDemoEvents(false);
        } else {
          setEvents(DEMO_EVENTS);
          setUsingDemoEvents(true);
        }
        setBookings(bundle.bookings || []);
        setTickets(bundle.tickets || []);
        setPayments(bundle.payments || []);
        setQualRecords(bundle.qualificationRecords || []);
        if (bundle.qualificationRules?.length > 0) setQualRules(bundle.qualificationRules);
        setSupportTickets(bundle.supportTickets || []);
        if (bundle.announcements?.length > 0) setAnnouncements(bundle.announcements);
        setNotifications(bundle.notifications || []);
      } else if (user) {
        const [evList, bList, tList, pList, qRecs, qRules, sTickets, anns] = await Promise.all([
          listPublishedEvents(),
          listMemberBookings(user.uid),
          listMemberTickets(user.uid),
          listMemberPayments(user.uid),
          listMemberQualificationRecords(user.uid),
          listQualificationRules(),
          listMemberSupportTickets(user.uid),
          listPublishedAnnouncements(),
        ]);

        if (evList.length > 0) {
          setEvents(evList);
          setUsingDemoEvents(false);
        } else {
          setEvents(DEMO_EVENTS);
          setUsingDemoEvents(true);
        }

        setBookings(bList);
        setTickets(tList);
        setPayments(pList);
        setQualRecords(qRecs);
        if (qRules.length > 0) setQualRules(qRules);
        setSupportTickets(sTickets);
        if (anns.length > 0) setAnnouncements(anns);
        await refreshNotifications();
      }
    } catch (err) {
      console.error('Error loading member portal:', err);
    } finally {
      setLoading(false);
    }
  }, [user, authSource, getBearerToken, refreshNotifications, setNotifications]);

  useEffect(() => {
    loadAllMemberData();
  }, [loadAllMemberData]);

  const handleSeedDemo = async () => {
    if (!profile || !isAdmin || authSource !== 'firebase') return;
    try {
      await seedDemoDataToFirestore(profile);
      showToast('Demo events, qualification rules, and sample records loaded to Firestore!', 'success');
      await loadAllMemberData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to seed demo data.', 'error');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user && authSource !== 'local') return;
    setSavingProfile(true);
    try {
      if (authSource === 'local') {
        const token = await getBearerToken();
        if (token) {
          const updated = await apiUpdateOwnProfile(token, {
            fullName: editName,
            phone: editPhone,
            city: editCity,
            photoUrl: editPhoto,
          });
          updateLocalProfile(updated);
        }
      } else if (user) {
        await updateOwnProfile(user.uid, {
          fullName: editName,
          phone: editPhone,
          city: editCity,
          photoUrl: editPhoto,
        });
        await refreshProfile();
      }
      showToast('Profile details updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed updating profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const navItems: { id: MemberTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: t.memberNav.overview, icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'events', label: t.memberNav.events, icon: <Calendar className="w-4 h-4" /> },
    { id: 'bookings', label: t.memberNav.bookings, icon: <Ticket className="w-4 h-4" /> },
    { id: 'payments', label: t.memberNav.payments, icon: <CreditCard className="w-4 h-4" /> },
    { id: 'qualification', label: t.memberNav.qualification, icon: <Award className="w-4 h-4" /> },
    { id: 'helpdesk', label: t.memberNav.helpdesk, icon: <LifeBuoy className="w-4 h-4" /> },
    {
      id: 'notifications',
      label: t.memberNav.notifications,
      icon: <Bell className="w-4 h-4" />,
      badge: unreadCount,
    },
    { id: 'profile', label: t.memberNav.profile, icon: <User className="w-4 h-4" /> },
  ];

  const latestQual = qualRecords.length > 0 ? qualRecords[qualRecords.length - 1] : null;
  const qualPct = latestQual
    ? Math.min(
        100,
        Math.round((latestQual.qualifyingVolume / Math.max(latestQual.targetVolume, 1)) * 100),
      )
    : 0;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0B3B24] text-white">
      <div className="px-5 h-16 flex items-center justify-between border-b border-white/10">
        <button
          type="button"
          onClick={onGoHome}
          className="text-base font-bold tracking-tight text-white whitespace-nowrap"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {settings.platformName}
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden text-white/75 hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-4 py-4 border-b border-white/10">
        <div className="text-sm font-semibold text-white truncate">
          {profile?.fullName || user?.email}
        </div>
        <div className="text-xs font-mono text-white/65 mt-0.5">
          {profile?.memberId || 'HC-MEMBER'} · {profile?.city || 'India'}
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
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                active
                  ? 'bg-white text-[#0B3B24] font-semibold'
                  : 'text-white/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                {item.icon}
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge ? (
                <span
                  className={`text-xs font-mono font-bold ${
                    active ? 'text-[#15803D]' : 'text-[#86EFAC]'
                  }`}
                >
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/10 space-y-2">
        {isAdmin && (
          <button
            type="button"
            onClick={onSwitchToAdmin}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold bg-[#15803D] hover:bg-[#199447] text-white transition-colors"
          >
            <Shield className="w-4 h-4" />
            <span>{t.memberNav.switchToAdmin}</span>
          </button>
        )}
        <button
          type="button"
          onClick={onGoHome}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-white/75 hover:bg-white/10 hover:text-white transition-colors"
        >
          <Home className="w-4 h-4" />
          <span>Public Website</span>
        </button>
        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-white/75 hover:bg-white/10 hover:text-white transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>{t.auth.signOut}</span>
        </button>
      </div>
    </div>
  );

  const activeNavTitle = navItems.find((n) => n.id === activeTab)?.label || t.memberNav.overview;

  return (
    <div className="min-h-screen bg-[#F8FAF8] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">{sidebarContent}</div>
          <div
            className="flex-1 bg-black/45"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 bg-white border-b border-[#E2EAE4] px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#0B3B24]"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-[#5F7A6A] hidden sm:block">Member Portal /</div>
            <h1 className="text-base font-bold text-[#0B3B24] truncate">{activeNavTitle}</h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={loadAllMemberData}
              title={t.common.refresh}
              className="p-2 text-[#4A6355] hover:text-[#0B3B24] rounded-lg border border-[#E2EAE4]"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <LanguageSwitch language={language} onChange={setLanguage} />
          </div>
        </header>

        <main className="flex-1 p-6 max-w-[1240px] w-full mx-auto space-y-6">
          {/* Pending Admin Approval Notice */}
          {profile?.accountStatus === 'pending' && (
            <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-4 flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
              <p className="text-xs text-[#92400E] leading-relaxed">
                {t.dashboard.pendingApprovalBanner}
              </p>
            </div>
          )}

          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Welcome Header Strip */}
              <div className="bg-white border border-[#E2EAE4] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-[#4A6355] font-mono">
                    {t.dashboard.memberId}: {profile?.memberId || '—'} ·{' '}
                    <StatusLabel status={(profile?.accountStatus || 'active').toUpperCase()} />
                  </div>
                  <h2 className="text-2xl font-bold text-[#0B3B24] mt-1">
                    {t.dashboard.welcome}, {profile?.fullName || 'Member'}
                  </h2>
                  <p className="text-xs text-[#4A6355] mt-1">
                    {profile?.email} · {profile?.city || 'India'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab('events')}
                    className="px-4 py-2.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg whitespace-nowrap"
                  >
                    Browse Events
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('helpdesk')}
                    className="px-4 py-2.5 text-xs font-semibold text-[#0B3B24] border border-[#D4E0D8] hover:border-[#0B3B24] rounded-lg whitespace-nowrap"
                  >
                    Need Support?
                  </button>
                </div>
              </div>

              {/* Qualification & Volume Summary KPIs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#E2EAE4] rounded-xl p-5">
                  <div className="text-xs text-[#4A6355]">{t.dashboard.currentQual}</div>
                  <div className="text-lg font-bold text-[#0B3B24] mt-1">
                    {latestQual?.currentQualification || profile?.currentQualification || 'Member'}
                  </div>
                  <div className="text-xs text-[#15803D] mt-1">
                    Next: {latestQual?.nextQualification || profile?.nextQualification || 'Senior Consultant'}
                  </div>
                </div>
                <div className="bg-white border border-[#E2EAE4] rounded-xl p-5">
                  <div className="text-xs text-[#4A6355]">{t.dashboard.personalVol}</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#0B3B24] mt-1">
                    {(latestQual?.personalVolume ?? 0).toLocaleString('en-IN')}
                  </div>
                  <div className="text-xs text-[#4A6355] mt-1">
                    {latestQual ? `Month ${latestQual.month}` : 'No monthly data yet'}
                  </div>
                </div>
                <div className="bg-white border border-[#E2EAE4] rounded-xl p-5">
                  <div className="text-xs text-[#4A6355]">{t.dashboard.qualifyingVol}</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#15803D] mt-1">
                    {(latestQual?.qualifyingVolume ?? 0).toLocaleString('en-IN')}
                  </div>
                  <div className="text-xs text-[#4A6355] mt-1">
                    Progress: <strong className="font-mono">{qualPct}%</strong> of target
                  </div>
                </div>
                <div className="bg-white border border-[#E2EAE4] rounded-xl p-5">
                  <div className="text-xs text-[#4A6355]">{t.dashboard.downlineVol}</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#0B3B24] mt-1">
                    {latestQual?.downlineAuthorized
                      ? latestQual.downlineVolume.toLocaleString('en-IN')
                      : '—'}
                  </div>
                  <div className="text-xs text-[#4A6355] mt-1">
                    {latestQual?.downlineAuthorized ? 'Authorized Data' : 'Restricted / Admin Managed'}
                  </div>
                </div>
              </div>

              {/* 2-Column Main Grid: Upcoming Events + Recent Bookings / Announcements */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-[#E2EAE4] rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-[#E2EAE4] flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#0B3B24]">{t.dashboard.upcomingEvents}</h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('events')}
                      className="text-xs font-semibold text-[#15803D] hover:underline"
                    >
                      View all
                    </button>
                  </div>
                  <div className="divide-y divide-[#EDF2EE]">
                    {events.slice(0, 3).map((ev) => (
                      <div
                        key={ev.id}
                        className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-[#FAFDFB]"
                      >
                        <div className="min-w-0">
                          <div className="text-xs text-[#4A6355] font-mono">
                            {ev.city} · {ev.eventDate}
                            {ev.isDemo && ' · Demo'}
                          </div>
                          <div className="text-sm font-semibold text-[#0B3B24] truncate mt-0.5">
                            {language === 'bn' && ev.titleBn ? ev.titleBn : ev.title}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTab('events')}
                          className="px-3 py-1.5 text-xs font-semibold text-[#15803D] border border-[#CFE2D4] hover:bg-[#F2F9F4] rounded-lg whitespace-nowrap"
                        >
                          ₹{ev.basePrice} · Book
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-5 space-y-6">
                  {/* Announcements */}
                  <div className="bg-white border border-[#E2EAE4] rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-[#E2EAE4]">
                      <h3 className="text-sm font-bold text-[#0B3B24]">
                        {t.dashboard.announcements}
                      </h3>
                    </div>
                    <div className="divide-y divide-[#EDF2EE]">
                      {announcements.slice(0, 3).map((a) => (
                        <div key={a.id} className="p-4">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-xs font-bold text-[#0B3B24]">
                              {language === 'bn' && a.titleBn ? a.titleBn : a.title}
                            </span>
                            {a.priority === 'important' && (
                              <span className="text-[11px] font-semibold text-[#B45309]">
                                Important
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#4A6355] leading-relaxed">
                            {language === 'bn' && a.bodyBn ? a.bodyBn : a.body}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Quick Bookings & Support Summary */}
                  <div className="bg-white border border-[#E2EAE4] rounded-xl p-5 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#4A6355]">{t.dashboard.recentBookings}</span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('bookings')}
                        className="font-mono font-bold text-[#0B3B24] hover:text-[#15803D]"
                      >
                        {bookings.length} total →
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#4A6355]">{t.dashboard.supportStatus}</span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('helpdesk')}
                        className="font-mono font-bold text-[#0B3B24] hover:text-[#15803D]"
                      >
                        {supportTickets.filter((s) => s.status !== 'Closed').length} open →
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* EVENTS / BOOKINGS / PAYMENTS TABS */}
          {(activeTab === 'events' || activeTab === 'bookings' || activeTab === 'payments') && (
            <MemberEventsView
              section={activeTab}
              events={events}
              usingDemoEvents={usingDemoEvents}
              bookings={bookings}
              tickets={tickets}
              payments={payments}
              preselectEventId={preselectEventId}
              onRefresh={loadAllMemberData}
              onSeedDemo={isAdmin ? handleSeedDemo : undefined}
            />
          )}

          {/* QUALIFICATION CENTER TAB */}
          {activeTab === 'qualification' && (
            <MemberQualificationView records={qualRecords} rules={qualRules} />
          )}

          {/* HELP DESK TAB */}
          {activeTab === 'helpdesk' && (
            <MemberHelpDeskView tickets={supportTickets} onRefresh={loadAllMemberData} />
          )}

          {/* NOTIFICATIONS TAB */}
          {activeTab === 'notifications' && (
            <div className="bg-white border border-[#E2EAE4] rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[#E2EAE4] flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#0B3B24]">In-App Notifications</h3>
                <span className="text-xs text-[#4A6355] font-mono">
                  {unreadCount} unread
                </span>
              </div>
              {notifications.length === 0 ? (
                <div className="p-10 text-center text-sm text-[#4A6355]">
                  You have no notifications yet.
                </div>
              ) : (
                <div className="divide-y divide-[#EDF2EE]">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`px-6 py-4 flex items-start justify-between gap-4 ${
                        n.isRead ? 'bg-white' : 'bg-[#F2F9F4]'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-semibold text-[#0B3B24]">{n.title}</div>
                        <p className="text-xs text-[#4A6355] mt-1">{n.message}</p>
                        <div className="text-[11px] font-mono text-[#6B8274] mt-1.5">
                          {formatFirestoreDate(n.createdAt)}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        {!n.isRead && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (authSource === 'local') {
                                const token = await getBearerToken();
                                if (token) await apiMarkNotificationRead(token, n.id);
                              } else {
                                await markNotificationRead(n.id);
                              }
                              await refreshNotifications();
                            }}
                            className="text-xs font-semibold text-[#15803D] hover:underline"
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* PROFILE TAB */}
          {activeTab === 'profile' && (
            <div className="max-w-2xl bg-white border border-[#E2EAE4] rounded-xl p-6 space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-[#EDF2EE]">
                <div>
                  <h3 className="text-base font-bold text-[#0B3B24]">Member Profile</h3>
                  <p className="text-xs text-[#4A6355] font-mono mt-0.5">
                    Member ID: {profile?.memberId} · Status:{' '}
                    <StatusLabel status={(profile?.accountStatus || 'active').toUpperCase()} />
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                      Email Address (Read-only)
                    </label>
                    <input
                      type="email"
                      disabled
                      value={profile?.email || ''}
                      className="w-full px-3.5 py-2 text-sm border border-[#E2EAE4] bg-[#F4F8F5] text-[#5F7A6A] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      placeholder="+91 98300 00000"
                      className="w-full px-3.5 py-2 text-sm border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#2E4839] mb-1">City</label>
                    <input
                      type="text"
                      value={editCity}
                      onChange={(e) => setEditCity(e.target.value)}
                      placeholder="Kolkata"
                      className="w-full px-3.5 py-2 text-sm border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                    Profile Picture URL (Optional)
                  </label>
                  <input
                    type="url"
                    value={editPhoto}
                    onChange={(e) => setEditPhoto(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3.5 py-2 text-sm border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
                  />
                </div>

                <div className="pt-2 flex items-center justify-between">
                  <span className="text-xs text-[#6B8274]">
                    Qualification level & account status are managed by administrators.
                  </span>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-5 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg disabled:opacity-60"
                  >
                    {savingProfile ? 'Saving...' : t.common.save}
                  </button>
                </div>
              </form>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
