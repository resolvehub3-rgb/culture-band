export type RoleSlug = 'super_admin' | 'executive' | 'department_head' | 'ordinary_member';

export type BookingStatus =
  | 'Draft'
  | 'Awaiting Payment'
  | 'Pending Admin Review'
  | 'Confirmed'
  | 'Rejected'
  | 'Cancelled'
  | 'In Progress'
  | 'Completed';

export type PaymentStatus =
  | 'Unpaid'
  | 'Pending'
  | 'Paid'
  | 'Failed'
  | 'Reversed'
  | 'Refund Pending'
  | 'Refunded';

export interface Organization {
  id: string;
  name: string;
  slug: string;
  tagline: string | null;
  logo_url: string | null;
}

export interface FounderProfile {
  id: string;
  name: string;
  role_title: string;
  photo_url: string | null;
  storage_path: string | null;
  bio: string | null;
  quote: string | null;
  founded_year: string | null;
  display_order: number;
}

export interface OrganizationSettings {
  id: string;
  organization_id: string;
  hero_headline: string | null;
  hero_subheadline: string | null;
  hero_image_url: string | null;
  about_history: string | null;
  mission: string | null;
  vision: string | null;
  values_text: string | null;
  cultural_identity: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  contact_address: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  social_links: Record<string, unknown>;
  founders?: FounderProfile[] | null;
  booking_lead_days: number;
  booking_policy: string | null;
  cancellation_policy: string | null;
  price_policy: string | null;
  require_customer_email: boolean;
  require_audience_size: boolean;
}

export interface Profile {
  id: string;
  organization_id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  avatar_url: string | null;
  status: 'active' | 'suspended' | 'inactive';
  mfa_enrolled: boolean;
  created_at: string;
}

export interface Department {
  id: string;
  organization_id: string;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  head_user_id: string | null;
  status: 'active' | 'inactive' | 'archived';
  is_public: boolean;
  created_at: string;
}

export interface MemberRecord {
  id: string;
  organization_id: string;
  user_id: string;
  membership_code: string;
  qr_token: string;
  category_id: string | null;
  primary_department_id: string | null;
  date_of_birth: string | null;
  gender: string | null;
  residential_address: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  membership_date: string;
  membership_status: 'active' | 'inactive' | 'suspended' | 'alumni';
  notes: string | null;
  profile?: Profile;
  department?: Department;
}

export interface ServicePackage {
  id: string;
  organization_id: string;
  service_id: string;
  name: string;
  description: string | null;
  price_pesewas: number;
  additional_charge_pesewas: number;
  additional_charge_label: string | null;
  duration_label: string | null;
  inclusions: string[];
  is_active: boolean;
}

export interface ServiceRecord {
  id: string;
  organization_id: string;
  name: string;
  slug: string;
  category: string;
  description: string;
  cover_image_url: string | null;
  base_price_pesewas: number | null;
  duration_label: string | null;
  inclusions: string[];
  requirements: string[];
  booking_restrictions: string | null;
  status: 'draft' | 'published' | 'unpublished' | 'archived';
  packages?: ServicePackage[];
}

export interface BookingRecord {
  id: string;
  organization_id: string;
  booking_reference: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  event_type: string;
  service_id: string;
  package_id: string | null;
  service_name_snapshot: string;
  package_name_snapshot: string | null;
  event_date: string;
  event_time: string;
  venue: string;
  town_city: string;
  expected_audience_size: number | null;
  additional_requests: string | null;
  service_price_pesewas: number;
  additional_charge_pesewas: number;
  total_amount_pesewas: number;
  currency: string;
  payment_status: PaymentStatus;
  booking_status: BookingStatus;
  internal_notes: string | null;
  rejection_reason: string | null;
  source: 'web' | 'ai_concierge';
  submitted_at: string;
}

export interface EventRecord {
  id: string;
  organization_id: string;
  title: string;
  description: string | null;
  event_type: 'event' | 'rehearsal' | 'meeting' | 'performance' | 'training' | 'department_activity';
  event_date: string;
  start_time: string;
  end_time: string | null;
  location: string;
  department_id: string | null;
  booking_id: string | null;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  is_public: boolean;
  cover_image_url: string | null;
}

export interface MediaAsset {
  id: string;
  organization_id: string;
  title: string;
  description: string | null;
  category: string;
  media_type: 'image' | 'video' | 'story' | 'document';
  file_url: string | null;
  storage_path?: string | null;
  story_content: string | null;
  is_published: boolean;
  created_at: string;
}

export interface FinancialTransaction {
  id: string;
  organization_id: string;
  transaction_type: 'booking_revenue' | 'dues' | 'contribution' | 'donation' | 'expense' | 'refund';
  direction: 'inflow' | 'outflow';
  amount_pesewas: number;
  currency: string;
  reference_code: string | null;
  description: string;
  transaction_date: string;
  created_at: string;
}

export interface NotificationRecord {
  id: string;
  title: string;
  message: string;
  category: string;
  link_path: string | null;
  is_read: boolean;
  created_at: string;
}

export interface AnnouncementRecord {
  id: string;
  title: string;
  body: string;
  audience: 'all_members' | 'executives' | 'department' | 'public';
  department_id: string | null;
  is_pinned: boolean;
  published_at: string;
}
