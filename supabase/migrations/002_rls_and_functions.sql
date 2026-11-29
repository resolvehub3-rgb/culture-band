-- ============================================================================
-- Efadzinam Borborbor Band ("Amenuveve")
-- Migration 002: Row Level Security (RLS), RBAC Helpers, Storage & Realtime
-- ============================================================================

-- Helper Functions (SECURITY DEFINER for clean, non-recursive RLS evaluation)
CREATE OR REPLACE FUNCTION public.current_org_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT organization_id FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.has_role(target_role TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.user_id = auth.uid()
      AND p.status = 'active'
      AND r.slug = target_role
  );
$$;

CREATE OR REPLACE FUNCTION public.has_permission(target_perm TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.has_role('super_admin')
    OR EXISTS (
      SELECT 1
      FROM public.user_roles ur
      JOIN public.role_permissions rp ON rp.role_id = ur.role_id
      JOIN public.permissions perm ON perm.id = rp.permission_id
      JOIN public.profiles p ON p.id = ur.user_id
      WHERE ur.user_id = auth.uid()
        AND p.status = 'active'
        AND perm.code = target_perm
    )
    OR EXISTS (
      SELECT 1
      FROM public.executive_positions ep
      JOIN public.profiles p ON p.id = ep.user_id
      WHERE ep.user_id = auth.uid()
        AND ep.is_active = TRUE
        AND p.status = 'active'
        AND ep.custom_permissions ? target_perm
    );
$$;

CREATE OR REPLACE FUNCTION public.is_department_head_of(dept_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.departments d
    WHERE d.id = dept_id AND d.head_user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_member_of_department(dept_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.department_members dm
    WHERE dm.department_id = dept_id AND dm.user_id = auth.uid()
  );
$$;

-- One-time safe claiming of the single designated Super Admin seat for mr.eli@gmail.com
CREATE OR REPLACE FUNCTION public.claim_designated_super_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT;
  v_name TEXT;
  v_org_id UUID;
  v_role_id UUID;
  v_existing_count INTEGER;
BEGIN
  IF v_uid IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT
    lower(trim(email)),
    COALESCE(NULLIF(trim(raw_user_meta_data->>'full_name'), ''), 'Super Admin')
  INTO v_email, v_name
  FROM auth.users
  WHERE id = v_uid;

  IF v_email IS DISTINCT FROM 'mr.eli@gmail.com' THEN
    RETURN FALSE;
  END IF;

  SELECT id INTO v_org_id FROM public.organizations WHERE slug = 'amenuveve' LIMIT 1;
  IF v_org_id IS NULL THEN
    SELECT id INTO v_org_id FROM public.organizations LIMIT 1;
  END IF;
  IF v_org_id IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT id INTO v_role_id
  FROM public.roles
  WHERE organization_id = v_org_id AND slug = 'super_admin'
  LIMIT 1;
  IF v_role_id IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT COUNT(*) INTO v_existing_count FROM public.user_roles WHERE role_id = v_role_id;
  IF v_existing_count > 0 THEN
    IF EXISTS (SELECT 1 FROM public.user_roles WHERE role_id = v_role_id AND user_id = v_uid) THEN
      INSERT INTO public.profiles (id, organization_id, full_name, email, status)
      VALUES (v_uid, v_org_id, v_name, v_email, 'active')
      ON CONFLICT (id) DO UPDATE SET status = 'active', email = EXCLUDED.email;
      RETURN TRUE;
    END IF;
    RETURN FALSE;
  END IF;

  INSERT INTO public.profiles (id, organization_id, full_name, email, status)
  VALUES (v_uid, v_org_id, v_name, v_email, 'active')
  ON CONFLICT (id) DO UPDATE SET status = 'active', email = EXCLUDED.email;

  INSERT INTO public.user_roles (organization_id, user_id, role_id, assigned_by)
  VALUES (v_org_id, v_uid, v_role_id, v_uid)
  ON CONFLICT (user_id, role_id) DO NOTHING;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_designated_super_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_designated_super_admin() TO authenticated;

-- Enable RLS on ALL tables
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE integration_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE executive_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE department_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE membership_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE members ENABLE ROW LEVEL SECURITY;
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE rehearsals ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE booking_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE booking_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE financial_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE contributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE dues ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE sms_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Public Read Policies (Strictly published/non-sensitive content only)
DROP POLICY IF EXISTS "Public read organizations" ON organizations;
CREATE POLICY "Public read organizations" ON organizations FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "Public read organization settings" ON organization_settings;
CREATE POLICY "Public read organization settings" ON organization_settings FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "Public read published services" ON services;
CREATE POLICY "Public read published services" ON services FOR SELECT USING (status = 'published' OR organization_id = public.current_org_id());

DROP POLICY IF EXISTS "Public read active service packages" ON service_packages;
CREATE POLICY "Public read active service packages" ON service_packages FOR SELECT USING (
  is_active = TRUE AND EXISTS (SELECT 1 FROM services s WHERE s.id = service_id AND s.status = 'published')
  OR organization_id = public.current_org_id()
);

DROP POLICY IF EXISTS "Public read published departments" ON departments;
CREATE POLICY "Public read published departments" ON departments FOR SELECT USING (is_public = TRUE AND status = 'active' OR organization_id = public.current_org_id());

DROP POLICY IF EXISTS "Public read published events" ON events;
CREATE POLICY "Public read published events" ON events FOR SELECT USING (is_public = TRUE OR organization_id = public.current_org_id());

DROP POLICY IF EXISTS "Public read published media" ON media_assets;
CREATE POLICY "Public read published media" ON media_assets FOR SELECT USING (is_published = TRUE OR organization_id = public.current_org_id());

DROP POLICY IF EXISTS "Public read public documents" ON documents;
CREATE POLICY "Public read public documents" ON documents FOR SELECT USING (access_level = 'public');

DROP POLICY IF EXISTS "Public read public announcements" ON announcements;
CREATE POLICY "Public read public announcements" ON announcements FOR SELECT USING (audience = 'public' OR organization_id = public.current_org_id());

-- Super Admin & Internal Policies
DROP POLICY IF EXISTS "Org settings update super admin" ON organization_settings;
CREATE POLICY "Org settings update super admin" ON organization_settings FOR ALL USING (organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_permission('settings.manage')));

DROP POLICY IF EXISTS "Integration settings super admin" ON integration_settings;
CREATE POLICY "Integration settings super admin" ON integration_settings FOR ALL USING (organization_id = public.current_org_id() AND public.has_role('super_admin'));

DROP POLICY IF EXISTS "Profiles read own or authorized" ON profiles;
CREATE POLICY "Profiles read own or authorized" ON profiles FOR SELECT USING (
  id = auth.uid()
  OR (organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_role('executive') OR public.has_role('department_head')))
);

