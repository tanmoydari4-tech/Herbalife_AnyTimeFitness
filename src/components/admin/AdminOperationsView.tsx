import React, { useState } from 'react';
import {
  MemberProfile,
  EventItem,
  BookingItem,
  PaymentItem,
  UserRoleType,
  AccountStatus,
} from '../../types';
import { ASSETS } from '../../data/demoData';
import { useApp } from '../../context/AppContext';
import {
  adminUpdateMemberProfile,
  adminSetUserRole,
  adminCreateEvent,
  adminToggleEventPublish,
  adminDeleteEvent,
  adminCancelBooking,
  adminVerifyPayment,
  formatFirestoreDate,
} from '../../services/firestoreService';
import {
  apiAdminUpdateMemberStatus,
  apiAdminCreateEvent,
  apiAdminToggleEventPublish,
  apiAdminDeleteEvent,
  apiAdminCancelBooking,
  apiAdminVerifyPayment,
} from '../../services/portalApi';
import { StatusLabel } from '../CommonUI';
import { Plus, Trash2, Check, X, Search } from 'lucide-react';

interface AdminOperationsViewProps {
  section: 'members' | 'events' | 'bookings' | 'payments';
  members: MemberProfile[];
  roles: Record<string, UserRoleType>;
  events: EventItem[];
  bookings: BookingItem[];
  payments: PaymentItem[];
  onRefresh: () => Promise<void>;
}

