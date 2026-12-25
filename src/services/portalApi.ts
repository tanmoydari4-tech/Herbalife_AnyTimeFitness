import {
  AdminSettings,
  AnnouncementItem,
  BookingItem,
  BookingTicketItem,
  CoachAdminItem,
  EventItem,
  MemberProfile,
  NotificationItem,
  PaymentItem,
  PaymentMethod,
  QualificationRecord,
  QualificationRule,
  SupportCategory,
  SupportMessageItem,
  SupportStatus,
  SupportTicketItem,
  VerificationStatus,
} from '../types';

async function apiFetch<T>(
  url: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const resp = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const errMsg =
      typeof data?.error === 'string' ? data.error : `Request failed (${resp.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

// ============================================================================
// AUTH: MEMBER EMAIL/PASSWORD + COACH ADMIN USER ID/PASSWORD
// ============================================================================

export interface LocalAuthResponse {
  token: string;
  role: 'member' | 'coach_admin';
  profile: MemberProfile;
  coach?: CoachAdminItem;
}

export async function apiMemberRegister(payload: {
  fullName: string;
  email: string;
  password: string;
  phone: string;
  city: string;
}): Promise<LocalAuthResponse> {
  return apiFetch<LocalAuthResponse>('/api/auth/member/register', {
    method: 'POST',
    body: payload,
  });
}

export async function apiMemberLogin(payload: {
  email: string;
  password: string;
}): Promise<LocalAuthResponse> {
  return apiFetch<LocalAuthResponse>('/api/auth/member/login', {
    method: 'POST',
    body: payload,
  });
}

export async function apiCoachLogin(payload: {
  coachUserId: string;
  password: string;
}): Promise<LocalAuthResponse> {
  return apiFetch<LocalAuthResponse>('/api/auth/coach/login', {
    method: 'POST',
    body: payload,
  });
}

// ============================================================================
// MAIN ADMIN ONLY: COACH ADMIN CRUD
// ============================================================================

export async function apiListCoachAdmins(token: string): Promise<CoachAdminItem[]> {
  const res = await apiFetch<{ coaches: CoachAdminItem[] }>('/api/admin/coach-admins', {
    token,
  });
  return res.coaches || [];
}

export async function apiCreateCoachAdmin(
  token: string,
  payload: {
    coachUserId: string;
    password: string;
    fullName: string;
    email?: string;
    phone?: string;
    city?: string;
  },
): Promise<CoachAdminItem> {
  const res = await apiFetch<{ coach: CoachAdminItem }>('/api/admin/coach-admins', {
    method: 'POST',
    token,
    body: payload,
  });
  return res.coach;
}

export async function apiUpdateCoachAdmin(
  token: string,
  id: string,
  patch: {
    fullName?: string;
    email?: string;
    phone?: string;
    city?: string;
    status?: 'active' | 'suspended';
    newPassword?: string;
  },
): Promise<CoachAdminItem> {
  const res = await apiFetch<{ coach: CoachAdminItem }>(`/api/admin/coach-admins/${id}`, {
    method: 'PATCH',
    token,
    body: patch,
  });
  return res.coach;
}

export async function apiDeleteCoachAdmin(token: string, id: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/api/admin/coach-admins/${id}`, {
    method: 'DELETE',
    token,
  });
}

// ============================================================================
// LOCAL SESSION MEMBER PORTAL ROUTES
// ============================================================================

export interface MemberBundleResponse {
  events: EventItem[];
  bookings: BookingItem[];
  tickets: BookingTicketItem[];
  payments: PaymentItem[];
  qualificationRecords: QualificationRecord[];
  qualificationRules: QualificationRule[];
  supportTickets: SupportTicketItem[];
  announcements: AnnouncementItem[];
  notifications: NotificationItem[];
  settings: AdminSettings;
}

export async function apiGetMemberBundle(token: string): Promise<MemberBundleResponse> {
  return apiFetch<MemberBundleResponse>('/api/portal/member-bundle', { token });
}

export async function apiUpdateOwnProfile(
  token: string,
  patch: { fullName?: string; phone?: string; city?: string; photoUrl?: string },
): Promise<MemberProfile> {
  const res = await apiFetch<{ profile: MemberProfile }>('/api/portal/profile', {
    method: 'PATCH',
    token,
    body: patch,
  });
  return res.profile;
}

export async function apiCreateBooking(
  token: string,
  payload: {
    eventId: string;
    categoryId: string;
    quantity: number;
    method: PaymentMethod;
    upiTransactionId: string;
  },
): Promise<{ bookingId: string; bookingCode: string; paymentId: string }> {
  return apiFetch('/api/portal/bookings', {
    method: 'POST',
    token,
    body: payload,
  });
}

export async function apiRequestBookingCancel(
  token: string,
  bookingId: string,
  reason: string,
): Promise<void> {
  await apiFetch(`/api/portal/bookings/${bookingId}/cancel-request`, {
    method: 'POST',
    token,
    body: { reason },
  });
}

export async function apiUpdatePaymentUtr(
  token: string,
  paymentId: string,
  upiTransactionId: string,
): Promise<void> {
  await apiFetch(`/api/portal/payments/${paymentId}/utr`, {
    method: 'PATCH',
    token,
    body: { upiTransactionId },
  });
}