DROP POLICY IF EXISTS "Profiles update self limited or super admin" ON profiles;
CREATE POLICY "Profiles update self limited or super admin" ON profiles FOR UPDATE USING (
  id = auth.uid() OR (organization_id = public.current_org_id() AND public.has_role('super_admin'))
);

DROP POLICY IF EXISTS "Roles read org" ON roles;
CREATE POLICY "Roles read org" ON roles FOR SELECT USING (organization_id = public.current_org_id());

DROP POLICY IF EXISTS "Roles manage super admin" ON roles;
CREATE POLICY "Roles manage super admin" ON roles FOR ALL USING (organization_id = public.current_org_id() AND public.has_role('super_admin'));

DROP POLICY IF EXISTS "Permissions read all" ON permissions;
CREATE POLICY "Permissions read all" ON permissions FOR SELECT USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Role permissions read org" ON role_permissions;
CREATE POLICY "Role permissions read org" ON role_permissions FOR SELECT USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Role permissions manage super admin" ON role_permissions;
CREATE POLICY "Role permissions manage super admin" ON role_permissions FOR ALL USING (public.has_role('super_admin'));

DROP POLICY IF EXISTS "User roles read self or admin" ON user_roles;
CREATE POLICY "User roles read self or admin" ON user_roles FOR SELECT USING (
  user_id = auth.uid() OR (organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_role('executive')))
);

