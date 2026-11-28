import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';

interface ProtectedRouteProps {
  allowedRoles: string[];
  loginPath: string;
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  allowedRoles,
  loginPath,
  children,
}) => {
  const { session, loading, roles } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F1F8F7]">
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-4 text-sm font-semibold text-[#006D77]">
          Verifying session and permissions...
        </div>
      </div>
    );
  }

  if (!session) {
    return <Navigate to={loginPath} replace />;
  }

  const authorized =
    roles.includes('super_admin') || allowedRoles.some((r) => roles.includes(r));

  if (!authorized) {
    return <Navigate to={loginPath} replace />;
  }

  return <>{children}</>;
};
