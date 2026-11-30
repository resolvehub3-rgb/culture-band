import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  Lock,
  Music,
  Settings,
  ShieldCheck,
  UserCog,
  Users,
  Wallet,
} from 'lucide-react';
import { PortalShell, type NavItem } from '../../components/ui/PortalShell';
import { DashboardOverview } from '../../components/portal/DashboardOverview';
import { AccountsMembersManager } from '../../components/portal/AccountsMembersManager';
import { DepartmentsManager } from '../../components/portal/DepartmentsManager';
import { ServicesManager } from '../../components/portal/ServicesManager';
import { GalleryManager } from '../../components/portal/GalleryManager';
import { FoundersManager } from '../../components/portal/FoundersManager';
import { BookingsManager } from '../../components/portal/BookingsManager';
import { FinanceManager } from '../../components/portal/FinanceManager';
import { KnowledgeBaseManager } from '../../components/portal/KnowledgeBaseManager';
import { ContentCommunicationManager } from '../../components/portal/ContentCommunicationManager';
import { SettingsSecurityManager } from '../../components/portal/SettingsSecurityManager';
import { ReportsAnalyticsView } from '../../components/portal/ReportsAnalyticsView';

const NAV_ITEMS: NavItem[] = [
  { to: '/super-admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/super-admin/accounts', label: 'Accounts', icon: UserCog },
  { to: '/super-admin/executives', label: 'Executives', icon: ShieldCheck },
  { to: '/super-admin/departments', label: 'Departments', icon: Building2 },
  { to: '/super-admin/members', label: 'Members', icon: Users },
  { to: '/super-admin/bookings', label: 'Bookings', icon: Calendar },
  { to: '/super-admin/services', label: 'Services', icon: Music },
  { to: '/super-admin/gallery', label: 'Gallery & Media', icon: ImageIcon },
  { to: '/super-admin/founders', label: 'Founders', icon: Award },
  { to: '/super-admin/finance', label: 'Finance', icon: Wallet },
  { to: '/super-admin/knowledge-base', label: 'AI Knowledge Base', icon: BookOpen },
  { to: '/super-admin/notifications', label: 'Notifications & SMS', icon: Bell },
  { to: '/super-admin/reports', label: 'Reports', icon: BarChart3 },
  { to: '/super-admin/roles', label: 'Roles', icon: KeyRound },
  { to: '/super-admin/permissions', label: 'Permissions', icon: KeyRound },
  { to: '/super-admin/audit-logs', label: 'Audit Logs', icon: Activity },
  { to: '/super-admin/security', label: 'Security', icon: Lock },
  { to: '/super-admin/settings', label: 'Settings', icon: Settings },
];

export const SuperAdminPortal: React.FC = () => {
  return (
    <PortalShell
      portalTitle="Super Admin Portal"
      portalSubtitle="Root System Authority"
      navItems={NAV_ITEMS}
    >
      <Routes>
        <Route index element={<Navigate to="/super-admin/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardOverview portalMode="super_admin" />} />
        <Route path="accounts" element={<AccountsMembersManager filterRole="all" canCreate />} />
        <Route path="executives" element={<AccountsMembersManager filterRole="executive" canCreate />} />
        <Route path="departments" element={<DepartmentsManager />} />
        <Route path="members" element={<AccountsMembersManager filterRole="ordinary_member" canCreate />} />
        <Route path="roles" element={<SettingsSecurityManager mode="roles" />} />
        <Route path="permissions" element={<SettingsSecurityManager mode="roles" />} />
        <Route path="bookings" element={<BookingsManager />} />
        <Route path="services" element={<ServicesManager />} />
        <Route path="gallery" element={<GalleryManager />} />
        <Route path="founders" element={<FoundersManager />} />
        <Route path="finance" element={<FinanceManager />} />
        <Route path="knowledge-base" element={<KnowledgeBaseManager />} />
        <Route path="notifications" element={<ContentCommunicationManager mode="sms" />} />
        <Route path="reports" element={<ReportsAnalyticsView />} />
        <Route path="settings" element={<SettingsSecurityManager mode="settings" />} />
        <Route path="audit-logs" element={<SettingsSecurityManager mode="audit" />} />
        <Route path="security" element={<SettingsSecurityManager mode="security" />} />
        <Route path="*" element={<Navigate to="/super-admin/dashboard" replace />} />
      </Routes>
    </PortalShell>
  );
};