DROP POLICY IF EXISTS "User roles manage super admin" ON user_roles;
CREATE POLICY "User roles manage super admin" ON user_roles FOR ALL USING (organization_id = public.current_org_id() AND public.has_role('super_admin'));

DROP POLICY IF EXISTS "Executive positions read org" ON executive_positions;
CREATE POLICY "Executive positions read org" ON executive_positions FOR SELECT USING (organization_id = public.current_org_id());

DROP POLICY IF EXISTS "Executive positions manage super admin" ON executive_positions;
CREATE POLICY "Executive positions manage super admin" ON executive_positions FOR ALL USING (organization_id = public.current_org_id() AND public.has_role('super_admin'));

DROP POLICY IF EXISTS "Departments manage super admin" ON departments;
CREATE POLICY "Departments manage super admin" ON departments FOR ALL USING (organization_id = public.current_org_id() AND public.has_role('super_admin'));

DROP POLICY IF EXISTS "Department members read" ON department_members;
CREATE POLICY "Department members read" ON department_members FOR SELECT USING (
  user_id = auth.uid()
  OR (organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_role('executive') OR public.is_department_head_of(department_id)))
);

DROP POLICY IF EXISTS "Department members manage" ON department_members;
CREATE POLICY "Department members manage" ON department_members FOR ALL USING (
  organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.is_department_head_of(department_id))
);

DROP POLICY IF EXISTS "Membership categories read org" ON membership_categories;
CREATE POLICY "Membership categories read org" ON membership_categories FOR SELECT USING (organization_id = public.current_org_id());

DROP POLICY IF EXISTS "Membership categories manage super admin" ON membership_categories;
CREATE POLICY "Membership categories manage super admin" ON membership_categories FOR ALL USING (organization_id = public.current_org_id() AND public.has_role('super_admin'));

DROP POLICY IF EXISTS "Members read self or authorized" ON members;
CREATE POLICY "Members read self or authorized" ON members FOR SELECT USING (
  user_id = auth.uid()
  OR (organization_id = public.current_org_id() AND (
    public.has_role('super_admin')
    OR public.has_role('executive')
    OR (primary_department_id IS NOT NULL AND public.is_department_head_of(primary_department_id))
  ))
);

DROP POLICY IF EXISTS "Members manage super admin" ON members;
CREATE POLICY "Members manage super admin" ON members FOR ALL USING (organization_id = public.current_org_id() AND public.has_role('super_admin'));

DROP POLICY IF EXISTS "Events manage leadership or dept head" ON events;
CREATE POLICY "Events manage leadership or dept head" ON events FOR ALL USING (
  organization_id = public.current_org_id() AND (
    public.has_role('super_admin')
    OR public.has_permission('events.manage')
    OR (department_id IS NOT NULL AND public.is_department_head_of(department_id))
  )
);

DROP POLICY IF EXISTS "Rehearsals read org" ON rehearsals;
CREATE POLICY "Rehearsals read org" ON rehearsals FOR SELECT USING (organization_id = public.current_org_id());

DROP POLICY IF EXISTS "Rehearsals manage" ON rehearsals;
CREATE POLICY "Rehearsals manage" ON rehearsals FOR ALL USING (
  organization_id = public.current_org_id() AND (
    public.has_role('super_admin')
    OR public.has_permission('events.manage')
    OR (department_id IS NOT NULL AND public.is_department_head_of(department_id))
  )
);

DROP POLICY IF EXISTS "Event assignments read org" ON event_assignments;
CREATE POLICY "Event assignments read org" ON event_assignments FOR SELECT USING (organization_id = public.current_org_id());

DROP POLICY IF EXISTS "Event assignments manage" ON event_assignments;
CREATE POLICY "Event assignments manage" ON event_assignments FOR ALL USING (
  organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_permission('events.manage'))
);