export const AdminOperationsView: React.FC<AdminOperationsViewProps> = ({
  section,
  members,
  roles,
  events,
  bookings,
  payments,
  onRefresh,
}) => {
  const { user, profile, authSource, isMainAdmin, getBearerToken, showToast } = useApp();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Create Event Modal State
  const [showCreateEvent, setShowCreateEvent] = useState(false);
  const [evTitle, setEvTitle] = useState('');
  const [evTitleBn, setEvTitleBn] = useState('');
  const [evDesc, setEvDesc] = useState('');
  const [evVenue, setEvVenue] = useState('');
  const [evCity, setEvCity] = useState('Kolkata');
  const [evDate, setEvDate] = useState('2027-03-15');
  const [evTime, setEvTime] = useState('10:00 AM – 05:00 PM');
  const [evDeadline, setEvDeadline] = useState('2027-03-10');
  const [evImage, setEvImage] = useState(ASSETS.eventKolkata);
  const [evPublished, setEvPublished] = useState(true);
  const [catName1, setCatName1] = useState('General Member Pass');
  const [catPrice1, setCatPrice1] = useState(800);
  const [catCap1, setCatCap1] = useState(150);
  const [catName2, setCatName2] = useState('VIP Leadership Pass');
  const [catPrice2, setCatPrice2] = useState(1500);
  const [catCap2, setCatCap2] = useState(50);

  // Payment verify modal
  const [verifyTarget, setVerifyTarget] = useState<PaymentItem | null>(null);
  const [verifyNote, setVerifyNote] = useState('');

  // =========================================================================
  // MODULE 2: MEMBER MANAGEMENT
  // =========================================================================
  if (section === 'members') {
    const filtered = members.filter((m) => {
      if (statusFilter !== 'all' && m.accountStatus !== statusFilter) return false;
      const q = search.trim().toLowerCase();
      if (
        q &&
        !m.fullName.toLowerCase().includes(q) &&
        !m.email.toLowerCase().includes(q) &&
        !m.memberId.toLowerCase().includes(q) &&
        !m.city.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    const handleStatusChange = async (m: MemberProfile, nextStatus: AccountStatus) => {
      setBusyId(m.uid);
      try {
        if (authSource === 'local') {
          const token = await getBearerToken();
          if (token) await apiAdminUpdateMemberStatus(token, m.uid, nextStatus);
        } else {
          await adminUpdateMemberProfile(m.uid, { accountStatus: nextStatus });
        }
        showToast(`${m.fullName} account marked ${nextStatus}.`, 'success');
        await onRefresh();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
      } finally {
        setBusyId(null);
      }
    };

    const handleRoleToggle = async (m: MemberProfile) => {
      if (!user || !isMainAdmin) return;
      const currentRole = roles[m.uid] || 'member';
      const nextRole: UserRoleType = currentRole === 'admin' ? 'member' : 'admin';
      setBusyId(m.uid);
      try {
        await adminSetUserRole(m.uid, m.email, nextRole, user.uid);
        showToast(`Updated ${m.fullName} role to ${nextRole}.`, 'success');
        await onRefresh();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Role update failed.', 'error');
      } finally {
        setBusyId(null);
      }
    };

    return (
      <div className="space-y-4">
        <div className="bg-white border border-[#E2EAE4] rounded-xl p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[#5F7A6A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, Member ID, email, or city..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="pending">Pending Approval</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>

        <div className="bg-white border border-[#E2EAE4] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F4F8F5] border-b border-[#E2EAE4] text-xs font-semibold text-[#3D5748]">
                  <th className="py-3.5 px-4">Member</th>
                  <th className="py-3.5 px-4">Contact & City</th>
                  <th className="py-3.5 px-4">Qualification</th>
                  <th className="py-3.5 px-4">Role</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2EE] text-sm">
                {filtered.map((m) => {
                  const mRole = roles[m.uid] || 'member';
                  return (
                    <tr key={m.uid} className="hover:bg-[#FAFDFB]">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#0B3B24]">{m.fullName}</div>
                        <div className="text-xs font-mono text-[#5F7A6A]">{m.memberId}</div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#4A6355]">
                        <div>{m.email}</div>
                        <div>
                          {m.phone || 'No phone'} · {m.city}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#0B3B24]">
                        {m.currentQualification}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-mono uppercase text-[#3D5748]">
                        {mRole}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusLabel status={m.accountStatus.toUpperCase()} />
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-2">
                        {m.accountStatus !== 'active' && (
                          <button
                            type="button"
                            disabled={busyId === m.uid}
                            onClick={() => handleStatusChange(m, 'active')}
                            className="px-2.5 py-1 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-md"
                          >
                            Approve
                          </button>
                        )}
                        {m.accountStatus === 'active' && (
                          <button
                            type="button"
                            disabled={busyId === m.uid}
                            onClick={() => handleStatusChange(m, 'suspended')}
                            className="px-2.5 py-1 text-xs font-medium text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEF2F2] rounded-md"
                          >
                            Suspend
                          </button>
                        )}
                        {isMainAdmin && authSource === 'firebase' && (
                          <button
                            type="button"
                            disabled={busyId === m.uid}
                            onClick={() => handleRoleToggle(m)}
                            className="px-2.5 py-1 text-xs font-medium text-[#0B3B24] border border-[#D4E0D8] hover:border-[#0B3B24] rounded-md"
                          >
                            {mRole === 'admin' ? 'Set Member' : 'Make Admin'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-[#4A6355]">
                      No members match your filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // MODULE 3: EVENT MANAGEMENT
  // =========================================================================
  if (section === 'events') {
    const handleCreateEvent = async (e: React.FormEvent) => {
      e.preventDefault();
      const actorUid = user?.uid || profile?.uid;
      if (!actorUid) return;
      setBusyId('create');
      try {
        const categories = [
          {
            name: catName1.trim() || 'General Pass',
            description: 'Standard member seating and conference access.',
            price: Number(catPrice1),
            capacity: Number(catCap1),
          },
        ];
        if (catName2.trim() && Number(catCap2) > 0) {
          categories.push({
            name: catName2.trim(),
            description: 'Priority leadership seating and recognition perks.',
            price: Number(catPrice2),
            capacity: Number(catCap2),
          });
        }
        if (authSource === 'local') {
          const token = await getBearerToken();
          if (token) {
            await apiAdminCreateEvent(token, {
              title: evTitle.trim(),
              titleBn: evTitleBn.trim() || evTitle.trim(),
              description: evDesc.trim(),
              descriptionBn: evDesc.trim(),
              venue: evVenue.trim(),
              city: evCity.trim(),
              eventDate: evDate,
              eventTime: evTime.trim(),
              bookingDeadline: evDeadline,
              imageUrl: evImage,
              isPublished: evPublished,
              categories,
            });
          }
        } else {
          await adminCreateEvent(
            {
              title: evTitle.trim(),
              titleBn: evTitleBn.trim() || evTitle.trim(),
              description: evDesc.trim(),
              descriptionBn: evDesc.trim(),
              venue: evVenue.trim(),
              city: evCity.trim(),
              eventDate: evDate,
              eventTime: evTime.trim(),
              bookingDeadline: evDeadline,
              imageUrl: evImage,
              basePrice: Number(catPrice1),
              totalSeats: categories.reduce((s, c) => s + c.capacity, 0),
              isPublished: evPublished,
              isDemo: false,
              createdBy: actorUid,
            },
            categories,
          );
        }
        showToast('Event created successfully!', 'success');
        setShowCreateEvent(false);
        setEvTitle('');
        setEvTitleBn('');
        setEvDesc('');
        setEvVenue('');
        await onRefresh();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed creating event.', 'error');
      } finally {
        setBusyId(null);
      }
    };

    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div className="text-xs text-[#4A6355]">
            Total Events: <strong className="font-mono text-[#0B3B24]">{events.length}</strong>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateEvent(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg"
          >
            <Plus className="w-4 h-4" />
            <span>Create Event</span>
          </button>
        </div>

        <div className="bg-white border border-[#E2EAE4] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F4F8F5] border-b border-[#E2EAE4] text-xs font-semibold text-[#3D5748]">
                  <th className="py-3.5 px-4">Event Name & Venue</th>
                  <th className="py-3.5 px-4">City / Date</th>
                  <th className="py-3.5 px-4 text-right">Base Price</th>
                  <th className="py-3.5 px-4 text-right">Seats Booked</th>
                  <th className="py-3.5 px-4">Visibility</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2EE] text-sm">
                {events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-[#FAFDFB]">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-[#0B3B24]">
                        {ev.title}
                        {ev.isDemo && (
                          <span className="ml-2 text-[11px] font-normal text-[#B45309]">· Demo</span>
                        )}
                      </div>
                      <div className="text-xs text-[#4A6355]">{ev.venue}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono text-[#3D5748] whitespace-nowrap">
                      <div>{ev.city}</div>
                      <div>{ev.eventDate}</div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold">
                      ₹{ev.basePrice}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs">
                      {ev.bookedSeats} / {ev.totalSeats}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusLabel
                        status={ev.isPublished ? 'Published' : 'Unpublished'}
                        tone={ev.isPublished ? 'green' : 'slate'}
                      />
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={async () => {
                          if (authSource === 'local') {
                            const token = await getBearerToken();
                            if (token) await apiAdminToggleEventPublish(token, ev.id, !ev.isPublished);
                          } else {
                            await adminToggleEventPublish(ev.id, !ev.isPublished);
                          }
                          showToast(ev.isPublished ? 'Event unpublished.' : 'Event published!', 'info');
                          await onRefresh();
                        }}
                        className="px-2.5 py-1 text-xs font-semibold text-[#0B3B24] border border-[#D4E0D8] hover:border-[#0B3B24] rounded-md"
                      >
                        {ev.isPublished ? 'Unpublish' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (authSource === 'local') {
                            const token = await getBearerToken();
                            if (token) await apiAdminDeleteEvent(token, ev.id);
                          } else {
                            await adminDeleteEvent(ev.id);
                          }
                          showToast('Event deleted.', 'info');
                          await onRefresh();
                        }}
                        className="p-1.5 text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md align-middle"
                        title="Delete event"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
                {events.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-[#4A6355]">
                      No live events yet. Create one or click "Load Demo Data" in Overview.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Create Event Modal */}
        {showCreateEvent && (
          <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 overflow-y-auto">
            <form
              onSubmit={handleCreateEvent}
              className="bg-white border border-[#DCE6DF] rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[#E2EAE4]">
                <h3 className="text-base font-bold text-[#0B3B24]">Create New Member Event</h3>
                <button type="button" onClick={() => setShowCreateEvent(false)}>
                  <X className="w-5 h-5 text-[#4A6355]" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                    Event Name (English) *
                  </label>
                  <input
                    type="text"
                    required
                    value={evTitle}
                    onChange={(e) => setEvTitle(e.target.value)}
                    placeholder="Regional Wellness Leadership Meet"
                    className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                    Event Name (Bengali / Optional)
                  </label>
                  <input
                    type="text"
                    value={evTitleBn}
                    onChange={(e) => setEvTitleBn(e.target.value)}
                    placeholder="আঞ্চলিক নেতৃত্ব সম্মেলন"
                    className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#2E4839] mb-1">Venue *</label>
                  <input
                    type="text"
                    required
                    value={evVenue}
                    onChange={(e) => setEvVenue(e.target.value)}
                    placeholder="Science City Auditorium"
                    className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#2E4839] mb-1">City *</label>
                  <input
                    type="text"
                    required
                    value={evCity}
                    onChange={(e) => setEvCity(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                    Event Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={evDate}
                    onChange={(e) => setEvDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                    Booking Deadline *
                  </label>
                  <input
                    type="date"
                    required
                    value={evDeadline}
                    onChange={(e) => setEvDeadline(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                    Event Schedule / Time *
                  </label>
                  <input
                    type="text"
                    required
                    value={evTime}
                    onChange={(e) => setEvTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                    Event Banner Image
                  </label>
                  <select
                    value={evImage}
                    onChange={(e) => setEvImage(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg bg-white"
                  >
                    <option value={ASSETS.eventKolkata}>Auditorium Convention Hall</option>
                    <option value={ASSETS.eventRetreat}>Botanical Seminar Pavilion</option>
                    <option value={ASSETS.eventGala}>Recognition Gala Ballroom</option>
                    <option value={ASSETS.heroSummit}>Modern Leadership Summit Center</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={evDesc}
                  onChange={(e) => setEvDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg"
                />
              </div>

              <div className="pt-3 border-t border-[#E2EAE4] space-y-3">
                <div className="text-xs font-bold text-[#0B3B24]">Ticket Categories & Seats</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={catName1}
                    onChange={(e) => setCatName1(e.target.value)}
                    placeholder="Category 1 Name"
                    className="px-3 py-2 text-xs border border-[#D4E0D8] rounded-lg"
                  />
                  <input
                    type="number"
                    required
                    min={0}
                    value={catPrice1}
                    onChange={(e) => setCatPrice1(Number(e.target.value))}
                    placeholder="Price (₹)"
                    className="px-3 py-2 text-xs font-mono border border-[#D4E0D8] rounded-lg"
                  />
                  <input
                    type="number"
                    required
                    min={1}
                    value={catCap1}
                    onChange={(e) => setCatCap1(Number(e.target.value))}
                    placeholder="Seat Capacity"
                    className="px-3 py-2 text-xs font-mono border border-[#D4E0D8] rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    value={catName2}
                    onChange={(e) => setCatName2(e.target.value)}
                    placeholder="Category 2 (Optional)"
                    className="px-3 py-2 text-xs border border-[#D4E0D8] rounded-lg"
                  />
                  <input
                    type="number"
                    min={0}
                    value={catPrice2}
                    onChange={(e) => setCatPrice2(Number(e.target.value))}
                    placeholder="Price (₹)"
                    className="px-3 py-2 text-xs font-mono border border-[#D4E0D8] rounded-lg"
                  />
                  <input
                    type="number"
                    min={0}
                    value={catCap2}
                    onChange={(e) => setCatCap2(Number(e.target.value))}
                    placeholder="Seat Capacity"
                    className="px-3 py-2 text-xs font-mono border border-[#D4E0D8] rounded-lg"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#2E4839]">
                <input
                  type="checkbox"
                  checked={evPublished}
                  onChange={(e) => setEvPublished(e.target.checked)}
                />
                <span>Publish immediately to Member Portal & Landing Page</span>
              </label>

              <div className="flex justify-end gap-3 pt-3 border-t border-[#E2EAE4]">
                <button
                  type="button"
                  onClick={() => setShowCreateEvent(false)}
                  className="px-4 py-2 text-xs font-medium text-[#4A6355]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'create'}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg"
                >
                  {busyId === 'create' ? 'Saving...' : 'Create Event'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // MODULE 4: TICKET BOOKING MANAGEMENT
  // =========================================================================
  if (section === 'bookings') {
    const filtered = bookings.filter((b) =>
      statusFilter === 'all' ? true : b.bookingStatus === statusFilter,
    );
    return (
      <div className="space-y-4">
        <div className="bg-white border border-[#E2EAE4] rounded-xl p-4 flex items-center justify-between gap-4">
          <span className="text-xs text-[#4A6355]">
            Total Bookings: <strong className="font-mono text-[#0B3B24]">{bookings.length}</strong>
          </span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-[#D4E0D8] rounded-lg bg-white"
          >
            <option value="all">All Booking Statuses</option>
            <option value="pending_payment">Pending Payment</option>
            <option value="confirmed">Confirmed</option>
            <option value="cancellation_requested">Cancellation Requested</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        <div className="bg-white border border-[#E2EAE4] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F4F8F5] border-b border-[#E2EAE4] text-xs font-semibold text-[#3D5748]">
                  <th className="py-3.5 px-4">Booking Code</th>
                  <th className="py-3.5 px-4">Member</th>
                  <th className="py-3.5 px-4">Event & Category</th>
                  <th className="py-3.5 px-4 text-right">Amount</th>
                  <th className="py-3.5 px-4">Booking / Payment</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2EE] text-sm">
                {filtered.map((b) => (
                  <tr key={b.id} className="hover:bg-[#FAFDFB]">
                    <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#0B3B24]">
                      {b.bookingCode}
                      <div className="text-[11px] font-normal text-[#6B8274]">
                        {formatFirestoreDate(b.createdAt)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <div className="font-semibold text-[#0B3B24]">{b.memberName}</div>
                      <div className="font-mono text-[#5F7A6A]">{b.memberIdCode}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <div className="font-semibold text-[#0B3B24]">{b.eventTitle}</div>
                      <div className="text-[#4A6355]">
                        {b.categoryName} · {b.quantity} seat(s)
                      </div>
                      {b.cancellationReason && (
                        <div className="text-[#B91C1C] mt-0.5">
                          Cancel note: {b.cancellationReason}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold">
                      ₹{b.totalAmount.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3.5 px-4 text-xs space-y-0.5">
                      <div>
                        <StatusLabel status={b.bookingStatus.replace('_', ' ')} />
                      </div>
                      <div className="text-[11px] text-[#5F7A6A]">Pay: {b.paymentStatus}</div>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {b.bookingStatus !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (authSource === 'local') {
                              const token = await getBearerToken();
                              if (token) await apiAdminCancelBooking(token, b.id);
                            } else {
                              await adminCancelBooking(b);
                            }
                            showToast(`Booking ${b.bookingCode} cancelled and seats restored.`, 'info');
                            await onRefresh();
                          }}
                          className="px-2.5 py-1 text-xs font-semibold text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEF2F2] rounded-md whitespace-nowrap"
                        >
                          Cancel & Release Seats
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-[#4A6355]">
                      No bookings found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // MODULE 5: PAYMENT MANAGEMENT
  // =========================================================================
  const filteredPayments = payments.filter((p) =>
    statusFilter === 'all' ? true : p.status === statusFilter,
  );

  const handlePaymentDecision = async (decision: 'approved' | 'rejected') => {
    const actorUid = user?.uid || profile?.uid;
    if (!verifyTarget || !actorUid) return;
    setBusyId(verifyTarget.id);
    try {
      if (authSource === 'local') {
        const token = await getBearerToken();
        if (token) {
          await apiAdminVerifyPayment(token, verifyTarget.id, decision, verifyNote.trim());
        }
      } else {
        await adminVerifyPayment({
          payment: verifyTarget,
          decision,
          adminUid: actorUid,
          adminNote: verifyNote.trim(),
        });
      }
      showToast(
        decision === 'approved'
          ? `Payment ${verifyTarget.bookingCode} verified and QR ticket activated!`
          : `Payment ${verifyTarget.bookingCode} marked rejected.`,
        decision === 'approved' ? 'success' : 'info',
      );
      setVerifyTarget(null);
      setVerifyNote('');
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Payment update failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E2EAE4] rounded-xl p-4 flex items-center justify-between gap-4">
        <span className="text-xs text-[#4A6355]">
          Verify UTR / Cash receipts before marking any payment Approved.
        </span>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 text-xs border border-[#D4E0D8] rounded-lg bg-white"
        >
          <option value="all">All Payments</option>
          <option value="pending">Pending Verification</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      <div className="bg-white border border-[#E2EAE4] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F4F8F5] border-b border-[#E2EAE4] text-xs font-semibold text-[#3D5748]">
                <th className="py-3.5 px-4">Booking Ref</th>
                <th className="py-3.5 px-4">Member & Event</th>
                <th className="py-3.5 px-4">Method & UTR</th>
                <th className="py-3.5 px-4 text-right">Amount</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Verify</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2EE] text-sm">
              {filteredPayments.map((p) => (
                <tr key={p.id} className="hover:bg-[#FAFDFB]">
                  <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#0B3B24]">
                    {p.bookingCode}
                    <div className="text-[11px] font-normal text-[#6B8274]">
                      {formatFirestoreDate(p.createdAt)}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs">
                    <div className="font-semibold text-[#0B3B24]">{p.memberName}</div>
                    <div className="text-[#4A6355]">{p.eventTitle}</div>
                  </td>
                  <td className="py-3.5 px-4 text-xs">
                    <div className="uppercase font-semibold text-[#0B3B24]">{p.method}</div>
                    <div className="font-mono text-[#3D5748]">
                      {p.upiTransactionId || 'Cash / Awaiting UTR'}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold">
                    ₹{p.amount.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusLabel status={p.status.toUpperCase()} />
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setVerifyTarget(p);
                        setVerifyNote(p.adminNote || '');
                      }}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg whitespace-nowrap"
                    >
                      Review
                    </button>
                  </td>
                </tr>
              ))}
              {filteredPayments.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-[#4A6355]">
                    No payment submissions yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {verifyTarget && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white border border-[#DCE6DF] rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-[#0B3B24]">
              Verify Payment ({verifyTarget.bookingCode})
            </h3>
            <div className="bg-[#F4F8F5] border border-[#E2EAE4] rounded-xl p-4 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#4A6355]">Member</span>
                <span className="font-semibold text-[#0B3B24]">{verifyTarget.memberName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#4A6355]">Amount</span>
                <span className="font-mono font-bold text-[#0B3B24]">
                  ₹{verifyTarget.amount.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#4A6355]">Method</span>
                <span className="uppercase font-semibold">{verifyTarget.method}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#4A6355]">UTR / Ref</span>
                <span className="font-mono font-bold text-[#15803D]">
                  {verifyTarget.upiTransactionId || 'N/A (Cash)'}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                Verification Note (Visible to member)
              </label>
              <input
                type="text"
                value={verifyNote}
                onChange={(e) => setVerifyNote(e.target.value)}
                placeholder="e.g. UTR matched in bank statement / Cash receipt #44"
                className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => setVerifyTarget(null)}
                className="px-3 py-2 text-xs text-[#4A6355]"
              >
                Cancel
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyId === verifyTarget.id}
                  onClick={() => handlePaymentDecision('rejected')}
                  className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEF2F2] rounded-lg"
                >
                  <X className="w-3.5 h-3.5" /> Reject
                </button>
                <button
                  type="button"
                  disabled={busyId === verifyTarget.id}
                  onClick={() => handlePaymentDecision('approved')}
                  className="inline-flex items-center gap-1 px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg"
                >
                  <Check className="w-3.5 h-3.5" /> Approve & Activate Ticket
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
