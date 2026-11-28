/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { OrganizationProvider } from './contexts/OrganizationContext';
import { AuthProvider } from './contexts/AuthContext';
import { OfflineIndicator } from './components/ui/OfflineIndicator';
import { PublicLayout } from './components/public/PublicLayout';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { LandingPage } from './pages/public/LandingPage';
import { AboutPage } from './pages/public/AboutPage';
import { ServicesPage } from './pages/public/ServicesPage';
import { ServiceDetailPage } from './pages/public/ServiceDetailPage';
import {
  CulturalHeritagePage,
  DepartmentsPage,
  EventsPage,
  GalleryPage,
  LegalPage,
} from './pages/public/PublicPagesSecondary';
import { BookPerformancePage } from './pages/public/BookPerformancePage';
import { BookingPaymentPage } from './pages/public/BookingPaymentPage';
import { BookingLookupPage } from './pages/public/BookingLookupPage';
import { PortalLoginPage } from './pages/auth/PortalLoginPage';
import { SuperAdminPortal } from './pages/portals/SuperAdminPortal';
import { AdminPortal } from './pages/portals/AdminPortal';
import { MemberPortal } from './pages/portals/MemberPortal';

export default function App() {
  return (
    <BrowserRouter>
      <OrganizationProvider>
        <AuthProvider>
          <OfflineIndicator />
          <Routes>
            {/* Public Website & Customer Booking Experience */}
            <Route
              path="/"
              element={
                <PublicLayout>
                  <LandingPage />
                </PublicLayout>
              }
            />
            <Route
              path="/about"
              element={
                <PublicLayout>
                  <AboutPage />
                </PublicLayout>
              }
            />
            <Route
              path="/services"
              element={
                <PublicLayout>
                  <ServicesPage />
                </PublicLayout>
              }
            />
            <Route
              path="/services/:slug"
              element={
                <PublicLayout>
                  <ServiceDetailPage />
                </PublicLayout>
              }
            />
            <Route
              path="/departments"
              element={
                <PublicLayout>
                  <DepartmentsPage />
                </PublicLayout>
              }
            />
            <Route
              path="/gallery"
              element={
                <PublicLayout>
                  <GalleryPage />
                </PublicLayout>
              }
            />
            <Route
              path="/cultural-heritage"
              element={
                <PublicLayout>
                  <CulturalHeritagePage />
                </PublicLayout>
              }
            />
            <Route
              path="/events"
              element={
                <PublicLayout>
                  <EventsPage />
                </PublicLayout>
              }
            />
            <Route
              path="/contact"
              element={
                <PublicLayout>
                  <BookingLookupPage />
                </PublicLayout>
              }
            />
            <Route
              path="/book"
              element={
                <PublicLayout>
                  <BookPerformancePage />
                </PublicLayout>
              }
            />
            <Route
              path="/booking/payment"
              element={
                <PublicLayout>
                  <BookingPaymentPage />
                </PublicLayout>
              }
            />
            <Route
              path="/booking/:reference"
              element={
                <PublicLayout>
                  <BookingLookupPage />
                </PublicLayout>
              }
            />
            <Route
              path="/privacy"
              element={
                <PublicLayout>
                  <LegalPage mode="privacy" />
                </PublicLayout>
              }
            />
            <Route
              path="/terms"
              element={
                <PublicLayout>
                  <LegalPage mode="terms" />
                </PublicLayout>
              }
            />

            {/* Portal Login Pages */}
            <Route path="/super-admin/login" element={<PortalLoginPage portal="super_admin" />} />
            <Route path="/admin/login" element={<PortalLoginPage portal="admin" />} />
            <Route path="/member/login" element={<PortalLoginPage portal="member" />} />

            {/* Super Admin Portal */}
            <Route
              path="/super-admin/*"
              element={
                <ProtectedRoute allowedRoles={['super_admin']} loginPath="/super-admin/login">
                  <SuperAdminPortal />
                </ProtectedRoute>
              }
            />

            {/* Executive & Department Head Portal */}
            <Route
              path="/admin/*"
              element={
                <ProtectedRoute
                  allowedRoles={['executive', 'department_head']}
                  loginPath="/admin/login"
                >
                  <AdminPortal />
                </ProtectedRoute>
              }
            />

            {/* Ordinary Member Portal */}
            <Route
              path="/member/*"
              element={
                <ProtectedRoute
                  allowedRoles={['ordinary_member', 'department_head', 'executive']}
                  loginPath="/member/login"
                >
                  <MemberPortal />
                </ProtectedRoute>
              }
            />

            {/* Catch-all Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </OrganizationProvider>
    </BrowserRouter>
  );
}