DROP POLICY IF EXISTS "Attendance read self or authorized" ON attendance;
CREATE POLICY "Attendance read self or authorized" ON attendance FOR SELECT USING (
  EXISTS (SELECT 1 FROM members m WHERE m.id = member_id AND m.user_id = auth.uid())
  OR (organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_permission('attendance.manage') OR public.has_role('department_head')))
);

DROP POLICY IF EXISTS "Attendance manage authorized" ON attendance;
CREATE POLICY "Attendance manage authorized" ON attendance FOR ALL USING (
  organization_id = public.current_org_id() AND (
    public.has_role('super_admin')
    OR public.has_permission('attendance.manage')
    OR EXISTS (
      SELECT 1 FROM events e WHERE e.id = event_id AND e.department_id IS NOT NULL AND public.is_department_head_of(e.department_id)
    )
  )
);

DROP POLICY IF EXISTS "Services manage admin" ON services;
CREATE POLICY "Services manage admin" ON services FOR ALL USING (
  organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_permission('services.manage'))
);

DROP POLICY IF EXISTS "Service packages manage admin" ON service_packages;
CREATE POLICY "Service packages manage admin" ON service_packages FOR ALL USING (
  organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_permission('services.manage'))
);

-- Bookings, Payments & Financials (Never publicly readable as a list!)
DROP POLICY IF EXISTS "Bookings read authorized" ON bookings;
CREATE POLICY "Bookings read authorized" ON bookings FOR SELECT USING (
  organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_permission('bookings.view') OR public.has_role('executive'))
);

DROP POLICY IF EXISTS "Bookings manage authorized" ON bookings;
CREATE POLICY "Bookings manage authorized" ON bookings FOR UPDATE USING (
  organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_permission('bookings.approve'))
);

DROP POLICY IF EXISTS "Booking items read authorized" ON booking_items;
CREATE POLICY "Booking items read authorized" ON booking_items FOR SELECT USING (
  EXISTS (SELECT 1 FROM bookings b WHERE b.id = booking_id AND b.organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_permission('bookings.view') OR public.has_role('executive')))
);

DROP POLICY IF EXISTS "Booking history read authorized" ON booking_status_history;
CREATE POLICY "Booking history read authorized" ON booking_status_history FOR SELECT USING (
  organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_permission('bookings.view') OR public.has_role('executive'))
);

DROP POLICY IF EXISTS "Payments read finance authorized" ON payments;
CREATE POLICY "Payments read finance authorized" ON payments FOR SELECT USING (
  organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_permission('finance.view'))
);

DROP POLICY IF EXISTS "Refunds manage finance authorized" ON refunds;
CREATE POLICY "Refunds manage finance authorized" ON refunds FOR ALL USING (
  organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_permission('finance.manage'))
);

DROP POLICY IF EXISTS "Financial tx read finance authorized" ON financial_transactions;
CREATE POLICY "Financial tx read finance authorized" ON financial_transactions FOR SELECT USING (
  organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_permission('finance.view'))
);

DROP POLICY IF EXISTS "Financial tx manage finance authorized" ON financial_transactions;
CREATE POLICY "Financial tx manage finance authorized" ON financial_transactions FOR INSERT WITH CHECK (
  organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_permission('finance.manage'))
);

DROP POLICY IF EXISTS "Expenses manage finance authorized" ON expenses;
CREATE POLICY "Expenses manage finance authorized" ON expenses FOR ALL USING (
  organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_permission('finance.manage'))
);

DROP POLICY IF EXISTS "Contributions manage finance authorized" ON contributions;
CREATE POLICY "Contributions manage finance authorized" ON contributions FOR ALL USING (
  organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_permission('finance.manage'))
);

DROP POLICY IF EXISTS "Dues read self or finance authorized" ON dues;
CREATE POLICY "Dues read self or finance authorized" ON dues FOR SELECT USING (
  EXISTS (SELECT 1 FROM members m WHERE m.id = member_id AND m.user_id = auth.uid())
  OR (organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_permission('finance.view')))
);

