import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import { DEMO_EVENTS, DEMO_QUALIFICATION_RULES, DEMO_ANNOUNCEMENTS } from './src/data/demoData.ts';
import { DEFAULT_ADMIN_SETTINGS } from './src/types.ts';

const PORT = 3000;
const MAIN_ADMIN_EMAIL = 'tanmoydari4@gmail.com';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'portal-store.json');

if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid store path configuration.');
}

// ============================================================================
// CRYPTOGRAPHIC PASSWORD HASHING & SESSION TOKENS
// ============================================================================

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

interface SessionPayload {
  uid: string;
  email: string;
  role: 'main_admin' | 'coach_admin' | 'member';
  coachUserId?: string;
  fullName: string;
  exp: number;
}

function signSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24, // 24h
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

// ============================================================================
// CRYPTOGRAPHIC FIREBASE ID TOKEN VERIFICATION (ZERO IAM NEEDED)
// ============================================================================

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (Date.now() < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
  );
  if (!resp.ok) {
    throw new Error('Failed to fetch Firebase public keys.');
  }
  const cc = resp.headers.get('cache-control') || '';
  const match = cc.match(/max-age=(\d+)/);
  const maxAgeSec = match ? Number(match[1]) : 3600;
  cachedCerts = (await resp.json()) as Record<string, string>;
  certsExpiresAt = Date.now() + maxAgeSec * 1000;
  return cachedCerts;
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser | null> {
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    if (header.alg !== 'RS256' || !header.kid) return null;
    if (payload.aud !== firebaseConfig.projectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${firebaseConfig.projectId}`) return null;
    if (!payload.sub || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;

    const certs = await getFirebasePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const valid = verifier.verify(cert, Buffer.from(parts[2], 'base64url'));
    if (!valid) return null;

    return {
      uid: payload.sub,
      email: payload.email || '',
      emailVerified: Boolean(payload.email_verified),
      name: payload.name,
    };
  } catch {
    return null;
  }
}

// ============================================================================
// PERSISTENT LOCAL SERVER STORE (PASSWORDS NEVER STORED IN PLAINTEXT)
// ============================================================================

interface CoachAdminRecord {
  id: string;
  coachUserId: string;
  fullName: string;
  email: string;
  phone: string;
  city: string;
  status: 'active' | 'suspended';
  passwordHash: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface LocalMemberRecord {
  uid: string;
  memberId: string;
  fullName: string;
  email: string;
  phone: string;
  city: string;
  photoUrl: string;
  accountStatus: 'pending' | 'active' | 'suspended';
  currentQualification: string;
  nextQualification: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

interface PortalStore {
  coachAdmins: CoachAdminRecord[];
  members: LocalMemberRecord[];
  events: any[];
  bookings: any[];
  tickets: any[];
  payments: any[];
  qualificationRecords: any[];
  qualificationRules: any[];
  supportTickets: any[];
  supportMessages: Record<string, any[]>;
  notifications: any[];
  announcements: any[];
  settings: typeof DEFAULT_ADMIN_SETTINGS;
}

function createInitialStore(): PortalStore {
  return {
    coachAdmins: [],
    members: [],
    events: DEMO_EVENTS.map((e) => ({ ...e })),
    bookings: [],
    tickets: [],
    payments: [],
    qualificationRecords: [],
    qualificationRules: DEMO_QUALIFICATION_RULES.map((r) => ({ ...r })),
    supportTickets: [],
    supportMessages: {},
    notifications: [],
    announcements: DEMO_ANNOUNCEMENTS.map((a) => ({ ...a })),
    settings: { ...DEFAULT_ADMIN_SETTINGS },
  };
}

function loadStore(): PortalStore {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PortalStore>;
      return { ...createInitialStore(), ...parsed };
    }
  } catch (err) {
    console.warn('Initializing fresh portal store:', err);
  }
  const fresh = createInitialStore();
  saveStore(fresh);
  return fresh;
}

function saveStore(store: PortalStore): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed saving store:', err);
  }
}

const store = loadStore();

// ============================================================================
// EXPRESS AUTH MIDDLEWARE
// ============================================================================

interface AuthedRequest extends Request {
  authUser?: {
    uid: string;
    email: string;
    role: 'main_admin' | 'coach_admin' | 'member';
    coachUserId?: string;
    fullName: string;
    source: 'firebase' | 'local';
  };
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice(7).trim();

  // 1. Check server-issued session token (Coach Admin or Email/Password Member)
  const localSession = verifySessionToken(token);
  if (localSession) {
    if (localSession.role === 'coach_admin') {
      const coach = store.coachAdmins.find((c) => c.id === localSession.uid);
      if (!coach || coach.status !== 'active') {
        res.status(403).json({ error: 'Coach Admin account is inactive or suspended.' });
        return;
      }
    }
    req.authUser = { ...localSession, source: 'local' };
    next();
    return;
  }

  // 2. Check cryptographically verified Firebase ID Token
  const fbUser = await verifyFirebaseIdToken(token);
  if (fbUser && fbUser.emailVerified) {
    const emailLower = fbUser.email.toLowerCase();
    let role: 'main_admin' | 'coach_admin' | 'member' = 'member';
    let coachUserId: string | undefined;

    if (emailLower === MAIN_ADMIN_EMAIL.toLowerCase()) {
      role = 'main_admin';
    } else {
      const linkedCoach = store.coachAdmins.find(
        (c) => c.email && c.email.toLowerCase() === emailLower && c.status === 'active',
      );
      if (linkedCoach) {
        role = 'coach_admin';
        coachUserId = linkedCoach.coachUserId;
      }
    }

    req.authUser = {
      uid: fbUser.uid,
      email: fbUser.email,
      role,
      coachUserId,
      fullName: fbUser.name || fbUser.email.split('@')[0],
      source: 'firebase',
    };
    next();
    return;
  }

  res.status(401).json({ error: 'Invalid or expired authentication token.' });
}

function requireMainAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.authUser || req.authUser.role !== 'main_admin') {
    res.status(403).json({ error: 'Main Admin access is required for this action.' });
    return;
  }
  next();
}

function requireAnyAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.authUser || (req.authUser.role !== 'main_admin' && req.authUser.role !== 'coach_admin')) {
    res.status(403).json({ error: 'Administrator or Coach Admin access required.' });
    return;
  }
  next();
}

function sanitizeCoachPublic(c: CoachAdminRecord) {
  const { passwordHash: _omit, ...safe } = c;
  return safe;
}

function sanitizeMemberPublic(m: LocalMemberRecord) {
  const { passwordHash: _omit, ...safe } = m;
  return safe;
}

// ============================================================================
// SERVER BOOTSTRAP
// ============================================================================

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // --------------------------------------------------------------------------
  // PUBLIC AUTH ROUTES (MEMBER EMAIL/PASSWORD + COACH ADMIN USER ID/PASSWORD)
  // --------------------------------------------------------------------------

  app.post('/api/auth/member/register', (req, res) => {
    const { fullName, email, password, phone, city } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanName = String(fullName || '').trim().slice(0, 120);
    const cleanPhone = String(phone || '').trim().slice(0, 30);
    const cleanCity = String(city || 'Kolkata').trim().slice(0, 80);
    const cleanPass = String(password || '');

    if (!cleanEmail || !cleanEmail.includes('@') || !cleanName || cleanPass.length < 6) {
      res.status(400).json({ error: 'Please provide a valid name, email, and password (6+ chars).' });
      return;
    }

    if (store.members.some((m) => m.email.toLowerCase() === cleanEmail)) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    const uid = `mem_${crypto.randomBytes(8).toString('hex')}`;
    const memberId = `HC-${new Date().getFullYear()}-${uid.slice(-6).toUpperCase()}`;
    const now = new Date().toISOString();

    const record: LocalMemberRecord = {
      uid,
      memberId,
      fullName: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      city: cleanCity,
      photoUrl: '',
      accountStatus: store.settings.requireMemberApproval ? 'pending' : 'active',
      currentQualification: 'Member',
      nextQualification: 'Senior Consultant',
      passwordHash: hashPassword(cleanPass),
      createdAt: now,
      updatedAt: now,
    };

    store.members.push(record);
    saveStore(store);

    const token = signSessionToken({
      uid: record.uid,
      email: record.email,
      role: 'member',
      fullName: record.fullName,
    });

    res.status(201).json({
      token,
      role: 'member',
      profile: sanitizeMemberPublic(record),
    });
  });

  app.post('/api/auth/member/login', (req, res) => {
    const { email, password } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPass = String(password || '');

    if (!cleanEmail || !cleanPass) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const member = store.members.find((m) => m.email.toLowerCase() === cleanEmail);
    if (!member || !verifyPassword(cleanPass, member.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (member.accountStatus === 'suspended') {
      res.status(403).json({ error: 'Your member account is currently suspended.' });
      return;
    }

    const token = signSessionToken({
      uid: member.uid,
      email: member.email,
      role: 'member',
      fullName: member.fullName,
    });

    res.json({
      token,
      role: 'member',
      profile: sanitizeMemberPublic(member),
    });
  });

  app.post('/api/auth/coach/login', (req, res) => {
    const { coachUserId, password } = req.body || {};
    const normalizedId = String(coachUserId || '').trim().toUpperCase();
    const cleanPass = String(password || '');

    if (!normalizedId || !cleanPass) {
      res.status(400).json({ error: 'Coach Admin User ID and Password are required.' });
      return;
    }

    const coach = store.coachAdmins.find((c) => c.coachUserId.toUpperCase() === normalizedId);
    if (!coach || !verifyPassword(cleanPass, coach.passwordHash)) {
      res.status(401).json({ error: 'Invalid Coach Admin User ID or Password.' });
      return;
    }

    if (coach.status !== 'active') {
      res.status(403).json({ error: 'This Coach Admin account has been suspended by Main Admin.' });
      return;
    }

    const token = signSessionToken({
      uid: coach.id,
      email: coach.email || `${coach.coachUserId.toLowerCase()}@herbalifeconnect.local`,
      role: 'coach_admin',
      coachUserId: coach.coachUserId,
      fullName: coach.fullName,
    });

    res.json({
      token,
      role: 'coach_admin',
      profile: {
        uid: coach.id,
        memberId: coach.coachUserId,
        fullName: coach.fullName,
        email: coach.email || `${coach.coachUserId.toLowerCase()}@herbalifeconnect.local`,
        phone: coach.phone,
        city: coach.city,
        photoUrl: '',
        accountStatus: 'active',
        currentQualification: 'Coach Admin',
        nextQualification: 'Regional Leader',
      },
      coach: sanitizeCoachPublic(coach),
    });
  });

  // --------------------------------------------------------------------------
  // MAIN ADMIN ONLY: COACH ADMIN USER ID & PASSWORD MANAGEMENT
  // --------------------------------------------------------------------------

  app.get('/api/admin/coach-admins', requireAuth, requireMainAdmin, (_req, res) => {
    res.json({ coaches: store.coachAdmins.map(sanitizeCoachPublic) });
  });

  app.post('/api/admin/coach-admins', requireAuth, requireMainAdmin, (req: AuthedRequest, res) => {
    const { coachUserId, password, fullName, email, phone, city } = req.body || {};
    const normalizedId = String(coachUserId || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const cleanPass = String(password || '');
    const cleanName = String(fullName || '').trim().slice(0, 120);
    const cleanEmail = String(email || '').trim().toLowerCase().slice(0, 160);
    const cleanPhone = String(phone || '').trim().slice(0, 30);
    const cleanCity = String(city || 'Kolkata').trim().slice(0, 80);

    if (normalizedId.length < 3 || normalizedId.length > 32) {
      res.status(400).json({ error: 'Coach User ID must be 3–32 characters (letters, numbers, - or _).' });
      return;
    }
    if (cleanPass.length < 6) {
      res.status(400).json({ error: 'Coach password must be at least 6 characters.' });
      return;
    }
    if (!cleanName) {
      res.status(400).json({ error: 'Coach full name is required.' });
      return;
    }
    if (store.coachAdmins.some((c) => c.coachUserId.toUpperCase() === normalizedId)) {
      res.status(409).json({ error: `Coach User ID "${normalizedId}" already exists.` });
      return;
    }

    const now = new Date().toISOString();
    const record: CoachAdminRecord = {
      id: `coach_${crypto.randomBytes(6).toString('hex')}`,
      coachUserId: normalizedId,
      fullName: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      city: cleanCity,
      status: 'active',
      passwordHash: hashPassword(cleanPass),
      createdBy: req.authUser!.uid,
      createdAt: now,
      updatedAt: now,
    };

    store.coachAdmins.push(record);
    saveStore(store);

    res.status(201).json({ coach: sanitizeCoachPublic(record) });
  });

  app.patch('/api/admin/coach-admins/:id', requireAuth, requireMainAdmin, (req, res) => {
    const idx = store.coachAdmins.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Coach Admin not found.' });
      return;
    }
    const target = store.coachAdmins[idx];
    const { fullName, email, phone, city, status, newPassword } = req.body || {};

    if (typeof fullName === 'string' && fullName.trim()) {
      target.fullName = fullName.trim().slice(0, 120);
    }
    if (typeof email === 'string') {
      target.email = email.trim().toLowerCase().slice(0, 160);
    }
    if (typeof phone === 'string') {
      target.phone = phone.trim().slice(0, 30);
    }
    if (typeof city === 'string' && city.trim()) {
      target.city = city.trim().slice(0, 80);
    }
    if (status === 'active' || status === 'suspended') {
      target.status = status;
    }
    if (typeof newPassword === 'string' && newPassword.trim().length > 0) {
      if (newPassword.trim().length < 6) {
        res.status(400).json({ error: 'New password must be at least 6 characters.' });
        return;
      }
      target.passwordHash = hashPassword(newPassword.trim());
    }
    target.updatedAt = new Date().toISOString();
    saveStore(store);

    res.json({ coach: sanitizeCoachPublic(target) });
  });

  app.delete('/api/admin/coach-admins/:id', requireAuth, requireMainAdmin, (req, res) => {
    const idx = store.coachAdmins.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Coach Admin not found.' });
      return;
    }
    store.coachAdmins.splice(idx, 1);
    saveStore(store);
    res.json({ ok: true });
  });

  // --------------------------------------------------------------------------
  // PORTAL API ROUTES FOR PASSWORD-AUTHENTICATED MEMBERS & COACH ADMINS
  // --------------------------------------------------------------------------

  app.get('/api/portal/member-bundle', requireAuth, (req: AuthedRequest, res) => {
    const uid = req.authUser!.uid;
    res.json({
      events: store.events.filter((e) => e.isPublished),
      bookings: store.bookings.filter((b) => b.userId === uid),
      tickets: store.tickets.filter((t) => t.userId === uid),
      payments: store.payments.filter((p) => p.userId === uid),
      qualificationRecords: store.qualificationRecords.filter((q) => q.userId === uid),
      qualificationRules: store.qualificationRules,
      supportTickets: store.supportTickets.filter((s) => s.userId === uid),
      announcements: store.announcements.filter((a) => a.isPublished),
      notifications: store.notifications.filter((n) => n.userId === uid),
      settings: store.settings,
    });
  });

  app.post('/api/portal/bookings', requireAuth, (req: AuthedRequest, res) => {
    const uid = req.authUser!.uid;
    const { eventId, categoryId, quantity, method, upiTransactionId } = req.body || {};
    const qty = Number(quantity || 1);
    if (qty < 1 || qty > 5) {
      res.status(400).json({ error: 'Quantity must be between 1 and 5.' });
      return;
    }

    const ev = store.events.find((e) => e.id === eventId && e.isPublished);
    if (!ev) {
      res.status(404).json({ error: 'Event not found or unpublished.' });
      return;
    }
    const cat = (ev.categories || []).find((c: any) => c.id === categoryId);
    if (!cat) {
      res.status(404).json({ error: 'Ticket category not found.' });
      return;
    }
    if (store.bookings.some((b) => b.eventId === eventId && b.userId === uid && b.bookingStatus !== 'cancelled')) {
      res.status(409).json({ error: 'Duplicate booking blocked: You already booked this event.' });
      return;
    }
    if (cat.bookedCount + qty > cat.capacity || ev.bookedSeats + qty > ev.totalSeats) {
      res.status(409).json({ error: 'Not enough seats remaining.' });
      return;
    }

    const member = store.members.find((m) => m.uid === uid);
    const memberName = member?.fullName || req.authUser!.fullName;
    const memberIdCode = member?.memberId || req.authUser!.coachUserId || 'HC-MEMBER';

    const bookingId = `${eventId}_${uid}`;
    const bookingCode = `BKG-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
    const ticketNumber = `TKT-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
    const now = new Date().toISOString();
    const totalAmount = Number(cat.price) * qty;

    cat.bookedCount += qty;
    ev.bookedSeats += qty;

    const booking = {
      id: bookingId,
      bookingCode,
      eventId: ev.id,
      eventTitle: ev.title,
      eventDate: ev.eventDate,
      eventTime: ev.eventTime,
      eventVenue: ev.venue,
      eventCity: ev.city,
      categoryId: cat.id,
      categoryName: cat.name,
      userId: uid,
      memberName,
      memberIdCode,
      quantity: qty,
      unitPrice: Number(cat.price),
      totalAmount,
      bookingStatus: 'pending_payment',
      paymentStatus: 'pending',
      cancellationReason: '',
      createdAt: now,
      updatedAt: now,
    };

    const payment = {
      id: `pay_${bookingId}`,
      bookingId,
      bookingCode,
      userId: uid,
      memberName,
      memberIdCode,
      eventTitle: ev.title,
      amount: totalAmount,
      method: method || 'upi',
      upiTransactionId: String(upiTransactionId || '').trim().slice(0, 80),
      status: 'pending',
      verifiedBy: '',
      adminNote: '',
      createdAt: now,
      updatedAt: now,
    };

    const ticket = {
      id: `tkt_${bookingId}`,
      bookingId,
      bookingCode,
      ticketNumber,
      eventId: ev.id,
      eventTitle: ev.title,
      eventDate: ev.eventDate,
      eventTime: ev.eventTime,
      eventVenue: ev.venue,
      eventCity: ev.city,
      categoryName: cat.name,
      userId: uid,
      holderName: memberName,
      memberIdCode,
      qrPayload: `HC-TICKET|${bookingCode}|${ticketNumber}|${memberIdCode}|${ev.id}`,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };

    store.bookings.push(booking);
    store.payments.push(payment);
    store.tickets.push(ticket);
    store.notifications.unshift({
      id: `not_${Date.now()}`,
      userId: uid,
      type: 'booking_confirmed',
      title: `Booking Received · ${bookingCode}`,
      message: `Your seat reservation for ${ev.title} is pending payment verification.`,
      isRead: false,
      linkTab: 'bookings',
      createdAt: now,
    });
    saveStore(store);

    res.status(201).json({ bookingId, bookingCode, paymentId: payment.id });
  });

  app.post('/api/portal/support', requireAuth, (req: AuthedRequest, res) => {
    const uid = req.authUser!.uid;
    const { category, subject, description, attachmentName } = req.body || {};
    if (!subject || !description) {
      res.status(400).json({ error: 'Subject and description are required.' });
      return;
    }
    const member = store.members.find((m) => m.uid === uid);
    const id = `sup_${crypto.randomBytes(6).toString('hex')}`;
    const ticketNumber = `SUP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const now = new Date().toISOString();

    const ticket = {
      id,
      ticketNumber,
      userId: uid,
      memberName: member?.fullName || req.authUser!.fullName,
      memberIdCode: member?.memberId || req.authUser!.coachUserId || 'HC-MEMBER',
      category: String(category || 'Other Queries'),
      subject: String(subject).trim().slice(0, 160),
      description: String(description).trim().slice(0, 2000),
      attachmentName: String(attachmentName || '').slice(0, 160),
      status: 'Open',
      assignedTo: '',
      createdAt: now,
      updatedAt: now,
    };
    store.supportTickets.unshift(ticket);
    store.supportMessages[id] = [
      {
        id: `msg_${Date.now()}`,
        ticketId: id,
        senderId: uid,
        senderName: ticket.memberName,
        senderRole: 'member',
        message: ticket.description,
        attachmentName: ticket.attachmentName,
        createdAt: now,
      },
    ];
    saveStore(store);
    res.status(201).json({ ticketNumber, ticket });
  });

  app.get('/api/portal/support/:ticketId/messages', requireAuth, (req: AuthedRequest, res) => {
    const tk = store.supportTickets.find((s) => s.id === req.params.ticketId);
    if (!tk) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    const isAdm = req.authUser!.role === 'main_admin' || req.authUser!.role === 'coach_admin';
    if (!isAdm && tk.userId !== req.authUser!.uid) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    res.json({ messages: store.supportMessages[tk.id] || [] });
  });

  app.post('/api/portal/support/:ticketId/reply', requireAuth, (req: AuthedRequest, res) => {
    const tk = store.supportTickets.find((s) => s.id === req.params.ticketId);
    if (!tk) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    const isAdm = req.authUser!.role === 'main_admin' || req.authUser!.role === 'coach_admin';
    if (!isAdm && tk.userId !== req.authUser!.uid) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    const message = String(req.body?.message || '').trim().slice(0, 2000);
    if (!message) {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }
    const now = new Date().toISOString();
    const msg = {
      id: `msg_${Date.now()}`,
      ticketId: tk.id,
      senderId: req.authUser!.uid,
      senderName: req.authUser!.fullName,
      senderRole: isAdm ? 'admin' : 'member',
      message,
      createdAt: now,
    };
    if (!store.supportMessages[tk.id]) store.supportMessages[tk.id] = [];
    store.supportMessages[tk.id].push(msg);
    if (isAdm && tk.status === 'Open') tk.status = 'In Progress';
    tk.updatedAt = now;
    saveStore(store);
    res.status(201).json({ message: msg });
  });

  // --------------------------------------------------------------------------
  // COACH ADMIN & MAIN ADMIN OPERATIONS API
  // --------------------------------------------------------------------------

  app.get('/api/portal/admin-bundle', requireAuth, requireAnyAdmin, (req: AuthedRequest, res) => {
    res.json({
      members: store.members.map(sanitizeMemberPublic),
      coachAdmins:
        req.authUser!.role === 'main_admin' ? store.coachAdmins.map(sanitizeCoachPublic) : [],
      events: store.events,
      bookings: store.bookings,
      payments: store.payments,
      qualificationRecords: store.qualificationRecords,
      qualificationRules: store.qualificationRules,
      supportTickets: store.supportTickets,
      announcements: store.announcements,
      settings: store.settings,
    });
  });

  app.patch('/api/portal/admin/payments/:paymentId', requireAuth, requireAnyAdmin, (req: AuthedRequest, res) => {
    const pay = store.payments.find((p) => p.id === req.params.paymentId);
    if (!pay) {
      res.status(404).json({ error: 'Payment not found.' });
      return;
    }
    const decision = req.body?.decision === 'approved' ? 'approved' : 'rejected';
    const note = String(req.body?.adminNote || '').trim().slice(0, 400);
    const now = new Date().toISOString();

    pay.status = decision;
    pay.verifiedBy = req.authUser!.uid;
    pay.adminNote = note;
    pay.updatedAt = now;

    const bkg = store.bookings.find((b) => b.id === pay.bookingId);
    if (bkg) {
      bkg.paymentStatus = decision;
      bkg.bookingStatus = decision === 'approved' ? 'confirmed' : 'pending_payment';
      bkg.updatedAt = now;
    }
    const tkt = store.tickets.find((t) => t.bookingId === pay.bookingId);
    if (tkt) {
      tkt.status = decision === 'approved' ? 'active' : 'pending';
      tkt.updatedAt = now;
    }
    saveStore(store);
    res.json({ payment: pay });
  });

  app.patch('/api/portal/admin/members/:uid', requireAuth, requireAnyAdmin, (req, res) => {
    const m = store.members.find((x) => x.uid === req.params.uid);
    if (!m) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }
    const { accountStatus } = req.body || {};
    if (accountStatus === 'active' || accountStatus === 'pending' || accountStatus === 'suspended') {
      m.accountStatus = accountStatus;
      m.updatedAt = new Date().toISOString();
      saveStore(store);
    }
    res.json({ member: sanitizeMemberPublic(m) });
  });

  app.post('/api/portal/admin/events', requireAuth, requireAnyAdmin, (req: AuthedRequest, res) => {
    const body = req.body || {};
    const id = `evt_${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();
    const categories = (body.categories || []).map((c: any, idx: number) => ({
      id: `cat_${idx + 1}_${Date.now()}`,
      eventId: id,
      name: String(c.name || 'General Pass').slice(0, 80),
      description: String(c.description || '').slice(0, 300),
      price: Number(c.price || 0),
      capacity: Number(c.capacity || 50),
      bookedCount: 0,
    }));
    const totalSeats = categories.reduce((s: number, c: any) => s + c.capacity, 0) || 100;
    const basePrice = categories.length ? Math.min(...categories.map((c: any) => c.price)) : 0;

    const ev = {
      id,
      title: String(body.title || '').trim().slice(0, 160),
      titleBn: String(body.titleBn || body.title || '').trim().slice(0, 160),
      description: String(body.description || '').trim().slice(0, 2000),
      descriptionBn: String(body.descriptionBn || body.description || '').trim().slice(0, 2000),
      venue: String(body.venue || '').trim().slice(0, 160),
      city: String(body.city || 'Kolkata').trim().slice(0, 80),
      eventDate: String(body.eventDate || '2027-03-15'),
      eventTime: String(body.eventTime || '10:00 AM'),
      bookingDeadline: String(body.bookingDeadline || '2027-03-10'),
      imageUrl: String(body.imageUrl || ''),
      basePrice,
      totalSeats,
      bookedSeats: 0,
      isPublished: Boolean(body.isPublished ?? true),
      isDemo: false,
      createdBy: req.authUser!.uid,
      createdAt: now,
      updatedAt: now,
      categories,
    };

    store.events.unshift(ev);
    saveStore(store);
    res.status(201).json({ event: ev });
  });

  app.patch('/api/portal/profile', requireAuth, (req: AuthedRequest, res) => {
    const uid = req.authUser!.uid;
    const { fullName, phone, city, photoUrl } = req.body || {};
    const m = store.members.find((x) => x.uid === uid);
    if (!m) {
      res.status(404).json({ error: 'Member profile not found.' });
      return;
    }
    if (typeof fullName === 'string' && fullName.trim()) m.fullName = fullName.trim().slice(0, 120);
    if (typeof phone === 'string') m.phone = phone.trim().slice(0, 30);
    if (typeof city === 'string' && city.trim()) m.city = city.trim().slice(0, 80);
    if (typeof photoUrl === 'string') m.photoUrl = photoUrl.trim().slice(0, 500);
    m.updatedAt = new Date().toISOString();
    saveStore(store);
    res.json({ profile: sanitizeMemberPublic(m) });
  });

  app.post('/api/portal/bookings/:bookingId/cancel-request', requireAuth, (req: AuthedRequest, res) => {
    const bkg = store.bookings.find((b) => b.id === req.params.bookingId);
    if (!bkg) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (bkg.userId !== req.authUser!.uid) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    bkg.bookingStatus = 'cancellation_requested';
    bkg.cancellationReason = String(req.body?.reason || '').trim().slice(0, 500);
    bkg.updatedAt = new Date().toISOString();
    saveStore(store);
    res.json({ booking: bkg });
  });

  app.patch('/api/portal/payments/:paymentId/utr', requireAuth, (req: AuthedRequest, res) => {
    const pay = store.payments.find((p) => p.id === req.params.paymentId);
    if (!pay) {
      res.status(404).json({ error: 'Payment not found.' });
      return;
    }
    if (pay.userId !== req.authUser!.uid) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    if (pay.status === 'approved') {
      res.status(400).json({ error: 'Approved payments cannot be modified.' });
      return;
    }
    pay.upiTransactionId = String(req.body?.upiTransactionId || '').trim().slice(0, 80);
    pay.method = 'upi';
    pay.status = 'pending';
    pay.updatedAt = new Date().toISOString();
    saveStore(store);
    res.json({ payment: pay });
  });

  app.patch('/api/portal/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
    const n = store.notifications.find((x) => x.id === req.params.id && x.userId === req.authUser!.uid);
    if (n) {
      n.isRead = true;
      saveStore(store);
    }
    res.json({ ok: true });
  });

  app.patch('/api/portal/admin/events/:eventId', requireAuth, requireAnyAdmin, (req, res) => {
    const ev = store.events.find((e) => e.id === req.params.eventId);
    if (!ev) {
      res.status(404).json({ error: 'Event not found.' });
      return;
    }
    if (typeof req.body?.isPublished === 'boolean') {
      ev.isPublished = req.body.isPublished;
      ev.updatedAt = new Date().toISOString();
      saveStore(store);
    }
    res.json({ event: ev });
  });

  app.delete('/api/portal/admin/events/:eventId', requireAuth, requireAnyAdmin, (req, res) => {
    const idx = store.events.findIndex((e) => e.id === req.params.eventId);
    if (idx === -1) {
      res.status(404).json({ error: 'Event not found.' });
      return;
    }
    store.events.splice(idx, 1);
    saveStore(store);
    res.json({ ok: true });
  });

  app.post('/api/portal/admin/bookings/:bookingId/cancel', requireAuth, requireAnyAdmin, (req, res) => {
    const bkg = store.bookings.find((b) => b.id === req.params.bookingId);
    if (!bkg) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (bkg.bookingStatus !== 'cancelled') {
      bkg.bookingStatus = 'cancelled';
      bkg.updatedAt = new Date().toISOString();
      const ev = store.events.find((e) => e.id === bkg.eventId);
      if (ev) {
        ev.bookedSeats = Math.max(0, Number(ev.bookedSeats || 0) - Number(bkg.quantity || 1));
        const cat = (ev.categories || []).find((c: any) => c.id === bkg.categoryId);
        if (cat) {
          cat.bookedCount = Math.max(0, Number(cat.bookedCount || 0) - Number(bkg.quantity || 1));
        }
      }
      const tkt = store.tickets.find((t) => t.bookingId === bkg.id);
      if (tkt) {
        tkt.status = 'cancelled';
        tkt.updatedAt = new Date().toISOString();
      }
      saveStore(store);
    }
    res.json({ booking: bkg });
  });

  app.post('/api/portal/admin/qualifications', requireAuth, requireAnyAdmin, (req: AuthedRequest, res) => {
    const body = req.body || {};
    const userId = String(body.userId || '').trim();
    const month = String(body.month || '').trim();
    if (!userId || !month) {
      res.status(400).json({ error: 'Member and month are required.' });
      return;
    }
    const id = `${userId}_${month}`;
    const now = new Date().toISOString();
    const record = {
      id,
      userId,
      memberName: String(body.memberName || 'Member').slice(0, 120),
      memberIdCode: String(body.memberIdCode || '').slice(0, 40),
      month,
      currentQualification: String(body.currentQualification || 'Member').slice(0, 80),
      nextQualification: String(body.nextQualification || 'Senior Consultant').slice(0, 80),
      personalVolume: Number(body.personalVolume || 0),
      qualifyingVolume: Number(body.qualifyingVolume || 0),
      downlineVolume: Number(body.downlineVolume || 0),
      downlineAuthorized: Boolean(body.downlineAuthorized),
      targetVolume: Math.max(1, Number(body.targetVolume || 1000)),
      verificationStatus: body.verificationStatus === 'verified' ? 'verified' : 'manually_entered',
      verifiedBy: req.authUser!.uid,
      notes: String(body.notes || '').slice(0, 500),
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    };
    const existingIdx = store.qualificationRecords.findIndex((q) => q.id === id);
    if (existingIdx >= 0) {
      store.qualificationRecords[existingIdx] = record;
    } else {
      store.qualificationRecords.push(record);
    }
    const m = store.members.find((x) => x.uid === userId);
    if (m) {
      m.currentQualification = record.currentQualification;
      m.nextQualification = record.nextQualification;
      m.updatedAt = now;
    }
    saveStore(store);
    res.json({ record });
  });

  app.post('/api/portal/admin/qualification-rules', requireAuth, requireAnyAdmin, (req: AuthedRequest, res) => {
    const body = req.body || {};
    const now = new Date().toISOString();
    const rule = {
      id: `rule_${crypto.randomBytes(5).toString('hex')}`,
      levelName: String(body.levelName || '').trim().slice(0, 80),
      levelNameBn: String(body.levelNameBn || body.levelName || '').trim().slice(0, 80),
      rankOrder: Number(body.rankOrder || store.qualificationRules.length + 1),
      requiredVolume: Number(body.requiredVolume || 0),
      timeframeLabel: String(body.timeframeLabel || '').trim().slice(0, 80),
      requirementsSummary: String(body.requirementsSummary || '').trim().slice(0, 500),
      requirementsSummaryBn: String(body.requirementsSummaryBn || body.requirementsSummary || '').trim().slice(0, 500),
      isDemo: false,
      updatedBy: req.authUser!.uid,
      createdAt: now,
      updatedAt: now,
    };
    store.qualificationRules.push(rule);
    saveStore(store);
    res.status(201).json({ rule });
  });

  app.patch('/api/portal/admin/support/:ticketId', requireAuth, requireAnyAdmin, (req, res) => {
    const tk = store.supportTickets.find((s) => s.id === req.params.ticketId);
    if (!tk) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    if (typeof req.body?.status === 'string') tk.status = req.body.status;
    if (typeof req.body?.assignedTo === 'string') tk.assignedTo = req.body.assignedTo.trim().slice(0, 80);
    tk.updatedAt = new Date().toISOString();
    saveStore(store);
    res.json({ ticket: tk });
  });

  app.post('/api/portal/admin/announcements', requireAuth, requireAnyAdmin, (req: AuthedRequest, res) => {
    const body = req.body || {};
    const now = new Date().toISOString();
    const ann = {
      id: `ann_${crypto.randomBytes(5).toString('hex')}`,
      title: String(body.title || '').trim().slice(0, 160),
      titleBn: String(body.titleBn || body.title || '').trim().slice(0, 160),
      body: String(body.body || '').trim().slice(0, 1000),
      bodyBn: String(body.bodyBn || body.body || '').trim().slice(0, 1000),
      priority: body.priority === 'important' ? 'important' : 'normal',
      isPublished: true,
      isDemo: false,
      createdBy: req.authUser!.uid,
      createdAt: now,
      updatedAt: now,
    };
    store.announcements.unshift(ann);
    saveStore(store);
    res.status(201).json({ announcement: ann });
  });

  app.delete('/api/portal/admin/announcements/:id', requireAuth, requireAnyAdmin, (req, res) => {
    const idx = store.announcements.findIndex((a) => a.id === req.params.id);
    if (idx >= 0) {
      store.announcements.splice(idx, 1);
      saveStore(store);
    }
    res.json({ ok: true });
  });

  // --------------------------------------------------------------------------
  // VITE MIDDLEWARE (DEV) OR STATIC DIST (PROD)
  // --------------------------------------------------------------------------

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Herbalife Connect server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
