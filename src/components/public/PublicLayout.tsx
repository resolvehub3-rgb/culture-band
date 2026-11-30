import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { useOrganization } from '../../contexts/OrganizationContext';
import { FloatingConcierge } from '../ai/FloatingConcierge';
import { PWAInstallButton } from '../ui/PWAInstallButton';
import { ScrollProgressThread } from './MotionPrimitives';

const NAV_LINKS = [
  { to: '/about', label: 'About' },
  { to: '/services', label: 'Services' },
  { to: '/departments', label: 'Departments' },
  { to: '/gallery', label: 'Gallery' },
  { to: '/events', label: 'Events' },
];

export const PublicLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { organization, settings } = useOrganization();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const socialEntries = Object.entries(settings?.social_links || {}).filter(
    (entry): entry is [string, string] =>
      typeof entry[1] === 'string' && entry[1].trim().startsWith('http')
  );

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      {/* Scroll-Reactive 3-Zone Top Navigation */}
      <header
        className={`sticky top-0 z-30 border-b transition-all duration-300 ${
          scrolled
            ? 'border-slate-200/90 bg-white/95 shadow-sm backdrop-blur-md py-2.5'
            : 'border-slate-200/70 bg-white/90 backdrop-blur-sm py-3.5'
        }`}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Brand Wordmark & Crest */}
          <Link
            to="/"
            className="flex items-center gap-2.5 text-base sm:text-lg font-extrabold tracking-tight text-[#006D77] whitespace-nowrap shrink-0 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00B894] rounded-lg"
          >
            <img
              src={organization.logo_url || '/assets/aistudio/logo_13648353.jpg'}
              alt={`${organization.name} emblem`}
              className="h-9 w-9 rounded-lg object-cover border border-slate-200 shrink-0 transition-transform duration-200 group-hover:scale-105"
            />
            <span>{organization.name}</span>
          </Link>

          {/* Zone 2: 5 concise single-line nav links with animated active underline */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className="relative py-1 whitespace-nowrap shrink-0 transition-colors hover:text-[#006D77] focus:outline-none focus-visible:text-[#006D77]"
              >
                {({ isActive }) => (
                  <>
                    <span className={isActive ? 'text-[#006D77] font-semibold' : ''}>
                      {item.label}
                    </span>
                    {isActive && (
                      <motion.span
                        layoutId="public-nav-active-underline"
                        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-[#00B894]"
                      />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          {/* Zone 3: 1 primary booking CTA */}
          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/book"
              className="hidden sm:inline-flex items-center justify-center rounded-lg bg-[#006D77] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005861] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00B894]"
            >
              Book Performance
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle mobile navigation"
              aria-expanded={mobileMenuOpen}
              className="rounded-lg border border-slate-200 p-2.5 text-slate-700 hover:bg-[#F1F8F7] md:hidden transition-colors"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="border-t border-slate-200 bg-white md:hidden overflow-hidden"
            >
              <nav aria-label="Mobile navigation" className="flex flex-col px-4 py-4 space-y-1.5">
                {NAV_LINKS.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-[#F1F8F7] text-[#006D77] font-semibold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
                <Link
                  to="/cultural-heritage"
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cultural Heritage
                </Link>
                <Link
                  to="/contact"
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Contact
                </Link>
                <Link
                  to="/book"
                  className="mt-2 rounded-lg bg-[#006D77] px-4 py-3 text-center text-sm font-semibold text-white"
                >
                  Book Performance
                </Link>
              </nav>
            </motion.div>
          )}
        </AnimatePresence>
        <ScrollProgressThread />
      </header>

      <main className="flex-1">
        <motion.div
          key={location.pathname}
          initial={prefersReduced ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        >
          {children}
        </motion.div>
      </main>

      {/* Editorial Footer */}
      <footer className="border-t border-slate-200 bg-[#F1F8F7] text-slate-700">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-4">
            <div className="space-y-3 md:col-span-2">
              <div className="flex items-center gap-3">
                <img
                  src={organization.logo_url || '/assets/aistudio/logo_13648353.jpg'}
                  alt={organization.name}
                  className="h-11 w-11 rounded-lg object-cover border border-slate-200 bg-white"
                />
                <div>
                  <p className="text-base font-bold text-[#006D77]">{organization.name}</p>
                  <p className="text-xs font-medium text-slate-600">
                    {organization.tagline || 'Amenuveve'}
                  </p>
                </div>
              </div>
              <p className="max-w-md text-sm leading-relaxed text-slate-600">
                {settings?.cultural_identity ||
                  'Preserving authentic Borborbor drumming, rhythm, song, and traditional dance heritage through organized cultural stewardship and live performances.'}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <PWAInstallButton />
                {socialEntries.map(([network, url]) => (
                  <a
                    key={network}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#006D77] hover:text-[#00B894] transition-colors capitalize"
                  >
                    {network}
                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </a>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">Explore</h3>
              <ul className="mt-3 space-y-2 text-sm">
                <li>
                  <Link to="/about" className="hover:text-[#006D77] hover:underline underline-offset-4 transition-colors">
                    About Us
                  </Link>
                </li>
                <li>
                  <Link to="/services" className="hover:text-[#006D77] hover:underline underline-offset-4 transition-colors">
                    Performance Packages
                  </Link>
                </li>
                <li>
                  <Link to="/cultural-heritage" className="hover:text-[#006D77] hover:underline underline-offset-4 transition-colors">
                    Cultural Heritage
                  </Link>
                </li>
                <li>
                  <Link to="/book" className="hover:text-[#006D77] hover:underline underline-offset-4 transition-colors">
                    Book a Performance
                  </Link>
                </li>
                <li>
                  <Link to="/contact" className="hover:text-[#006D77] hover:underline underline-offset-4 transition-colors">
                    Contact & Lookup
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Contact & Portals
              </h3>
              <ul className="mt-3 space-y-2 text-sm">
                {settings?.contact_phone && (
                  <li>
                    Phone: <span className="tabular-nums font-medium">{settings.contact_phone}</span>
                  </li>
                )}
                {settings?.contact_email && (
                  <li>
                    Email: <span className="font-medium">{settings.contact_email}</span>
                  </li>
                )}
                {settings?.city && (
                  <li>
                    Location: {settings.city}
                    {settings.region ? `, ${settings.region}` : ''}
                  </li>
                )}
                <li className="pt-2 border-t border-slate-200/80">
                  <Link
                    to="/member/login"
                    className="text-xs font-semibold text-[#006D77] hover:underline"
                  >
                    Member Portal
                  </Link>
                  <span className="mx-2 text-slate-400">·</span>
                  <Link
                    to="/admin/login"
                    className="text-xs font-semibold text-[#006D77] hover:underline"
                  >
                    Leadership
                  </Link>
                  <span className="mx-2 text-slate-400">·</span>
                  <Link
                    to="/super-admin/login"
                    className="text-xs font-semibold text-[#006D77] hover:underline"
                  >
                    Admin
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-slate-200 pt-6 text-xs text-slate-500">
            <p>
              © {new Date().getFullYear()} {organization.name} ({organization.tagline || 'Amenuveve'}). All rights reserved.
            </p>
            <div className="flex items-center gap-4">
              <Link to="/privacy" className="hover:text-[#006D77] transition-colors">
                Privacy Policy
              </Link>
              <Link to="/terms" className="hover:text-[#006D77] transition-colors">
                Terms of Service
              </Link>
            </div>
          </div>
        </div>
      </footer>

      <FloatingConcierge />
    </div>
  );
};