DROP POLICY IF EXISTS "Dues manage finance authorized" ON dues;
CREATE POLICY "Dues manage finance authorized" ON dues FOR ALL USING (
  organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_permission('finance.manage'))
);

DROP POLICY IF EXISTS "Announcements manage authorized" ON announcements;
CREATE POLICY "Announcements manage authorized" ON announcements FOR ALL USING (
  organization_id = public.current_org_id() AND (
    public.has_role('super_admin')
    OR public.has_permission('announcements.manage')
    OR (department_id IS NOT NULL AND public.is_department_head_of(department_id))
  )
);

DROP POLICY IF EXISTS "Notifications read own" ON notifications;
CREATE POLICY "Notifications read own" ON notifications FOR SELECT USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Notifications update own" ON notifications;
CREATE POLICY "Notifications update own" ON notifications FOR UPDATE USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Documents read by access level" ON documents;
CREATE POLICY "Documents read by access level" ON documents FOR SELECT USING (
  access_level = 'public'
  OR (organization_id = public.current_org_id() AND (
    public.has_role('super_admin')
    OR (access_level = 'members')
    OR (access_level = 'executives' AND public.has_role('executive'))
    OR (access_level = 'department' AND department_id IS NOT NULL AND (public.is_member_of_department(department_id) OR public.is_department_head_of(department_id)))
  ))
);

DROP POLICY IF EXISTS "Documents manage authorized" ON documents;
CREATE POLICY "Documents manage authorized" ON documents FOR ALL USING (
  organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_permission('documents.manage'))
);

DROP POLICY IF EXISTS "Media assets manage authorized" ON media_assets;
CREATE POLICY "Media assets manage authorized" ON media_assets FOR ALL USING (
  organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_permission('media.manage'))
);

DROP POLICY IF EXISTS "Knowledge docs manage super admin" ON knowledge_documents;
CREATE POLICY "Knowledge docs manage super admin" ON knowledge_documents FOR ALL USING (
  organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_permission('knowledge.manage'))
);

DROP POLICY IF EXISTS "Knowledge chunks manage super admin" ON knowledge_chunks;
CREATE POLICY "Knowledge chunks manage super admin" ON knowledge_chunks FOR ALL USING (
  organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_permission('knowledge.manage'))
);

DROP POLICY IF EXISTS "SMS logs read admin" ON sms_logs;
CREATE POLICY "SMS logs read admin" ON sms_logs FOR SELECT USING (
  organization_id = public.current_org_id() AND (public.has_role('super_admin') OR public.has_permission('notifications.manage'))
);

DROP POLICY IF EXISTS "Audit logs read super admin" ON audit_logs;
CREATE POLICY "Audit logs read super admin" ON audit_logs FOR SELECT USING (
  organization_id = public.current_org_id() AND public.has_role('super_admin')
);

-- Storage Buckets
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('member-avatars', 'member-avatars', true),
  ('organization-media', 'organization-media', true),
  ('organization-documents', 'organization-documents', false),
  ('knowledge-files', 'knowledge-files', false)
ON CONFLICT (id) DO NOTHING;

-- Storage Object Policies for Public Media & Service Cover Uploads
DROP POLICY IF EXISTS "Public read organization-media" ON storage.objects;
CREATE POLICY "Public read organization-media"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'organization-media');

DROP POLICY IF EXISTS "Authorized upload organization-media" ON storage.objects;
CREATE POLICY "Authorized upload organization-media"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'organization-media'
    AND (
      public.has_role('super_admin')
      OR public.has_permission('services.manage')
      OR public.has_permission('media.manage')
      OR public.has_permission('settings.manage')
    )
  );

DROP POLICY IF EXISTS "Authorized update organization-media" ON storage.objects;
CREATE POLICY "Authorized update organization-media"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'organization-media'
    AND (
      public.has_role('super_admin')
      OR public.has_permission('services.manage')
      OR public.has_permission('media.manage')
      OR public.has_permission('settings.manage')
    )
  );

