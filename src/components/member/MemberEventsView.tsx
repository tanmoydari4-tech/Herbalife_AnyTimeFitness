import React, { useState, useMemo } from 'react';
import {
  EventItem,
  TicketCategoryItem,
  BookingItem,
  BookingTicketItem,
  PaymentItem,
  PaymentMethod,
} from '../../types';
import { useApp } from '../../context/AppContext';
import { getT } from '../../i18n/translations';
import {
  createEventBooking,
  requestBookingCancellation,
  submitPaymentTransactionRef,
  formatFirestoreDate,
} from '../../services/firestoreService';
import {
  apiCreateBooking,
  apiRequestBookingCancel,
  apiUpdatePaymentUtr,
} from '../../services/portalApi';
import { downloadTicketPdf } from '../../utils/exportUtils';
import { QrCodeDisplay, ResilientImage, StatusLabel } from '../CommonUI';
import {
  Calendar,
  MapPin,
  Search,
  Download,
  QrCode,
  X,
  AlertCircle,
  CheckCircle2,
  CreditCard,
} from 'lucide-react';

interface MemberEventsViewProps {
  section: 'events' | 'bookings' | 'payments';
  events: EventItem[];
  usingDemoEvents: boolean;
  bookings: BookingItem[];
  tickets: BookingTicketItem[];
  payments: PaymentItem[];
  preselectEventId?: string;
  onRefresh: () => Promise<void>;
  onSeedDemo?: () => Promise<void>;
}