export async function apiMarkNotificationRead(token: string, id: string): Promise<void> {
  await apiFetch(`/api/portal/notifications/${id}/read`, {
    method: 'PATCH',
    token,
  });
}

export async function apiCreateSupportTicket(
  token: string,
  payload: {
    category: SupportCategory;
    subject: string;
    description: string;
    attachmentName?: string;
  },
): Promise<{ ticketNumber: string; ticket: SupportTicketItem }> {
  return apiFetch('/api/portal/support', {
    method: 'POST',
    token,
    body: payload,
  });
}

export async function apiListSupportMessages(
  token: string,
  ticketId: string,
): Promise<SupportMessageItem[]> {
  const res = await apiFetch<{ messages: SupportMessageItem[] }>(
    `/api/portal/support/${ticketId}/messages`,
    { token },
  );
  return res.messages || [];
}

export async function apiReplySupportTicket(
  token: string,
  ticketId: string,
  message: string,
): Promise<void> {
  await apiFetch(`/api/portal/support/${ticketId}/reply`, {
    method: 'POST',
    token,
    body: { message },
  });
}

// ============================================================================
// COACH ADMIN & ADMIN OPERATIONS ROUTES
// ============================================================================

export interface AdminBundleResponse {
  members: MemberProfile[];
  coachAdmins: CoachAdminItem[];
  events: EventItem[];
  bookings: BookingItem[];
  payments: PaymentItem[];
  qualificationRecords: QualificationRecord[];
  qualificationRules: QualificationRule[];
  supportTickets: SupportTicketItem[];
  announcements: AnnouncementItem[];
  settings: AdminSettings;
}

export async function apiGetAdminBundle(token: string): Promise<AdminBundleResponse> {
  return apiFetch<AdminBundleResponse>('/api/portal/admin-bundle', { token });
}

export async function apiAdminUpdateMemberStatus(
  token: string,
  uid: string,
  accountStatus: 'active' | 'pending' | 'suspended',
): Promise<void> {
  await apiFetch(`/api/portal/admin/members/${uid}`, {
    method: 'PATCH',
    token,
    body: { accountStatus },
  });
}

export async function apiAdminCreateEvent(
  token: string,
  payload: Record<string, unknown>,
): Promise<void> {
  await apiFetch('/api/portal/admin/events', {
    method: 'POST',
    token,
    body: payload,
  });
}

export async function apiAdminToggleEventPublish(
  token: string,
  eventId: string,
  isPublished: boolean,
): Promise<void> {
  await apiFetch(`/api/portal/admin/events/${eventId}`, {
    method: 'PATCH',
    token,
    body: { isPublished },
  });
}

export async function apiAdminDeleteEvent(token: string, eventId: string): Promise<void> {
  await apiFetch(`/api/portal/admin/events/${eventId}`, {
    method: 'DELETE',
    token,
  });
}

export async function apiAdminCancelBooking(token: string, bookingId: string): Promise<void> {
  await apiFetch(`/api/portal/admin/bookings/${bookingId}/cancel`, {
    method: 'POST',
    token,
  });
}

export async function apiAdminVerifyPayment(
  token: string,
  paymentId: string,
  decision: 'approved' | 'rejected',
  adminNote: string,
): Promise<void> {
  await apiFetch(`/api/portal/admin/payments/${paymentId}`, {
    method: 'PATCH',
    token,
    body: { decision, adminNote },
  });
}

export async function apiAdminUpsertQualification(
  token: string,
  payload: {
    userId: string;
    memberName: string;
    memberIdCode?: string;
    month: string;
    currentQualification: string;
    nextQualification: string;
    personalVolume: number;
    qualifyingVolume: number;
    downlineVolume: number;
    downlineAuthorized: boolean;
    targetVolume: number;
    verificationStatus: VerificationStatus;
    notes?: string;
  },
): Promise<void> {
  await apiFetch('/api/portal/admin/qualifications', {
    method: 'POST',
    token,
    body: payload,
  });
}

export async function apiAdminAddQualificationRule(
  token: string,
  payload: {
    levelName: string;
    levelNameBn?: string;
    rankOrder: number;
    requiredVolume: number;
    timeframeLabel: string;
    requirementsSummary: string;
    requirementsSummaryBn?: string;
  },
): Promise<void> {
  await apiFetch('/api/portal/admin/qualification-rules', {
    method: 'POST',
    token,
    body: payload,
  });
}

export async function apiAdminUpdateSupportTicket(
  token: string,
  ticketId: string,
  payload: { status: SupportStatus; assignedTo: string },
): Promise<void> {
  await apiFetch(`/api/portal/admin/support/${ticketId}`, {
    method: 'PATCH',
    token,
    body: payload,
  });
}

export async function apiAdminCreateAnnouncement(
  token: string,
  payload: {
    title: string;
    titleBn?: string;
    body: string;
    bodyBn?: string;
    priority: 'normal' | 'important';
  },
): Promise<void> {
  await apiFetch('/api/portal/admin/announcements', {
    method: 'POST',
    token,
    body: payload,
  });
}

export async function apiAdminDeleteAnnouncement(token: string, id: string): Promise<void> {
  await apiFetch(`/api/portal/admin/announcements/${id}`, {
    method: 'DELETE',
    token,
  });
}
