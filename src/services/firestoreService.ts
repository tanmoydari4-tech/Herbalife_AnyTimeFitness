import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  runTransaction,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, BOOTSTRAP_ADMIN_EMAIL } from '../firebase';
import {
  MemberProfile,
  EventItem,
  TicketCategoryItem,
  BookingItem,
  BookingTicketItem,
  PaymentItem,
  PaymentMethod,
  QualificationRecord,
  QualificationRule,
  SupportTicketItem,
  SupportMessageItem,
  SupportCategory,
  SupportStatus,
  NotificationItem,
  NotificationType,
  AnnouncementItem,
  AdminSettings,
  DEFAULT_ADMIN_SETTINGS,
  AccountStatus,
  UserRoleType,
} from '../types';
import { DEMO_EVENTS, DEMO_QUALIFICATION_RULES, DEMO_ANNOUNCEMENTS } from '../data/demoData';

function sanitizeStr(val: string | undefined | null, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

export function formatFirestoreDate(val: unknown): string {
  if (!val) return '—';
  if (val instanceof Timestamp) {
    return val.toDate().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    const sec = (val as { seconds: number }).seconds;
    return new Date(sec * 1000).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }
  if (typeof val === 'string') return val;
  return '—';
}

export function generateMemberId(uid: string): string {
  const suffix = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase();
  return `HC-${new Date().getFullYear()}-${suffix || '1001'}`;
}

export function generateBookingCode(): string {
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `BKG-${new Date().getFullYear()}-${rand}`;
}

export function generateTicketNumber(): string {
  const rand = Math.floor(10000 + Math.random() * 90000);
  return `TKT-${new Date().getFullYear()}-${rand}`;
}

export function generateSupportNumber(): string {
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `SUP-${new Date().getFullYear()}-${rand}`;
}

// ============================================================================
// ADMIN SETTINGS
// ============================================================================

export async function getAdminSettings(): Promise<AdminSettings> {
  const path = 'admin_settings/global';
  try {
    const snap = await getDoc(doc(db, 'admin_settings', 'global'));
    if (snap.exists()) {
      return { ...DEFAULT_ADMIN_SETTINGS, ...(snap.data() as Partial<AdminSettings>) };
    }
    return DEFAULT_ADMIN_SETTINGS;
  } catch (error) {
    // Allow graceful fallback for unauthenticated landing reads if doc doesn't exist
    console.warn('Settings fallback:', error);
    return DEFAULT_ADMIN_SETTINGS;
  }
}

export async function saveAdminSettings(settings: AdminSettings, adminUid: string): Promise<void> {
  const path = 'admin_settings/global';
  try {
    await setDoc(doc(db, 'admin_settings', 'global'), {
      platformName: sanitizeStr(settings.platformName, 120) || 'Herbalife Connect',
      whatsappNumber: sanitizeStr(settings.whatsappNumber, 30),
      upiId: sanitizeStr(settings.upiId, 100),
      upiPayeeName: sanitizeStr(settings.upiPayeeName, 120),
      requireMemberApproval: Boolean(settings.requireMemberApproval),
      supportEmail: sanitizeStr(settings.supportEmail, 160),
      supportHours: sanitizeStr(settings.supportHours, 120),
      enableOnlineGateway: Boolean(settings.enableOnlineGateway),
      demoSeeded: Boolean(settings.demoSeeded),
      updatedBy: adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ============================================================================
// PROFILES & ROLES
// ============================================================================

const profileInFlight = new Map<
  string,
  Promise<{ profile: MemberProfile; role: UserRoleType }>
>();

export async function getOrCreateProfile(params: {
  uid: string;
  email: string;
  fullName?: string;
  phone?: string;
  city?: string;
  photoUrl?: string;
  requireApproval: boolean;
}): Promise<{ profile: MemberProfile; role: UserRoleType }> {
  const existingPromise = profileInFlight.get(params.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const run = (async () => {
    const profilePath = `profiles/${params.uid}`;
    try {
      const profileRef = doc(db, 'profiles', params.uid);
      const isBootstrapAdmin =
        params.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

      let role: UserRoleType = isBootstrapAdmin ? 'admin' : 'member';
      try {
        const roleSnap = await getDoc(doc(db, 'user_roles', params.uid));
        if (roleSnap.exists() && roleSnap.data().role === 'admin') {
          role = 'admin';
        }
      } catch {
        // Role doc may not exist yet for new user
      }

      const resolvedProfile = await runTransaction(db, async (tx) => {
        const snap = await tx.get(profileRef);
        if (snap.exists()) {
          return snap.data() as MemberProfile;
        }

        let liveRequireApproval = params.requireApproval;
        try {
          const settingsSnap = await tx.get(doc(db, 'admin_settings', 'global'));
          if (settingsSnap.exists()) {
            liveRequireApproval = Boolean(settingsSnap.data().requireMemberApproval);
          }
        } catch {
          // Use fallback if settings doc does not exist yet
        }

        const initialStatus: AccountStatus =
          isBootstrapAdmin || !liveRequireApproval ? 'active' : 'pending';

        const newProfile: MemberProfile = {
          uid: params.uid,
          memberId: generateMemberId(params.uid),
          fullName: sanitizeStr(params.fullName || params.email.split('@')[0], 120),
          email: sanitizeStr(params.email, 160),
          phone: sanitizeStr(params.phone || '', 30),
          city: sanitizeStr(params.city || 'Kolkata', 80),
          photoUrl: sanitizeStr(params.photoUrl || '', 500),
          accountStatus: initialStatus,
          currentQualification: 'Member',
          nextQualification: 'Senior Consultant',
          isDemo: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        tx.set(profileRef, newProfile);
        return newProfile;
      });

      if (isBootstrapAdmin) {
        try {
          const roleRef = doc(db, 'user_roles', params.uid);
          const roleSnap = await getDoc(roleRef);
          if (!roleSnap.exists() || roleSnap.data().role !== 'admin') {
            await setDoc(roleRef, {
              uid: params.uid,
              role: 'admin',
              email: sanitizeStr(params.email, 160),
              assignedBy: 'system-bootstrap',
              updatedAt: serverTimestamp(),
            });
          }
        } catch (roleErr) {
          console.warn('Bootstrap admin role sync skipped:', roleErr);
        }
      }

      return { profile: resolvedProfile, role };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, profilePath);
    } finally {
      profileInFlight.delete(params.uid);
    }
  })();

  profileInFlight.set(params.uid, run);
  return run;
}

export async function updateOwnProfile(
  uid: string,
  updates: { fullName: string; phone: string; city: string; photoUrl?: string },
): Promise<void> {
  const path = `profiles/${uid}`;
  try {
    await updateDoc(doc(db, 'profiles', uid), {
      fullName: sanitizeStr(updates.fullName, 120),
      phone: sanitizeStr(updates.phone, 30),
      city: sanitizeStr(updates.city, 80),
      photoUrl: sanitizeStr(updates.photoUrl || '', 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listAllProfiles(): Promise<MemberProfile[]> {
  const path = 'profiles';
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as MemberProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listAllRoles(): Promise<Record<string, UserRoleType>> {
  const path = 'user_roles';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    const map: Record<string, UserRoleType> = {};
    snap.docs.forEach((d) => {
      const data = d.data();
      map[d.id] = data.role === 'admin' ? 'admin' : 'member';
    });
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateMemberProfile(
  uid: string,
  updates: Partial<Pick<MemberProfile, 'accountStatus' | 'currentQualification' | 'nextQualification' | 'city' | 'phone' | 'fullName'>>,
): Promise<void> {
  const path = `profiles/${uid}`;
  try {
    await updateDoc(doc(db, 'profiles', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminSetUserRole(
  targetUid: string,
  targetEmail: string,
  role: UserRoleType,
  adminUid: string,
): Promise<void> {
  const path = `user_roles/${targetUid}`;
  try {
    await setDoc(doc(db, 'user_roles', targetUid), {
      uid: targetUid,
      role,
      email: sanitizeStr(targetEmail, 160),
      assignedBy: adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ============================================================================
// EVENTS & TICKET CATEGORIES
// ============================================================================

export async function listPublishedEvents(): Promise<EventItem[]> {
  const path = 'events';
  try {
    const q = query(collection(db, path), where('isPublished', '==', true), limit(50));
    const snap = await getDocs(q);
    const events: EventItem[] = [];
    for (const d of snap.docs) {
      const ev = { id: d.id, ...(d.data() as Omit<EventItem, 'id'>) };
      const catsSnap = await getDocs(
        query(collection(db, 'events', d.id, 'ticket_categories'), limit(20)),
      );
      ev.categories = catsSnap.docs.map((c) => ({
        id: c.id,
        ...(c.data() as Omit<TicketCategoryItem, 'id'>),
      }));
      events.push(ev);
    }
    return events.sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  } catch (error) {
    console.warn('Could not load Firestore events:', error);
    return [];
  }
}

export async function listAllEventsAdmin(): Promise<EventItem[]> {
  const path = 'events';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    const events: EventItem[] = [];
    for (const d of snap.docs) {
      const ev = { id: d.id, ...(d.data() as Omit<EventItem, 'id'>) };
      const catsSnap = await getDocs(
        query(collection(db, 'events', d.id, 'ticket_categories'), limit(20)),
      );
      ev.categories = catsSnap.docs.map((c) => ({
        id: c.id,
        ...(c.data() as Omit<TicketCategoryItem, 'id'>),
      }));
      events.push(ev);
    }
    return events.sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminCreateEvent(
  eventData: Omit<EventItem, 'id' | 'bookedSeats' | 'createdAt' | 'updatedAt' | 'categories'>,
  categories: { name: string; description: string; price: number; capacity: number }[],
): Promise<string> {
  const path = 'events';
  try {
    const totalSeats = categories.reduce((sum, c) => sum + Number(c.capacity || 0), 0) || eventData.totalSeats;
    const minPrice = categories.length > 0 ? Math.min(...categories.map((c) => Number(c.price || 0))) : eventData.basePrice;

    const docRef = await addDoc(collection(db, path), {
      title: sanitizeStr(eventData.title, 160),
      titleBn: sanitizeStr(eventData.titleBn || eventData.title, 160),
      description: sanitizeStr(eventData.description || '', 2000),
      descriptionBn: sanitizeStr(eventData.descriptionBn || eventData.description || '', 2000),
      venue: sanitizeStr(eventData.venue, 160),
      city: sanitizeStr(eventData.city, 80),
      eventDate: sanitizeStr(eventData.eventDate, 20),
      eventTime: sanitizeStr(eventData.eventTime, 40),
      bookingDeadline: sanitizeStr(eventData.bookingDeadline, 20),
      imageUrl: sanitizeStr(eventData.imageUrl || '', 500),
      basePrice: Number(minPrice),
      totalSeats: Number(totalSeats),
      bookedSeats: 0,
      isPublished: Boolean(eventData.isPublished),
      isDemo: Boolean(eventData.isDemo),
      createdBy: eventData.createdBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const cat of categories) {
      await addDoc(collection(db, 'events', docRef.id, 'ticket_categories'), {
        eventId: docRef.id,
        name: sanitizeStr(cat.name, 80),
        description: sanitizeStr(cat.description, 300),
        price: Number(cat.price),
        capacity: Number(cat.capacity),
        bookedCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminToggleEventPublish(eventId: string, isPublished: boolean): Promise<void> {
  const path = `events/${eventId}`;
  try {
    await updateDoc(doc(db, 'events', eventId), {
      isPublished,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteEvent(eventId: string): Promise<void> {
  const path = `events/${eventId}`;
  try {
    await deleteDoc(doc(db, 'events', eventId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// ATOMIC TICKET BOOKING (PREVENTS DUPLICATE BOOKINGS & OVERBOOKING)
// ============================================================================

export async function createEventBooking(params: {
  event: EventItem;
  category: TicketCategoryItem;
  profile: MemberProfile;
  quantity: number;
  method: PaymentMethod;
  upiTransactionId?: string;
}): Promise<{ bookingId: string; bookingCode: string; paymentId: string }> {
  const { event, category, profile, quantity, method, upiTransactionId } = params;

  if (quantity < 1 || quantity > 5) {
    throw new Error('Quantity must be between 1 and 5 tickets per booking.');
  }

  const today = new Date().toISOString().slice(0, 10);
  if (event.bookingDeadline && event.bookingDeadline < today) {
    throw new Error('The booking deadline for this event has passed.');
  }

  if (profile.accountStatus !== 'active') {
    throw new Error('Your account must be active and approved before booking events.');
  }

  // Deterministic document ID prevents duplicate bookings per member per event
  const bookingId = `${event.id}_${profile.uid}`;
  const bookingCode = generateBookingCode();
  const ticketNumber = generateTicketNumber();
  const paymentId = `pay_${bookingId}`;
  const ticketId = `tkt_${bookingId}`;

  try {
    await runTransaction(db, async (tx) => {
      const eventRef = doc(db, 'events', event.id);
      const catRef = doc(db, 'events', event.id, 'ticket_categories', category.id);
      const bookingRef = doc(db, 'bookings', bookingId);
      const paymentRef = doc(db, 'payments', paymentId);
      const ticketRef = doc(db, 'booking_tickets', ticketId);

      const [evSnap, catSnap, existingBookingSnap] = await Promise.all([
        tx.get(eventRef),
        tx.get(catRef),
        tx.get(bookingRef),
      ]);

      if (!evSnap.exists()) {
        throw new Error('This event is not yet published in the live database. Ask an Admin to click "Load Demo Data" or create a live event.');
      }
      if (!catSnap.exists()) {
        throw new Error('Selected ticket category is no longer available.');
      }

      if (existingBookingSnap.exists()) {
        const prev = existingBookingSnap.data() as BookingItem;
        if (prev.bookingStatus !== 'cancelled') {
          throw new Error('Duplicate booking blocked: You already have an active booking for this event.');
        }
      }

      const evData = evSnap.data() as EventItem;
      const catData = catSnap.data() as TicketCategoryItem;

      if (!evData.isPublished) {
        throw new Error('This event is currently unpublished.');
      }
      if (catData.bookedCount + quantity > catData.capacity) {
        throw new Error('Insufficient seats remaining in this ticket category.');
      }
      if (evData.bookedSeats + quantity > evData.totalSeats) {
        throw new Error('Event is sold out.');
      }

      const unitPrice = Number(catData.price);
      const totalAmount = unitPrice * quantity;

      // Reserve seats atomically
      tx.update(eventRef, {
        bookedSeats: evData.bookedSeats + quantity,
        updatedAt: serverTimestamp(),
      });
      tx.update(catRef, {
        bookedCount: catData.bookedCount + quantity,
        updatedAt: serverTimestamp(),
      });

      // Payment is NEVER marked approved automatically — requires verified admin confirmation
      tx.set(bookingRef, {
        bookingCode,
        eventId: event.id,
        eventTitle: evData.title,
        eventDate: evData.eventDate,
        eventTime: evData.eventTime,
        eventVenue: evData.venue,
        eventCity: evData.city,
        categoryId: category.id,
        categoryName: catData.name,
        userId: profile.uid,
        memberName: profile.fullName,
        memberIdCode: profile.memberId,
        quantity,
        unitPrice,
        totalAmount,
        bookingStatus: 'pending_payment',
        paymentStatus: 'pending',
        cancellationReason: '',
        isDemo: Boolean(evData.isDemo),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(paymentRef, {
        bookingId,
        bookingCode,
        userId: profile.uid,
        memberName: profile.fullName,
        memberIdCode: profile.memberId,
        eventTitle: evData.title,
        amount: totalAmount,
        method,
        upiTransactionId: sanitizeStr(upiTransactionId || '', 80),
        status: 'pending',
        verifiedBy: '',
        adminNote: '',
        isDemo: Boolean(evData.isDemo),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(ticketRef, {
        bookingId,
        bookingCode,
        ticketNumber,
        eventId: event.id,
        eventTitle: evData.title,
        eventDate: evData.eventDate,
        eventTime: evData.eventTime,
        eventVenue: evData.venue,
        eventCity: evData.city,
        categoryName: catData.name,
        userId: profile.uid,
        holderName: profile.fullName,
        memberIdCode: profile.memberId,
        qrPayload: `HC-TICKET|${bookingCode}|${ticketNumber}|${profile.memberId}|${event.id}`,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    await createNotification({
      userId: profile.uid,
      type: 'booking_confirmed',
      title: `Booking Received · ${bookingCode}`,
      message: `Your reservation for ${event.title} (${quantity} seat${quantity > 1 ? 's' : ''}) is pending payment verification.`,
      linkTab: 'bookings',
    });

    return { bookingId, bookingCode, paymentId };
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `bookings/${bookingId}`);
  }
}

export async function listMemberBookings(uid: string): Promise<BookingItem[]> {
  const path = 'bookings';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BookingItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listAllBookingsAdmin(): Promise<BookingItem[]> {
  const path = 'bookings';
  try {
    const snap = await getDocs(query(collection(db, path), limit(250)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BookingItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listMemberTickets(uid: string): Promise<BookingTicketItem[]> {
  const path = 'booking_tickets';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BookingTicketItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function requestBookingCancellation(
  bookingId: string,
  reason: string,
): Promise<void> {
  const path = `bookings/${bookingId}`;
  try {
    await updateDoc(doc(db, 'bookings', bookingId), {
      bookingStatus: 'cancellation_requested',
      cancellationReason: sanitizeStr(reason, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminCancelBooking(booking: BookingItem): Promise<void> {
  const path = `bookings/${booking.id}`;
  try {
    await runTransaction(db, async (tx) => {
      const bookingRef = doc(db, 'bookings', booking.id);
      const eventRef = doc(db, 'events', booking.eventId);
      const catRef = doc(db, 'events', booking.eventId, 'ticket_categories', booking.categoryId);
      const ticketRef = doc(db, 'booking_tickets', `tkt_${booking.id}`);

      const [evSnap, catSnap, tktSnap] = await Promise.all([
        tx.get(eventRef),
        tx.get(catRef),
        tx.get(ticketRef),
      ]);

      tx.update(bookingRef, {
        bookingStatus: 'cancelled',
        updatedAt: serverTimestamp(),
      });

      if (tktSnap.exists()) {
        tx.update(ticketRef, {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
      }

      if (evSnap.exists()) {
        const curBooked = Number(evSnap.data().bookedSeats || 0);
        tx.update(eventRef, {
          bookedSeats: Math.max(0, curBooked - booking.quantity),
          updatedAt: serverTimestamp(),
        });
      }

      if (catSnap.exists()) {
        const curCatBooked = Number(catSnap.data().bookedCount || 0);
        tx.update(catRef, {
          bookedCount: Math.max(0, curCatBooked - booking.quantity),
          updatedAt: serverTimestamp(),
        });
      }
    });

    await createNotification({
      userId: booking.userId,
      type: 'booking_confirmed',
      title: `Booking Cancelled · ${booking.bookingCode}`,
      message: `Your cancellation request for ${booking.eventTitle} has been processed.`,
      linkTab: 'bookings',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ============================================================================
// PAYMENTS
// ============================================================================

export async function listMemberPayments(uid: string): Promise<PaymentItem[]> {
  const path = 'payments';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listAllPaymentsAdmin(): Promise<PaymentItem[]> {
  const path = 'payments';
  try {
    const snap = await getDocs(query(collection(db, path), limit(250)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitPaymentTransactionRef(
  paymentId: string,
  upiTransactionId: string,
  method: PaymentMethod,
): Promise<void> {
  const path = `payments/${paymentId}`;
  try {
    await updateDoc(doc(db, 'payments', paymentId), {
      upiTransactionId: sanitizeStr(upiTransactionId, 80),
      method,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminVerifyPayment(params: {
  payment: PaymentItem;
  decision: 'approved' | 'rejected';
  adminUid: string;
  adminNote: string;
}): Promise<void> {
  const { payment, decision, adminUid, adminNote } = params;
  const path = `payments/${payment.id}`;
  try {
    await runTransaction(db, async (tx) => {
      const payRef = doc(db, 'payments', payment.id);
      const bkgRef = doc(db, 'bookings', payment.bookingId);
      const tktRef = doc(db, 'booking_tickets', `tkt_${payment.bookingId}`);

      const [bkgSnap, tktSnap] = await Promise.all([tx.get(bkgRef), tx.get(tktRef)]);

      tx.update(payRef, {
        status: decision,
        verifiedBy: adminUid,
        adminNote: sanitizeStr(adminNote, 400),
        updatedAt: serverTimestamp(),
      });

      if (bkgSnap.exists()) {
        tx.update(bkgRef, {
          paymentStatus: decision,
          bookingStatus: decision === 'approved' ? 'confirmed' : 'pending_payment',
          updatedAt: serverTimestamp(),
        });
      }

      if (tktSnap.exists()) {
        tx.update(tktRef, {
          status: decision === 'approved' ? 'active' : 'pending',
          updatedAt: serverTimestamp(),
        });
      }
    });

    await createNotification({
      userId: payment.userId,
      type: 'payment_confirmed',
      title:
        decision === 'approved'
          ? `Payment Approved · ${payment.bookingCode}`
          : `Payment Update · ${payment.bookingCode}`,
      message:
        decision === 'approved'
          ? `Your payment of ₹${payment.amount} for ${payment.eventTitle} is verified. Your QR ticket is now active.`
          : `Your payment submission for ${payment.eventTitle} was rejected. Note: ${adminNote || 'Please re-verify your transaction ID.'}`,
      linkTab: decision === 'approved' ? 'bookings' : 'payments',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ============================================================================
// QUALIFICATION CENTER
// ============================================================================

export async function listMemberQualificationRecords(uid: string): Promise<QualificationRecord[]> {
  const path = 'qualification_records';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(60));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<QualificationRecord, 'id'>) }))
      .sort((a, b) => a.month.localeCompare(b.month));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listAllQualificationRecordsAdmin(): Promise<QualificationRecord[]> {
  const path = 'qualification_records';
  try {
    const snap = await getDocs(query(collection(db, path), limit(250)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<QualificationRecord, 'id'>) }))
      .sort((a, b) => b.month.localeCompare(a.month));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpsertQualificationRecord(
  record: Omit<QualificationRecord, 'id' | 'createdAt' | 'updatedAt'>,
  adminUid: string,
): Promise<void> {
  const recordId = `${record.userId}_${record.month}`;
  const path = `qualification_records/${recordId}`;
  try {
    const existing = await getDoc(doc(db, 'qualification_records', recordId));
    await setDoc(doc(db, 'qualification_records', recordId), {
      userId: record.userId,
      memberName: sanitizeStr(record.memberName, 120),
      memberIdCode: sanitizeStr(record.memberIdCode || '', 40),
      month: sanitizeStr(record.month, 12),
      currentQualification: sanitizeStr(record.currentQualification, 80),
      nextQualification: sanitizeStr(record.nextQualification, 80),
      personalVolume: Number(record.personalVolume),
      qualifyingVolume: Number(record.qualifyingVolume),
      downlineVolume: Number(record.downlineVolume),
      downlineAuthorized: Boolean(record.downlineAuthorized),
      targetVolume: Number(record.targetVolume),
      verificationStatus: record.verificationStatus,
      verifiedBy: record.verificationStatus === 'verified' ? adminUid : '',
      notes: sanitizeStr(record.notes || '', 500),
      isDemo: Boolean(record.isDemo),
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Keep profile display in sync
    try {
      await updateDoc(doc(db, 'profiles', record.userId), {
        currentQualification: sanitizeStr(record.currentQualification, 80),
        nextQualification: sanitizeStr(record.nextQualification, 80),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Profile might be demo user without profile doc
    }

    await createNotification({
      userId: record.userId,
      type: 'qualification_update',
      title: `Qualification Record Updated (${record.month})`,
      message: `Your ${record.month} volume record was updated (${record.verificationStatus === 'verified' ? 'Admin Verified' : 'Manually Entered'}).`,
      linkTab: 'qualification',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listQualificationRules(): Promise<QualificationRule[]> {
  const path = 'qualification_rules';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('rankOrder', '>=', 1), limit(30)),
    );
    if (snap.empty) return [];
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<QualificationRule, 'id'>) }))
      .sort((a, b) => a.rankOrder - b.rankOrder);
  } catch {
    return [];
  }
}

export async function adminSaveQualificationRule(
  rule: Omit<QualificationRule, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
  adminUid: string,
): Promise<void> {
  const ruleId = rule.id || `rule-${Date.now()}`;
  const path = `qualification_rules/${ruleId}`;
  try {
    await setDoc(doc(db, 'qualification_rules', ruleId), {
      levelName: sanitizeStr(rule.levelName, 80),
      levelNameBn: sanitizeStr(rule.levelNameBn || rule.levelName, 80),
      rankOrder: Number(rule.rankOrder),
      requiredVolume: Number(rule.requiredVolume),
      timeframeLabel: sanitizeStr(rule.timeframeLabel, 80),
      requirementsSummary: sanitizeStr(rule.requirementsSummary, 600),
      requirementsSummaryBn: sanitizeStr(rule.requirementsSummaryBn || rule.requirementsSummary, 600),
      isDemo: Boolean(rule.isDemo),
      updatedBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ============================================================================
// HELP DESK
// ============================================================================

export async function createSupportTicket(params: {
  profile: MemberProfile;
  category: SupportCategory;
  subject: string;
  description: string;
  attachmentName?: string;
}): Promise<string> {
  const path = 'support_tickets';
  const ticketNumber = generateSupportNumber();
  try {
    const docRef = await addDoc(collection(db, path), {
      ticketNumber,
      userId: params.profile.uid,
      memberName: params.profile.fullName,
      memberIdCode: params.profile.memberId,
      category: params.category,
      subject: sanitizeStr(params.subject, 160),
      description: sanitizeStr(params.description, 2000),
      attachmentName: sanitizeStr(params.attachmentName || '', 160),
      attachmentUrl: '',
      status: 'Open',
      assignedTo: '',
      isDemo: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await addDoc(collection(db, 'support_tickets', docRef.id, 'support_messages'), {
      ticketId: docRef.id,
      senderId: params.profile.uid,
      senderName: params.profile.fullName,
      senderRole: 'member',
      message: sanitizeStr(params.description, 2000),
      attachmentName: sanitizeStr(params.attachmentName || '', 160),
      createdAt: serverTimestamp(),
    });

    return ticketNumber;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listMemberSupportTickets(uid: string): Promise<SupportTicketItem[]> {
  const path = 'support_tickets';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicketItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listAllSupportTicketsAdmin(): Promise<SupportTicketItem[]> {
  const path = 'support_tickets';
  try {
    const snap = await getDocs(query(collection(db, path), limit(250)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicketItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listSupportMessages(ticketId: string): Promise<SupportMessageItem[]> {
  const path = `support_tickets/${ticketId}/support_messages`;
  try {
    const q = query(
      collection(db, 'support_tickets', ticketId, 'support_messages'),
      orderBy('createdAt', 'asc'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportMessageItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function replyToSupportTicket(params: {
  ticket: SupportTicketItem;
  senderId: string;
  senderName: string;
  senderRole: UserRoleType;
  message: string;
  attachmentName?: string;
}): Promise<void> {
  const path = `support_tickets/${params.ticket.id}/support_messages`;
  try {
    await addDoc(collection(db, 'support_tickets', params.ticket.id, 'support_messages'), {
      ticketId: params.ticket.id,
      senderId: params.senderId,
      senderName: sanitizeStr(params.senderName, 120),
      senderRole: params.senderRole,
      message: sanitizeStr(params.message, 2000),
      attachmentName: sanitizeStr(params.attachmentName || '', 160),
      createdAt: serverTimestamp(),
    });

    if (params.senderRole === 'admin') {
      await updateDoc(doc(db, 'support_tickets', params.ticket.id), {
        status: params.ticket.status === 'Open' ? 'In Progress' : params.ticket.status,
        updatedAt: serverTimestamp(),
      });
      await createNotification({
        userId: params.ticket.userId,
        type: 'helpdesk_reply',
        title: `Help Desk Reply · ${params.ticket.ticketNumber}`,
        message: `An administrator replied to your ticket "${params.ticket.subject}".`,
        linkTab: 'helpdesk',
      });
    } else {
      await updateDoc(doc(db, 'support_tickets', params.ticket.id), {
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminUpdateSupportTicket(
  ticketId: string,
  updates: { status: SupportStatus; assignedTo: string },
  memberUserId: string,
  ticketNumber: string,
): Promise<void> {
  const path = `support_tickets/${ticketId}`;
  try {
    await updateDoc(doc(db, 'support_tickets', ticketId), {
      status: updates.status,
      assignedTo: sanitizeStr(updates.assignedTo, 120),
      updatedAt: serverTimestamp(),
    });

    await createNotification({
      userId: memberUserId,
      type: 'helpdesk_reply',
      title: `Ticket ${ticketNumber} Updated`,
      message: `Your support ticket status is now "${updates.status}".`,
      linkTab: 'helpdesk',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ============================================================================
// NOTIFICATIONS & ANNOUNCEMENTS
// ============================================================================

export async function createNotification(params: {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  linkTab?: string;
}): Promise<void> {
  const path = 'notifications';
  try {
    await addDoc(collection(db, path), {
      userId: params.userId,
      type: params.type,
      title: sanitizeStr(params.title, 160),
      message: sanitizeStr(params.message, 600),
      isRead: false,
      linkTab: sanitizeStr(params.linkTab || 'overview', 40),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Notification dispatch error:', error);
  }
}

export async function listMemberNotifications(uid: string): Promise<NotificationItem[]> {
  const path = 'notifications';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listPublishedAnnouncements(): Promise<AnnouncementItem[]> {
  const path = 'announcements';
  try {
    const q = query(collection(db, path), where('isPublished', '==', true), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AnnouncementItem, 'id'>) }));
  } catch {
    return [];
  }
}

export async function listAllAnnouncementsAdmin(): Promise<AnnouncementItem[]> {
  const path = 'announcements';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AnnouncementItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminCreateAnnouncement(
  data: Omit<AnnouncementItem, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const path = 'announcements';
  try {
    await addDoc(collection(db, path), {
      title: sanitizeStr(data.title, 160),
      titleBn: sanitizeStr(data.titleBn || data.title, 160),
      body: sanitizeStr(data.body, 2000),
      bodyBn: sanitizeStr(data.bodyBn || data.body, 2000),
      priority: data.priority,
      isPublished: Boolean(data.isPublished),
      isDemo: Boolean(data.isDemo),
      createdBy: data.createdBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminDeleteAnnouncement(id: string): Promise<void> {
  const path = `announcements/${id}`;
  try {
    await deleteDoc(doc(db, 'announcements', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// EXPLICIT ONE-CLICK DEMO SEEDING (ADMIN ACTION ONLY)
// ============================================================================

export async function seedDemoDataToFirestore(adminProfile: MemberProfile): Promise<void> {
  // 1. Seed Settings
  const currentSettings = await getAdminSettings();
  await saveAdminSettings({ ...currentSettings, demoSeeded: true }, adminProfile.uid);

  // 2. Seed Demo Events + Categories
  for (const ev of DEMO_EVENTS) {
    const evRef = doc(db, 'events', ev.id);
    const existing = await getDoc(evRef);
    if (!existing.exists()) {
      await setDoc(evRef, {
        title: ev.title,
        titleBn: ev.titleBn || ev.title,
        description: ev.description || '',
        descriptionBn: ev.descriptionBn || '',
        venue: ev.venue,
        city: ev.city,
        eventDate: ev.eventDate,
        eventTime: ev.eventTime,
        bookingDeadline: ev.bookingDeadline,
        imageUrl: ev.imageUrl || '',
        basePrice: ev.basePrice,
        totalSeats: ev.totalSeats,
        bookedSeats: ev.bookedSeats,
        isPublished: true,
        isDemo: true,
        createdBy: adminProfile.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      for (const cat of ev.categories || []) {
        await setDoc(doc(db, 'events', ev.id, 'ticket_categories', cat.id), {
          eventId: ev.id,
          name: cat.name,
          description: cat.description || '',
          price: cat.price,
          capacity: cat.capacity,
          bookedCount: cat.bookedCount,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
  }

  // 3. Seed Qualification Rules
  for (const rule of DEMO_QUALIFICATION_RULES) {
    const ruleRef = doc(db, 'qualification_rules', rule.id);
    if (!(await getDoc(ruleRef)).exists()) {
      await setDoc(ruleRef, {
        levelName: rule.levelName,
        levelNameBn: rule.levelNameBn || rule.levelName,
        rankOrder: rule.rankOrder,
        requiredVolume: rule.requiredVolume,
        timeframeLabel: rule.timeframeLabel,
        requirementsSummary: rule.requirementsSummary,
        requirementsSummaryBn: rule.requirementsSummaryBn || rule.requirementsSummary,
        isDemo: true,
        updatedBy: adminProfile.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  // 4. Seed Demo Announcements
  for (const ann of DEMO_ANNOUNCEMENTS) {
    const annRef = doc(db, 'announcements', ann.id);
    if (!(await getDoc(annRef)).exists()) {
      await setDoc(annRef, {
        title: ann.title,
        titleBn: ann.titleBn || ann.title,
        body: ann.body,
        bodyBn: ann.bodyBn || ann.body,
        priority: ann.priority,
        isPublished: true,
        isDemo: true,
        createdBy: adminProfile.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  // 5. Seed 4 Months of Demo Qualification History for the current Admin/Member to inspect charts
  const sampleMonths = [
    { month: '2026-09', pv: 620, qv: 1180, dv: 560, status: 'verified' as const },
    { month: '2026-10', pv: 790, qv: 1640, dv: 850, status: 'verified' as const },
    { month: '2026-11', pv: 940, qv: 2150, dv: 1210, status: 'verified' as const },
    { month: '2026-12', pv: 1120, qv: 2680, dv: 1560, status: 'manually_entered' as const },
  ];

  for (const m of sampleMonths) {
    await adminUpsertQualificationRecord(
      {
        userId: adminProfile.uid,
        memberName: adminProfile.fullName,
        memberIdCode: adminProfile.memberId,
        month: m.month,
        currentQualification: 'Qualified Producer',
        nextQualification: 'Supervisor',
        personalVolume: m.pv,
        qualifyingVolume: m.qv,
        downlineVolume: m.dv,
        downlineAuthorized: true,
        targetVolume: 4000,
        verificationStatus: m.status,
        notes: 'Demo qualification record seeded for testing.',
        isDemo: true,
      },
      adminProfile.uid,
    );
  }
}
