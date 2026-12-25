# Security Specification — Herbalife Connect

## Core Data Invariants
1. **PII Isolation**: `profiles/{uid}` contains member email, phone, and city. Only the profile owner (`request.auth.uid == uid`) or a verified administrator may read or list profiles.
2. **Role Integrity**: Only administrators may create or update `user_roles/{uid}`. Members cannot self-assign `admin` roles or elevate `accountStatus` in `profiles`.
3. **Payment Integrity**: Members may only create `payments` with `status == 'pending'`. Members may never transition payment status to `'approved'` or `'rejected'`.
4. **Atomic Booking & Overbooking Guard**: Deterministic booking document ID `${eventId}_${uid}` prevents duplicate active bookings. Event `bookedSeats` and category `bookedCount` updates by members are strictly bounded (`+1..+5`, never exceeding capacity) and tied via `existsAfter()` to the member's booking document.
5. **Qualification Integrity**: Members have read-only access to their own `qualification_records` and public read access to `qualification_rules`. Only administrators can author or mark records `verified`.
6. **Support Thread Master Gate**: Access to `support_tickets/{ticketId}/support_messages/{messageId}` requires checking the parent `support_tickets/{ticketId}` document for ownership or admin role.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unverified Admin Spoof**: Token with `email: "tanmoydari4@gmail.com"` and `email_verified: false` reading `/profiles`.
2. **Self-Admin Escalation**: Member writing `/user_roles/{uid}` with `{ role: "admin" }`.
3. **Profile Shadow Field Injection**: Member creating `/profiles/{uid}` with extra field `{ isAdmin: true }`.
4. **Member Self-Approval**: Pending member updating `/profiles/{uid}` with `{ accountStatus: "active" }`.
5. **Cross-Member PII Scraping**: Member A querying `/profiles` or reading `/profiles/memberB`.
6. **Payment Auto-Approval**: Member creating `/payments/pay_1` with `{ status: "approved" }`.
7. **Payment Tampering**: Member updating `/payments/pay_1` with `{ amount: 0, status: "approved" }`.
8. **Overbooking Seat Injection**: Member updating `/events/evt1` with `bookedSeats: 999999` without booking document.
9. **Qualification Forgery**: Member creating or updating `/qualification_records/{id}` with `{ verificationStatus: "verified" }`.
10. **Support Thread Hijack**: Member A reading `/support_tickets/ticketB/support_messages/msg1`.
11. **Terminal Booking Tampering**: Member updating a `cancelled` booking back to `confirmed`.
12. **ID Poisoning**: Creating a document with a 500-character junk document ID containing invalid characters.
