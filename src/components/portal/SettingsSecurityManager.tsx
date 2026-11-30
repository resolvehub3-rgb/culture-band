import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Award, CheckCircle2, Lock, Settings, Shield } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { notifyPublicContentSync, useOrganization } from '../../contexts/OrganizationContext';
import { getSupabaseClient } from '../../lib/supabase';
import { EmptyState } from '../ui/EmptyState';
import { StatusText } from '../ui/StatusText';

export const SettingsSecurityManager: React.FC<{
  mode: 'settings' | 'roles' | 'audit' | 'security';
}> = ({ mode }) => {
  const { organizationId } = useAuth();
  const { settings, systemStatus, founders, refreshPublicData } = useOrganization();
  const location = useLocation();
  const foundersPath = location.pathname.startsWith('/admin')
    ? '/admin/founders'
    : '/super-admin/founders';

  const [heroHeadline, setHeroHeadline] = useState(settings?.hero_headline || '');
  const [heroSubheadline, setHeroSubheadline] = useState(settings?.hero_subheadline || '');
  const [aboutHistory, setAboutHistory] = useState(settings?.about_history || '');
  const [mission, setMission] = useState(settings?.mission || '');
  const [vision, setVision] = useState(settings?.vision || '');
  const [valuesText, setValuesText] = useState(settings?.values_text || '');
  const [contactPhone, setContactPhone] = useState(settings?.contact_phone || '');
  const [contactEmail, setContactEmail] = useState(settings?.contact_email || '');
  const [city, setCity] = useState(settings?.city || '');
  const [leadDays, setLeadDays] = useState(String(settings?.booking_lead_days ?? 3));
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [rolesList, setRolesList] = useState<Array<{ id: string; name: string; slug: string; description: string }>>([]);
  const [permsList, setPermsList] = useState<Array<{ id: string; code: string; module: string; description: string }>>([]);
  const [auditLogs, setAuditLogs] = useState<Array<{ id: string; action: string; entity_type: string; created_at: string; details: Record<string, unknown> }>>([]);

  const loadAux = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) return;

    if (mode === 'roles') {
      const [rRes, pRes] = await Promise.all([
        supabase.from('roles').select('*').eq('organization_id', organizationId),
        supabase.from('permissions').select('*').order('module'),
      ]);
      setRolesList(rRes.data || []);
      setPermsList(pRes.data || []);
    } else if (mode === 'audit') {
      const { data } = await supabase
        .from('audit_logs')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(50);
      setAuditLogs(data || []);
    }
  }, [organizationId, mode]);

  useEffect(() => {
    loadAux();
  }, [loadAux]);

  useEffect(() => {
    if (!settings) return;
    setHeroHeadline(settings.hero_headline || '');
    setHeroSubheadline(settings.hero_subheadline || '');
    setAboutHistory(settings.about_history || '');
    setMission(settings.mission || '');
    setVision(settings.vision || '');
    setValuesText(settings.values_text || '');
    setContactPhone(settings.contact_phone || '');
    setContactEmail(settings.contact_email || '');
    setCity(settings.city || '');
    setLeadDays(String(settings.booking_lead_days ?? 3));
  }, [settings]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) return;
    setSavedMsg(null);
    await supabase
      .from('organization_settings')
      .update({
        hero_headline: heroHeadline.trim() || null,
        hero_subheadline: heroSubheadline.trim() || null,
        about_history: aboutHistory.trim() || null,
        mission: mission.trim() || null,
        vision: vision.trim() || null,
        values_text: valuesText.trim() || null,
        contact_phone: contactPhone.trim() || null,
        contact_email: contactEmail.trim() || null,
        city: city.trim() || null,
        booking_lead_days: Math.max(0, Number(leadDays) || 0),
        updated_at: new Date().toISOString(),
      })
      .eq('organization_id', organizationId);

    await refreshPublicData();
    notifyPublicContentSync();
    setSavedMsg('Organization settings saved to Supabase.');
  };

  if (mode === 'roles') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Roles & Permissions Matrix</h1>
          <p className="text-xs text-slate-500">
            Enforced server-side and via PostgreSQL Row Level Security policies.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {rolesList.map((r) => (
            <div key={r.id} className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-base font-bold text-[#006D77]">{r.name}</p>
              <p className="text-xs font-mono text-slate-400">{r.slug}</p>
              <p className="mt-2 text-xs text-slate-600">{r.description}</p>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 bg-[#F1F8F7] px-5 py-3 text-xs font-bold text-slate-700">
            Granular System Permissions ({permsList.length})
          </div>
          <div className="divide-y divide-slate-100">
            {permsList.map((p) => (
              <div key={p.id} className="flex items-center justify-between px-5 py-3 text-xs">
                <div>
                  <span className="font-mono font-bold text-[#006D77]">{p.code}</span>
                  <span className="mx-2 text-slate-300">·</span>
                  <span className="text-slate-600">{p.description}</span>
                </div>
                <span className="text-slate-400">{p.module}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'audit') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Security Audit Logs</h1>
          <p className="text-xs text-slate-500">Immutable record of administrative and financial actions.</p>
        </div>
        {auditLogs.length === 0 ? (
          <EmptyState
            icon={Shield}
            title="No audit events logged yet"
            description="Sensitive account provisioning, booking decisions, and knowledge base uploads are logged automatically."
          />
        ) : (
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {auditLogs.map((log) => (
              <div key={log.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                <div>
                  <p className="font-mono font-bold text-[#006D77]">{log.action}</p>
                  <p className="mt-0.5 text-slate-600">
                    Entity: {log.entity_type} · {JSON.stringify(log.details)}
                  </p>
                </div>
                <span className="tabular-nums text-slate-400">
                  {new Date(log.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (mode === 'security') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Security & Integration Health</h1>
          <p className="text-xs text-slate-500">
            Live verification of server-side credentials, Row Level Security, and external gateway status.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">Supabase Auth & RLS</span>
              <StatusText status={systemStatus?.supabaseAdminConfigured ? 'active' : 'failed'} />
            </div>
            <p className="text-xs text-slate-600">
              Row Level Security enforced across all organization tables. Service-role key isolated strictly on server.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">Moolre Payment Gateway</span>
              <StatusText status={systemStatus?.moolreConfigured ? 'active' : 'pending'} />
            </div>
            <p className="text-xs text-slate-600">
              {systemStatus?.moolreConfigured
                ? 'Configured with HMAC webhook verification.'
                : `Missing env vars: ${systemStatus?.moolreMissing.join(', ')}`}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">SasuSync SMS Gateway</span>
              <StatusText status={systemStatus?.sasuSyncConfigured ? 'active' : 'pending'} />
            </div>
            <p className="text-xs text-slate-600">
              {systemStatus?.sasuSyncConfigured
                ? 'Configured for customer and admin SMS notifications.'
                : `Missing env vars: ${systemStatus?.sasuSyncMissing.join(', ')}`}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">Gemini AI Concierge</span>
              <StatusText status={systemStatus?.geminiConfigured ? 'active' : 'pending'} />
            </div>
            <p className="text-xs text-slate-600">
              Server-side @google/genai grounded strictly in knowledge_chunks and published services.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-[#F1F8F7] p-5 flex items-start gap-3">
          <Lock className="h-5 w-5 text-[#006D77] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-xs text-slate-700 space-y-1">
            <p className="font-bold text-slate-900">Multi-Factor Authentication (MFA)</p>
            <p>
              Enable TOTP Multi-Factor Authentication in your Supabase Auth project settings for the single designated Super Admin account to enforce hardware/app authenticator verification on sign-in.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Organization Settings</h1>
        <p className="text-xs text-slate-500">
          Updates here immediately reflect on the public website and booking validation rules.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-slate-200 bg-[#F1F8F7]/75 p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#006D77]/20 bg-white text-[#006D77]">
            <Award className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">
              Founders &amp; Cultural Pioneers ({founders.length})
            </p>
            <p className="text-xs text-slate-600">
              Add founder names, portrait photography, titles, and biographies displayed live on /about.
            </p>
          </div>
        </div>
        <Link
          to={foundersPath}
          className="inline-flex items-center justify-center rounded-lg bg-[#006D77] px-4 py-2 text-xs font-bold text-white hover:bg-[#005861] whitespace-nowrap shrink-0 transition-colors"
        >
          Manage Founders
        </Link>
      </div>

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-[#00B894]/40 bg-[#F1F8F7] px-4 py-3 text-xs font-semibold text-[#006D77]">
          <CheckCircle2 className="h-4 w-4 text-[#00B894]" aria-hidden="true" />
          {savedMsg}
        </div>
      )}

      <form onSubmit={handleSaveSettings} className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="st-hero" className="block text-xs font-semibold text-slate-700">
              Public Hero Headline
            </label>
            <input
              id="st-hero"
              type="text"
              value={heroHeadline}
              onChange={(e) => setHeroHeadline(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="st-sub" className="block text-xs font-semibold text-slate-700">
              Public Hero Subheadline
            </label>
            <textarea
              id="st-sub"
              rows={2}
              value={heroSubheadline}
              onChange={(e) => setHeroSubheadline(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="st-hist" className="block text-xs font-semibold text-slate-700">
              Organization History
            </label>
            <textarea
              id="st-hist"
              rows={3}
              value={aboutHistory}
              onChange={(e) => setAboutHistory(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="st-mission" className="block text-xs font-semibold text-slate-700">
              Mission
            </label>
            <textarea
              id="st-mission"
              rows={3}
              value={mission}
              onChange={(e) => setMission(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="st-vision" className="block text-xs font-semibold text-slate-700">
              Vision
            </label>
            <textarea
              id="st-vision"
              rows={3}
              value={vision}
              onChange={(e) => setVision(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="st-values" className="block text-xs font-semibold text-slate-700">
              Core Values
            </label>
            <textarea
              id="st-values"
              rows={2}
              value={valuesText}
              onChange={(e) => setValuesText(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="st-phone" className="block text-xs font-semibold text-slate-700">
              Official Contact Phone
            </label>
            <input
              id="st-phone"
              type="tel"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="st-email" className="block text-xs font-semibold text-slate-700">
              Official Contact Email
            </label>
            <input
              id="st-email"
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="st-city" className="block text-xs font-semibold text-slate-700">
              City / Town
            </label>
            <input
              id="st-city"
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="st-lead" className="block text-xs font-semibold text-slate-700">
              Minimum Booking Notice (Days)
            </label>
            <input
              id="st-lead"
              type="number"
              min={0}
              value={leadDays}
              onChange={(e) => setLeadDays(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
            />
          </div>
        </div>

        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-lg bg-[#006D77] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#005861]"
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
          Save Settings
        </button>
      </form>
    </div>
  );
};
