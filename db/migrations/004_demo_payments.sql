-- 004: payments in DEMO MODE. The chat of a job opens only after the student pays (a button, no real money:
-- a sandbox provider is future work). Completing a paid job creates a pending payout for the tutor, and an admin
-- records the transfer. No table changes (payments and tutor_payouts already exist); this only fills in
-- jobs that were COMPLETED before this rule existed, so the admin Payments page shows them as payouts owed.

INSERT INTO payments (request_id, amount, platform_fee, status, provider_ref, created_at, paid_at)
SELECT r.request_id, r.budget, ROUND(r.budget * 0.10, 2), 'paid', 'DEMO-BACKFILL-' || r.request_id,
       COALESCE(ra.responded_at, NOW()), COALESCE(ra.responded_at, NOW())
  FROM help_requests r
  JOIN request_assignments ra ON ra.request_id = r.request_id AND ra.status = 'completed'
 WHERE NOT EXISTS (SELECT 1 FROM payments p WHERE p.request_id = r.request_id AND p.status IN ('pending', 'paid'));

INSERT INTO tutor_payouts (payment_id, tutor_id, amount)
SELECT p.payment_id, ra.tutor_id, p.amount - p.platform_fee
  FROM payments p
  JOIN request_assignments ra ON ra.request_id = p.request_id AND ra.status = 'completed'
 WHERE p.status = 'paid'
   AND NOT EXISTS (SELECT 1 FROM tutor_payouts po WHERE po.payment_id = p.payment_id);
