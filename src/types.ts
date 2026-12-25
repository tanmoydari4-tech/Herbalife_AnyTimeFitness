export type Language = 'en' | 'bn';

export type AccountStatus = 'pending' | 'active' | 'suspended';
export type UserRoleType = 'member' | 'admin';
export type PortalRole = 'main_admin' | 'coach_admin' | 'member';

export interface CoachAdminItem {
  id: string;
  coachUserId: string;
  fullName: string;
  email: string;
  phone: string;
  city: string;
  status: 'active' | 'suspended';
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface MemberProfile {
  uid: string;
  memberId: string;
  fullName: string;
  email: string;
  phone: string;
  city: string;
  photoUrl?: string;
  accountStatus: AccountStatus;
  currentQualification: string;
  nextQualification: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserRoleDoc {
  uid: string;
  role: UserRoleType;
  email: string;
  assignedBy?: string;
  updatedAt?: unknown;
}

export interface EventItem {
  id: string;
  title: string;
  titleBn?: string;
  description?: string;
  descriptionBn?: string;
  venue: string;
  city: string;
  eventDate: string; // YYYY-MM-DD
  eventTime: string;
  bookingDeadline: string; // YYYY-MM-DD
  imageUrl?: string;
  basePrice: number;
  totalSeats: number;
  bookedSeats: number;
  isPublished: boolean;
  isDemo?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  categories?: TicketCategoryItem[];
}

export interface TicketCategoryItem {
  id: string;
  eventId: string;
  name: string;
  description?: string;
  price: number;
  capacity: number;
  bookedCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type BookingStatus =
  | 'pending_payment'
  | 'confirmed'
  | 'cancellation_requested'
  | 'cancelled';

export type PaymentStatus = 'pending' | 'approved' | 'rejected';
export type PaymentMethod = 'upi' | 'online_gateway' | 'cash';

export interface BookingItem {
  id: string;
  bookingCode: string;
  eventId: string;
  eventTitle: string;
  eventDate: string;
  eventTime?: string;
  eventVenue?: string;
  eventCity: string;
  categoryId: string;
  categoryName: string;
  userId: string;
  memberName: string;
  memberIdCode: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  bookingStatus: BookingStatus;
  paymentStatus: PaymentStatus;
  cancellationReason?: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BookingTicketItem {
  id: string;
  bookingId: string;
  bookingCode: string;
  ticketNumber: string;
  eventId: string;
  eventTitle: string;
  eventDate?: string;
  eventTime?: string;
  eventVenue?: string;
  eventCity?: string;
  categoryName?: string;
  userId: string;
  holderName: string;
  memberIdCode?: string;
  qrPayload: string;
  status: 'pending' | 'active' | 'used' | 'cancelled';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentItem {
  id: string;
  bookingId: string;
  bookingCode: string;
  userId: string;
  memberName: string;
  memberIdCode?: string;
  eventTitle: string;
  amount: number;
  method: PaymentMethod;
  upiTransactionId?: string;
  status: PaymentStatus;
  verifiedBy?: string;
  adminNote?: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type VerificationStatus = 'verified' | 'manually_entered';

export interface QualificationRecord {
  id: string;
  userId: string;
  memberName: string;
  memberIdCode?: string;
  month: string; // YYYY-MM
  currentQualification: string;
  nextQualification: string;
  personalVolume: number;
  qualifyingVolume: number;
  downlineVolume: number;
  downlineAuthorized: boolean;
  targetVolume: number;
  verificationStatus: VerificationStatus;
  verifiedBy?: string;
  notes?: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface QualificationRule {
  id: string;
  levelName: string;
  levelNameBn?: string;
  rankOrder: number;
  requiredVolume: number;
  timeframeLabel: string;
  requirementsSummary: string;
  requirementsSummaryBn?: string;
  isDemo?: boolean;
  updatedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SupportCategory =
  | 'Event Booking'
  | 'Payment'
  | 'Qualification'
  | 'Member Account'
  | 'Training'
  | 'Documents'
  | 'Other Queries';

export type SupportStatus =
  | 'Open'
  | 'In Progress'
  | 'Waiting for Member'
  | 'Resolved'
  | 'Closed';

export interface SupportTicketItem {
  id: string;
  ticketNumber: string;
  userId: string;
  memberName: string;
  memberIdCode?: string;
  category: SupportCategory;
  subject: string;
  description: string;
  attachmentName?: string;
  attachmentUrl?: string;
  status: SupportStatus;
  assignedTo?: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SupportMessageItem {
  id: string;
  ticketId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRoleType;
  message: string;
  attachmentName?: string;
  createdAt?: unknown;
}

export type NotificationType =
  | 'event_published'
  | 'booking_confirmed'
  | 'payment_confirmed'
  | 'event_reminder'
  | 'qualification_update'
  | 'helpdesk_reply'
  | 'announcement';

export interface NotificationItem {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  linkTab?: string;
  createdAt?: unknown;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  titleBn?: string;
  body: string;
  bodyBn?: string;
  priority: 'normal' | 'important';
  isPublished: boolean;
  isDemo?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminSettings {
  platformName: string;
  whatsappNumber: string;
  upiId: string;
  upiPayeeName: string;
  requireMemberApproval: boolean;
  supportEmail: string;
  supportHours: string;
  enableOnlineGateway: boolean;
  demoSeeded?: boolean;
  updatedBy?: string;
  updatedAt?: unknown;
}

export const SUPPORT_CATEGORIES: SupportCategory[] = [
  'Event Booking',
  'Payment',
  'Qualification',
  'Member Account',
  'Training',
  'Documents',
  'Other Queries',
];

export const SUPPORT_STATUSES: SupportStatus[] = [
  'Open',
  'In Progress',
  'Waiting for Member',
  'Resolved',
  'Closed',
];

export const DEFAULT_ADMIN_SETTINGS: AdminSettings = {
  platformName: 'Herbalife Connect',
  whatsappNumber: '+919830012345',
  upiId: 'herbalifeconnect@upi',
  upiPayeeName: 'Herbalife Connect Member Events',
  requireMemberApproval: false,
  supportEmail: 'support@herbalifeconnect-portal.org',
  supportHours: 'Mon–Sat, 9:30 AM – 6:30 PM IST',
  enableOnlineGateway: false,
  demoSeeded: false,
};