export const MemberEventsView: React.FC<MemberEventsViewProps> = ({
  section,
  events,
  usingDemoEvents,
  bookings,
  tickets,
  payments,
  preselectEventId,
  onRefresh,
  onSeedDemo,
}) => {
  const { profile, authSource, getBearerToken, isAdmin, language, settings, showToast } = useApp();
  const t = getT(language);

  const [cityFilter, setCityFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(() => {
    if (preselectEventId) {
      return events.find((e) => e.id === preselectEventId) || null;
    }
    return null;
  });
  const [selectedCatId, setSelectedCatId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [upiRef, setUpiRef] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState('');

  // Ticket QR modal
  const [activeTicket, setActiveTicket] = useState<BookingTicketItem | null>(null);
  // Cancellation modal
  const [cancelTarget, setCancelTarget] = useState<BookingItem | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  // Payment ref update modal
  const [payUpdateTarget, setPayUpdateTarget] = useState<PaymentItem | null>(null);
  const [payUpdateUpi, setPayUpdateUpi] = useState('');

  const cities = useMemo(
    () => Array.from(new Set(events.map((e) => e.city))).sort(),
    [events],
  );

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (cityFilter !== 'all' && ev.city !== cityFilter) return false;
      if (dateFilter && ev.eventDate < dateFilter) return false;
      const q = searchQuery.trim().toLowerCase();
      if (
        q &&
        !ev.title.toLowerCase().includes(q) &&
        !(ev.titleBn || '').toLowerCase().includes(q) &&
        !ev.city.toLowerCase().includes(q) &&
        !ev.venue.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [events, cityFilter, dateFilter, searchQuery]);

  const openBookingModal = (ev: EventItem) => {
    setSelectedEvent(ev);
    setSelectedCatId(ev.categories?.[0]?.id || '');
    setQuantity(1);
    setPaymentMethod('upi');
    setUpiRef('');
    setBookingError('');
  };

  const selectedCategory: TicketCategoryItem | undefined = useMemo(() => {
    if (!selectedEvent?.categories) return undefined;
    return (
      selectedEvent.categories.find((c) => c.id === selectedCatId) ||
      selectedEvent.categories[0]
    );
  }, [selectedEvent, selectedCatId]);

  const computedTotal = (selectedCategory?.price || selectedEvent?.basePrice || 0) * quantity;

  const upiUri = useMemo(() => {
    if (!selectedEvent) return '';
    return `upi://pay?pa=${encodeURIComponent(settings.upiId)}&pn=${encodeURIComponent(
      settings.upiPayeeName,
    )}&am=${computedTotal}&cu=INR&tn=${encodeURIComponent(`Event: ${selectedEvent.title.slice(0, 30)}`)}`;
  }, [settings.upiId, settings.upiPayeeName, computedTotal, selectedEvent]);

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEvent || !selectedCategory || !profile) return;
    setBookingError('');

    if (paymentMethod === 'upi' && upiRef.trim().length < 6) {
      setBookingError(
        language === 'bn'
          ? 'অনুগ্রহ করে সঠিক ইউপিআই ট্রানজেকশন আইডি (কমপক্ষে ৬ অক্ষর) লিখুন।'
          : 'Please enter a valid UPI Transaction ID / UTR (at least 6 characters).',
      );
      return;
    }

    setSubmitting(true);
    try {
      let bookingCode = '';
      if (authSource === 'local') {
        const token = await getBearerToken();
        if (!token) throw new Error('Session expired. Please sign in again.');
        const res = await apiCreateBooking(token, {
          eventId: selectedEvent.id,
          categoryId: selectedCategory.id,
          quantity,
          method: paymentMethod,
          upiTransactionId: paymentMethod === 'upi' ? upiRef.trim() : '',
        });
        bookingCode = res.bookingCode;
      } else {
        const res = await createEventBooking({
          event: selectedEvent,
          category: selectedCategory,
          profile,
          quantity,
          method: paymentMethod,
          upiTransactionId: paymentMethod === 'upi' ? upiRef.trim() : '',
        });
        bookingCode = res.bookingCode;
      }
      showToast(
        `Booking ${bookingCode} submitted! Status: Pending Payment Verification.`,
        'success',
      );
      setSelectedEvent(null);
      await onRefresh();
    } catch (err) {
      setBookingError(err instanceof Error ? err.message : 'Booking could not be completed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancellationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget || !cancelReason.trim()) return;
    setSubmitting(true);
    try {
      if (authSource === 'local') {
        const token = await getBearerToken();
        if (token) await apiRequestBookingCancel(token, cancelTarget.id, cancelReason.trim());
      } else {
        await requestBookingCancellation(cancelTarget.id, cancelReason.trim());
      }
      showToast('Cancellation request submitted for admin review.', 'info');
      setCancelTarget(null);
      setCancelReason('');
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to request cancellation.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePaymentRefUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payUpdateTarget || payUpdateUpi.trim().length < 6) return;
    setSubmitting(true);
    try {
      if (authSource === 'local') {
        const token = await getBearerToken();
        if (token) await apiUpdatePaymentUtr(token, payUpdateTarget.id, payUpdateUpi.trim());
      } else {
        await submitPaymentTransactionRef(payUpdateTarget.id, payUpdateUpi.trim(), 'upi');
      }
      showToast('UPI Transaction ID updated and queued for admin verification.', 'success');
      setPayUpdateTarget(null);
      setPayUpdateUpi('');
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed updating payment reference.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // =========================================================================
  // VIEW 1: EVENTS & BOOKING DIRECTORY
  // =========================================================================
  if (section === 'events') {
    return (
      <div className="space-y-6">
        {usingDemoEvents && (
          <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-[#92400E] leading-relaxed">
              <strong className="font-semibold">Demo Preview Mode:</strong> No live events are
              published in Firestore yet.{' '}
              {isAdmin
                ? 'Click "Load Demo Data" to publish these sample events to Firestore for live booking.'
                : 'An administrator can publish live events or seed demo events from the Admin Panel.'}
            </div>
            {isAdmin && onSeedDemo && (
              <button
                type="button"
                onClick={onSeedDemo}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg transition-colors whitespace-nowrap"
              >
                {t.common.seedDemo}
              </button>
            )}
          </div>
        )}

        {/* Filter Bar */}
        <div className="bg-white border border-[#E2EAE4] rounded-xl p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[#5F7A6A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                language === 'bn' ? 'ইভেন্ট বা ভেন্যু খুঁজুন...' : 'Search events, venues, cities...'
              }
              className="w-full pl-9 pr-3 py-2 text-sm border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
            />
          </div>
          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            aria-label="Filter city"
            className="px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg bg-white focus:outline-none focus:border-[#15803D]"
          >
            <option value="all">{t.common.allCities}</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter from date"
            className="px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg bg-white focus:outline-none focus:border-[#15803D]"
          />
          {(cityFilter !== 'all' || dateFilter || searchQuery) && (
            <button
              type="button"
              onClick={() => {
                setCityFilter('all');
                setDateFilter('');
                setSearchQuery('');
              }}
              className="text-xs font-semibold text-[#15803D] hover:underline px-2"
            >
              Reset
            </button>
          )}
        </div>

        {/* Event Cards */}
        {filteredEvents.length === 0 ? (
          <div className="bg-white border border-[#E2EAE4] rounded-xl p-12 text-center text-sm text-[#4A6355]">
            {t.common.empty}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {filteredEvents.map((ev) => {
              const seatsLeft = Math.max(0, ev.totalSeats - ev.bookedSeats);
              const alreadyBooked = bookings.some(
                (b) => b.eventId === ev.id && b.bookingStatus !== 'cancelled',
              );
              const title = language === 'bn' && ev.titleBn ? ev.titleBn : ev.title;
              const desc = language === 'bn' && ev.descriptionBn ? ev.descriptionBn : ev.description;

              return (
                <article
                  key={ev.id}
                  className="bg-white border border-[#E2EAE4] rounded-xl overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="aspect-[4/3] bg-[#EAF3EC] overflow-hidden">
                      <ResilientImage
                        src={ev.imageUrl}
                        alt={title}
                        className="w-full h-full object-cover"
                        fallbackTitle={ev.city}
                      />
                    </div>
                    <div className="p-5">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#4A6355] mb-1.5">
                        <span className="font-semibold text-[#15803D]">{ev.city}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{ev.eventDate}</span>
                        {ev.isDemo && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#B45309] font-medium">
                              {t.landing.demoLabel}
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-[#0B3B24] mb-1.5">{title}</h3>
                      <p className="text-xs text-[#4A6355] line-clamp-2 mb-4 leading-relaxed">
                        {desc}
                      </p>
                      <div className="space-y-1 text-xs text-[#3D5748] pt-3 border-t border-[#EDF2EE]">
                        <div className="flex items-center gap-2">
                          <MapPin className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                          <span className="truncate">{ev.venue}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Calendar className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                          <span className="font-mono tabular-nums">
                            {ev.eventTime} · Deadline {ev.bookingDeadline}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="px-5 py-4 bg-[#FAFDFB] border-t border-[#E2EAE4] flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold font-mono tabular-nums text-[#0B3B24]">
                        From ₹{ev.basePrice.toLocaleString('en-IN')}
                      </div>
                      <div className="text-xs text-[#4A6355] tabular-nums">
                        {seatsLeft} / {ev.totalSeats} {t.landing.seatsLeft}
                      </div>
                    </div>
                    {alreadyBooked ? (
                      <span className="text-xs font-semibold text-[#15803D]">Already Booked</span>
                    ) : (
                      <button
                        type="button"
                        disabled={seatsLeft === 0 || profile?.accountStatus !== 'active'}
                        onClick={() => openBookingModal(ev)}
                        className="px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116630] disabled:bg-[#9FB5A7] rounded-lg transition-colors whitespace-nowrap"
                      >
                        {seatsLeft === 0 ? t.landing.soldOut : t.landing.bookNow}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Booking + Payment Modal */}
        {selectedEvent && (
          <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white border border-[#DCE6DF] rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto">
              <div className="px-6 py-4 border-b border-[#E2EAE4] flex items-center justify-between sticky top-0 bg-white z-10">
                <div>
                  <h3 className="text-base font-bold text-[#0B3B24]">
                    {language === 'bn' && selectedEvent.titleBn
                      ? selectedEvent.titleBn
                      : selectedEvent.title}
                  </h3>
                  <p className="text-xs text-[#4A6355] font-mono">
                    {selectedEvent.city} · {selectedEvent.eventDate} · {selectedEvent.eventTime}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedEvent(null)}
                  className="p-1.5 text-[#4A6355] hover:text-[#0B3B24] rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleConfirmBooking} className="p-6 space-y-6">
                {bookingError && (
                  <div className="p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] flex items-start gap-2 text-xs text-[#991B1B]">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{bookingError}</span>
                  </div>
                )}

                {/* Ticket Category Selection */}
                <div>
                  <label className="block text-xs font-semibold text-[#0B3B24] mb-2">
                    1. Select Ticket Category
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(selectedEvent.categories || []).map((cat) => {
                      const remaining = Math.max(0, cat.capacity - cat.bookedCount);
                      const isSelected = selectedCategory?.id === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          disabled={remaining === 0}
                          onClick={() => setSelectedCatId(cat.id)}
                          className={`text-left p-4 rounded-xl border transition-colors ${
                            isSelected
                              ? 'border-[#15803D] bg-[#F2F9F4]'
                              : 'border-[#DCE6DF] bg-white hover:border-[#9CC2A9]'
                          } disabled:opacity-50`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-sm font-bold text-[#0B3B24]">{cat.name}</span>
                            <span className="text-sm font-bold font-mono tabular-nums text-[#15803D]">
                              ₹{cat.price}
                            </span>
                          </div>
                          <p className="text-xs text-[#4A6355] mb-2">{cat.description}</p>
                          <div className="text-[11px] font-mono text-[#5F7A6A] tabular-nums">
                            {remaining} of {cat.capacity} seats available
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quantity & Summary */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                  <div>
                    <label className="block text-xs font-semibold text-[#0B3B24] mb-1.5">
                      2. Number of Seats (Max 5)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={quantity}
                      onChange={(e) =>
                        setQuantity(Math.min(5, Math.max(1, Number(e.target.value) || 1)))
                      }
                      className="w-full px-3.5 py-2 text-sm font-mono border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
                    />
                  </div>
                  <div className="p-3 rounded-lg bg-[#F4F8F5] border border-[#DCE6DF] flex items-center justify-between">
                    <span className="text-xs font-medium text-[#4A6355]">Total Payable</span>
                    <span className="text-lg font-bold font-mono tabular-nums text-[#0B3B24]">
                      ₹{computedTotal.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                {/* Payment Method */}
                <div className="pt-4 border-t border-[#E2EAE4]">
                  <label className="block text-xs font-semibold text-[#0B3B24] mb-2">
                    3. Payment Method (Requires Admin Verification)
                  </label>
                  <div className="flex flex-wrap gap-2 mb-4">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('upi')}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                        paymentMethod === 'upi'
                          ? 'bg-[#0B3B24] text-white border-[#0B3B24]'
                          : 'bg-white text-[#3D5748] border-[#D4E0D8]'
                      }`}
                    >
                      UPI QR & Transaction ID
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('cash')}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                        paymentMethod === 'cash'
                          ? 'bg-[#0B3B24] text-white border-[#0B3B24]'
                          : 'bg-white text-[#3D5748] border-[#D4E0D8]'
                      }`}
                    >
                      Cash (Admin Managed)
                    </button>
                    {settings.enableOnlineGateway && (
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('online_gateway')}
                        className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                          paymentMethod === 'online_gateway'
                            ? 'bg-[#0B3B24] text-white border-[#0B3B24]'
                            : 'bg-white text-[#3D5748] border-[#D4E0D8]'
                        }`}
                      >
                        Online Gateway
                      </button>
                    )}
                  </div>

                  {paymentMethod === 'upi' && (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 p-4 rounded-xl bg-[#FAFDFB] border border-[#DCE6DF] items-center">
                      <div className="sm:col-span-5 flex flex-col items-center">
                        <QrCodeDisplay value={upiUri} size={150} label={settings.upiId} />
                      </div>
                      <div className="sm:col-span-7 space-y-3">
                        <div className="text-xs text-[#3D5748] leading-relaxed">
                          Scan this UPI QR code with any UPI app to pay{' '}
                          <strong className="font-mono text-[#0B3B24]">
                            ₹{computedTotal.toLocaleString('en-IN')}
                          </strong>{' '}
                          to <strong>{settings.upiPayeeName}</strong>, then enter your 12-digit UTR
                          / UPI Transaction ID below.
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#0B3B24] mb-1">
                            UPI Transaction ID / UTR *
                          </label>
                          <input
                            type="text"
                            required
                            value={upiRef}
                            onChange={(e) => setUpiRef(e.target.value)}
                            placeholder="e.g. 612489302145"
                            className="w-full px-3 py-2 text-sm font-mono border border-[#D4E0D8] rounded-lg bg-white focus:outline-none focus:border-[#15803D]"
                          />
                        </div>
                        <p className="text-[11px] text-[#5F7A6A]">
                          Your booking will be marked Pending until an administrator verifies your
                          UPI reference.
                        </p>
                      </div>
                    </div>
                  )}

                  {paymentMethod === 'cash' && (
                    <div className="p-4 rounded-xl bg-[#FAFDFB] border border-[#DCE6DF] text-xs text-[#3D5748] leading-relaxed">
                      Cash payments are collected by authorized event coordinators. Your seat will
                      be reserved as <strong>Pending Payment</strong> until an administrator records
                      and approves your cash receipt.
                    </div>
                  )}

                  {paymentMethod === 'online_gateway' && (
                    <div className="p-4 rounded-xl bg-[#FAFDFB] border border-[#DCE6DF] text-xs text-[#3D5748] leading-relaxed">
                      Gateway reference submission is recorded as Pending until verified settlement
                      confirmation is received.
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#E2EAE4]">
                  <button
                    type="button"
                    onClick={() => setSelectedEvent(null)}
                    className="px-4 py-2 text-sm font-medium text-[#4A6355] hover:text-[#0B3B24]"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-6 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg transition-colors disabled:opacity-60"
                  >
                    {submitting ? 'Reserving...' : 'Submit Booking & Payment Reference'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: MY BOOKINGS & QR TICKETS
  // =========================================================================
  if (section === 'bookings') {
    return (
      <div className="space-y-6">
        {bookings.length === 0 ? (
          <div className="bg-white border border-[#E2EAE4] rounded-xl p-12 text-center">
            <p className="text-sm text-[#4A6355] mb-2">
              You have not booked any event tickets yet.
            </p>
            <p className="text-xs text-[#6B8274]">
              Visit Events & Booking to reserve seats for upcoming summits and workshops.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-[#E2EAE4] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F4F8F5] border-b border-[#E2EAE4] text-xs font-semibold text-[#3D5748]">
                    <th className="py-3.5 px-4">Booking ID</th>
                    <th className="py-3.5 px-4">Event & Category</th>
                    <th className="py-3.5 px-4 text-right">Seats / Amount</th>
                    <th className="py-3.5 px-4">Booking Status</th>
                    <th className="py-3.5 px-4">Payment</th>
                    <th className="py-3.5 px-4 text-right">Ticket & Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF2EE] text-sm">
                  {bookings.map((b) => {
                    const ticket = tickets.find((tk) => tk.bookingId === b.id);
                    return (
                      <tr key={b.id} className="hover:bg-[#FAFDFB]">
                        <td className="py-4 px-4 font-mono text-xs font-semibold text-[#0B3B24] whitespace-nowrap">
                          {b.bookingCode}
                          <div className="text-[11px] font-normal text-[#6B8274]">
                            {formatFirestoreDate(b.createdAt)}
                          </div>
                        </td>
                        <td className="py-4 px-4">
                          <div className="font-semibold text-[#0B3B24]">{b.eventTitle}</div>
                          <div className="text-xs text-[#4A6355]">
                            {b.categoryName} · {b.eventCity} ·{' '}
                            <span className="font-mono">{b.eventDate}</span>
                          </div>
                        </td>
                        <td className="py-4 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="font-semibold text-[#0B3B24]">
                            ₹{b.totalAmount.toLocaleString('en-IN')}
                          </div>
                          <div className="text-xs text-[#4A6355]">{b.quantity} seat(s)</div>
                        </td>
                        <td className="py-4 px-4 whitespace-nowrap">
                          <StatusLabel status={b.bookingStatus.replace('_', ' ')} />
                        </td>
                        <td className="py-4 px-4 whitespace-nowrap">
                          <StatusLabel status={b.paymentStatus} />
                        </td>
                        <td className="py-4 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {ticket && b.bookingStatus !== 'cancelled' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setActiveTicket(ticket)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0B3B24] border border-[#D4E0D8] hover:border-[#0B3B24] rounded-lg"
                                >
                                  <QrCode className="w-3.5 h-3.5" />
                                  <span>QR Pass</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => downloadTicketPdf(ticket)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>PDF</span>
                                </button>
                              </>
                            )}
                            {(b.bookingStatus === 'pending_payment' ||
                              b.bookingStatus === 'confirmed') && (
                              <button
                                type="button"
                                onClick={() => setCancelTarget(b)}
                                className="text-xs font-medium text-[#B91C1C] hover:underline ml-1"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* QR Ticket Modal */}
        {activeTicket && (
          <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
            <div className="bg-white border border-[#DCE6DF] rounded-2xl max-w-md w-full overflow-hidden">
              <div className="bg-[#0B3B24] text-white px-6 py-4 flex items-center justify-between">
                <div>
                  <div className="text-xs text-white/75 font-mono">
                    {activeTicket.bookingCode} · {activeTicket.ticketNumber}
                  </div>
                  <h3 className="text-base font-bold">{activeTicket.eventTitle}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTicket(null)}
                  className="text-white/80 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6 text-center space-y-4">
                <QrCodeDisplay value={activeTicket.qrPayload} size={190} />
                <div className="text-left bg-[#F4F8F5] border border-[#E2EAE4] rounded-xl p-4 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#4A6355]">Attendee</span>
                    <span className="font-semibold text-[#0B3B24]">{activeTicket.holderName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#4A6355]">Category</span>
                    <span className="font-semibold text-[#0B3B24]">
                      {activeTicket.categoryName}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#4A6355]">Venue</span>
                    <span className="font-medium text-[#0B3B24] text-right">
                      {activeTicket.eventVenue}, {activeTicket.eventCity}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#4A6355]">Pass Status</span>
                    <StatusLabel status={activeTicket.status.toUpperCase()} />
                  </div>
                </div>
                {activeTicket.status !== 'active' && (
                  <p className="text-xs text-[#B45309]">
                    This pass activates for venue entry once your payment is approved by an admin.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => downloadTicketPdf(activeTicket)}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg"
                >
                  <Download className="w-4 h-4" />
                  <span>{t.common.downloadPdf}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Cancellation Request Modal */}
        {cancelTarget && (
          <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
            <form
              onSubmit={handleCancellationSubmit}
              className="bg-white border border-[#DCE6DF] rounded-2xl max-w-md w-full p-6 space-y-4"
            >
              <h3 className="text-base font-bold text-[#0B3B24]">
                Request Booking Cancellation ({cancelTarget.bookingCode})
              </h3>
              <p className="text-xs text-[#4A6355]">
                Event: <strong>{cancelTarget.eventTitle}</strong>. An administrator will review and
                process seat release / refund coordination.
              </p>
              <div>
                <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                  Reason for Cancellation *
                </label>
                <textarea
                  required
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Briefly explain why you need to cancel..."
                  className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCancelTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-[#4A6355]"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-lg"
                >
                  Submit Request
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW 3: PAYMENT HISTORY & UPI SUBMISSION
  // =========================================================================
  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2EAE4] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <CreditCard className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-[#0B3B24]">
              Official Payment Verification Policy
            </h3>
            <p className="text-xs text-[#4A6355] mt-0.5">
              UPI Payee: <strong className="font-mono">{settings.upiId}</strong> (
              {settings.upiPayeeName}). Payments are never auto-marked successful; an administrator
              verifies every transaction ID before activating your event ticket.
            </p>
          </div>
        </div>
      </div>

      {payments.length === 0 ? (
        <div className="bg-white border border-[#E2EAE4] rounded-xl p-12 text-center text-sm text-[#4A6355]">
          No payment records found.
        </div>
      ) : (
        <div className="bg-white border border-[#E2EAE4] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F4F8F5] border-b border-[#E2EAE4] text-xs font-semibold text-[#3D5748]">
                  <th className="py-3.5 px-4">Booking Ref</th>
                  <th className="py-3.5 px-4">Event</th>
                  <th className="py-3.5 px-4">Method & UTR</th>
                  <th className="py-3.5 px-4 text-right">Amount</th>
                  <th className="py-3.5 px-4">Verification Status</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2EE] text-sm">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-[#FAFDFB]">
                    <td className="py-4 px-4 font-mono text-xs font-semibold text-[#0B3B24]">
                      {p.bookingCode}
                      <div className="text-[11px] font-normal text-[#6B8274]">
                        {formatFirestoreDate(p.createdAt)}
                      </div>
                    </td>
                    <td className="py-4 px-4 text-sm font-medium text-[#0B3B24]">{p.eventTitle}</td>
                    <td className="py-4 px-4 text-xs text-[#4A6355]">
                      <div className="uppercase font-semibold text-[#0B3B24]">{p.method}</div>
                      <div className="font-mono">{p.upiTransactionId || 'Not submitted'}</div>
                      {p.adminNote && (
                        <div className="text-[11px] text-[#B45309] mt-0.5">
                          Admin note: {p.adminNote}
                        </div>
                      )}
                    </td>
                    <td className="py-4 px-4 text-right font-mono tabular-nums font-semibold text-[#0B3B24]">
                      ₹{p.amount.toLocaleString('en-IN')}
                    </td>
                    <td className="py-4 px-4">
                      <StatusLabel status={p.status.toUpperCase()} />
                    </td>
                    <td className="py-4 px-4 text-right">
                      {p.status !== 'approved' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setPayUpdateTarget(p);
                            setPayUpdateUpi(p.upiTransactionId || '');
                          }}
                          className="text-xs font-semibold text-[#15803D] hover:underline"
                        >
                          Update UPI Ref
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-[#15803D]">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {payUpdateTarget && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <form
            onSubmit={handlePaymentRefUpdate}
            className="bg-white border border-[#DCE6DF] rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-[#0B3B24]">
              Submit UPI Transaction ID ({payUpdateTarget.bookingCode})
            </h3>
            <div className="flex justify-center py-2">
              <QrCodeDisplay
                value={`upi://pay?pa=${encodeURIComponent(settings.upiId)}&pn=${encodeURIComponent(
                  settings.upiPayeeName,
                )}&am=${payUpdateTarget.amount}&cu=INR`}
                size={140}
                label={settings.upiId}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#2E4839] mb-1">
                UPI Transaction ID / UTR *
              </label>
              <input
                type="text"
                required
                minLength={6}
                value={payUpdateUpi}
                onChange={(e) => setPayUpdateUpi(e.target.value)}
                placeholder="Enter 12-digit UTR number"
                className="w-full px-3 py-2 text-sm font-mono border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPayUpdateTarget(null)}
                className="px-4 py-2 text-xs font-medium text-[#4A6355]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg"
              >
                Save Transaction ID
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