DROP POLICY IF EXISTS "Authorized delete organization-media" ON storage.objects;
CREATE POLICY "Authorized delete organization-media"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'organization-media'
    AND (
      public.has_role('super_admin')
      OR public.has_permission('services.manage')
      OR public.has_permission('media.manage')
      OR public.has_permission('settings.manage')
    )
  );

-- Realtime Publication (idempotent)
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'bookings',
    'payments',
    'notifications',
    'announcements',
    'events',
    'attendance',
    'services',
    'service_packages',
    'media_assets',
    'departments',
    'organization_settings',
    'members',
    'financial_transactions'
  ]
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;

-- Seed Core Organization Identity (Efadzinam Borborbor Band - Amenuveve) & System Roles/Permissions
-- NOTE: Zero fake members, bookings, services, or financial records are seeded.
INSERT INTO organizations (name, slug, tagline, logo_url)
VALUES (
  'Efadzinam Borborbor Band',
  'amenuveve',
  'Amenuveve',
  '/assets/aistudio/logo_13648353.jpg'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO organization_settings (organization_id)
SELECT id FROM organizations WHERE slug = 'amenuveve'
ON CONFLICT (organization_id) DO NOTHING;

INSERT INTO integration_settings (organization_id)
SELECT id FROM organizations WHERE slug = 'amenuveve'
ON CONFLICT (organization_id) DO NOTHING;

INSERT INTO permissions (code, module, description) VALUES
  ('accounts.manage', 'Accounts', 'Create, update, and suspend internal accounts'),
  ('roles.manage', 'Security', 'Manage roles and assign permissions'),
  ('departments.manage', 'Departments', 'Create and administer departments'),
  ('members.manage', 'Members', 'Register members and update member records'),
  ('events.manage', 'Events', 'Schedule and update events and rehearsals'),
  ('attendance.manage', 'Attendance', 'Record and review attendance'),
  ('services.manage', 'Services', 'Create, edit, and publish performance services and packages'),
  ('bookings.view', 'Bookings', 'View performance bookings'),
  ('bookings.approve', 'Bookings', 'Approve, reject, and manage performance bookings'),
  ('finance.view', 'Finance', 'View financial statements, revenue, and dues'),
  ('finance.manage', 'Finance', 'Record expenses, dues, contributions, and refunds'),
  ('media.manage', 'Cultural Library', 'Manage cultural heritage media and public gallery'),
  ('documents.manage', 'Documents', 'Upload and manage organizational documents'),
  ('announcements.manage', 'Communication', 'Publish organizational announcements'),
  ('notifications.manage', 'Communication', 'Review SMS and notification logs'),
  ('knowledge.manage', 'AI Concierge', 'Upload and manage AI knowledge base documents'),
  ('reports.view', 'Reports', 'View organizational analytics and reports'),
  ('settings.manage', 'Settings', 'Update organization settings'),
  ('audit.view', 'Security', 'Inspect security audit logs')
ON CONFLICT (code) DO NOTHING;

INSERT INTO roles (organization_id, slug, name, description, is_system)
SELECT id, r.slug, r.name, r.description, TRUE
FROM organizations o,
(VALUES
  ('super_admin', 'Super Admin', 'Single designated technical and organizational administrator'),
  ('executive', 'Executive', 'Organizational leadership with configurable permissions'),
  ('department_head', 'Department Head', 'Leads a specific department with scoped operational permissions'),
  ('ordinary_member', 'Ordinary Member', 'Registered band member with personal portal access')
) AS r(slug, name, description)
WHERE o.slug = 'amenuveve'
ON CONFLICT (organization_id, slug) DO NOTHING;

-- Grant default permissions to Executive and Department Head roles (Super Admin bypasses via has_role)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN (
  'events.manage', 'attendance.manage', 'bookings.view', 'bookings.approve',
  'services.manage', 'media.manage', 'documents.manage', 'announcements.manage', 'reports.view'
)
WHERE r.slug = 'executive'
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN ('events.manage', 'attendance.manage', 'announcements.manage', 'reports.view')
WHERE r.slug = 'department_head'
ON CONFLICT DO NOTHING;
