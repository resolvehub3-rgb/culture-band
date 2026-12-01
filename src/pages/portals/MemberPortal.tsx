import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Wallet } from 'lucide-react';
import { PortalShell, type NavItem } from '../../components/ui/PortalShell';
import { MemberDuesContributions } from '../../components/portal/MemberDuesContributions';

const NAV_ITEMS: NavItem[] = [
  { to: '/member/dues', label: 'Dues & Contributions', icon: Wallet },
];

export const MemberPortal: React.FC = () => {
  return (
    <PortalShell
      portalTitle="Member Portal"
      portalSubtitle="Dues & Contributions"
      navItems={NAV_ITEMS}
      hideNotifications
    >
      <Routes>
        <Route path="dues" element={<MemberDuesContributions />} />
        <Route path="*" element={<Navigate to="/member/dues" replace />} />
      </Routes>
    </PortalShell>
  );
};
