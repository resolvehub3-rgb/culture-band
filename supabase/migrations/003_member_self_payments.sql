-- ==============================================================================
-- Efadzinam Borborbor Band ("Amenuveve") — Member Self-Service Dues & Contributions
-- Migration 003: Allow member Moolre payments for dues/contributions + personal RLS
-- ==============================================================================

-- 1. Extend payments table so Moolre payments can settle member dues/contributions as well as bookings
ALTER TABLE payments ALTER COLUMN booking_id DROP NOT NULL;

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS member_id UUID REFERENCES members(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS payment_purpose TEXT NOT NULL DEFAULT 'booking',
  ADD COLUMN IF NOT EXISTS purpose_label TEXT,
  ADD COLUMN IF NOT EXISTS contribution_type TEXT,
  ADD COLUMN IF NOT EXISTS initiated_by UUID REFERENCES profiles(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'payments_payment_purpose_check'
  ) THEN
    ALTER TABLE payments
      ADD CONSTRAINT payments_payment_purpose_check
      CHECK (payment_purpose IN ('booking', 'dues', 'contribution'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_payments_member_id ON payments(member_id);
CREATE INDEX IF NOT EXISTS idx_payments_purpose ON payments(payment_purpose);

-- 2. Allow members to read strictly their OWN contributions & Moolre payment attempts
DROP POLICY IF EXISTS "Contributions read self or finance authorized" ON contributions;
CREATE POLICY "Contributions read self or finance authorized" ON contributions
  FOR SELECT
  USING (
    (member_id IS NOT NULL AND EXISTS (SELECT 1 FROM members m WHERE m.id = member_id AND m.user_id = auth.uid()))
    OR (organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_permission('finance.view')))
  );

DROP POLICY IF EXISTS "Payments read own or finance authorized" ON payments;
CREATE POLICY "Payments read own or finance authorized" ON payments
  FOR SELECT
  USING (
    (member_id IS NOT NULL AND EXISTS (SELECT 1 FROM members m WHERE m.id = member_id AND m.user_id = auth.uid()))
    OR (organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_permission('finance.view')))
  );

-- 3. Ensure Supabase Realtime broadcasts member dues, contributions, and payment confirmations
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE dues;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE contributions;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE payments;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
