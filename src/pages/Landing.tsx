import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock, MapPin, ShieldCheck, Wallet } from 'lucide-react';
import api from '../api/axios';
import ServiceArtwork from '../components/ServiceArtwork';
import VerifiedBadge from '../components/VerifiedBadge';
import { useAuth } from '../context/useAuth';
import { ServiceItem, VerifiedProvider } from '../types';
import { getHomePathForRole } from '../components/ProtectedRoute';
import { assetUrl } from '../utils/assetUrl';

export default function Landing() {
  const { user } = useAuth();
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [areas, setAreas] = useState<string[]>([]);
  const [providers, setProviders] = useState<VerifiedProvider[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [svcRes, provRes] = await Promise.all([
          api.get<{ services: ServiceItem[]; areas: string[] }>('/bookings/services'),
          api.get<{ providers: VerifiedProvider[] }>('/providers/verified'),
        ]);
        if (!active) return;
        setServices(svcRes.data.services);
        setAreas(svcRes.data.areas);
        setProviders(provRes.data.providers);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const categories = ['All', ...Array.from(new Set(services.map((s) => s.category)))];
  const filteredServices =
    selectedCategory === 'All'
      ? services
      : services.filter((s) => s.category === selectedCategory);

  return (
    <div className="animate-page-enter">
      {/* Hero Split */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-semibold text-emerald-700 tracking-wide mb-3">
                Verified Home & Technical Dispatch
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.1] [text-wrap:balance]">
                Reliable home services with verified professionals and live tracking.
              </h1>
              <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-xl">
                Book vetted electricians, HVAC technicians, plumbers, and home specialists across {areas.length || 6} city zones. Every job carries an immutable status trail and idempotent wallet receipt.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  to={user ? getHomePathForRole(user.role) : '/register'}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{user ? 'Open My Dashboard' : 'Book a Service'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                {!user && (
                  <Link
                    to="/login"
                    className="inline-flex items-center px-5 py-3 text-sm font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    Sign In
                  </Link>
                )}
              </div>

              <div className="mt-8 pt-6 border-t border-slate-200 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                  <span>Document-verified pros</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 text-indigo-600" aria-hidden="true" />
                  <span>Idempotent wallet payments</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                  <span>Immutable status log</span>
                </span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[280px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                <img
                  src={assetUrl('/src/assets/images/hero_home_technician_1796621841263.jpg')}
                  alt="Verified Sahulat technician inspecting a modern residential circuit panel"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* 4-Column Trust Strip below hero split */}
          <div className="mt-10 pt-8 border-t border-slate-200 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="font-mono tabular-nums text-2xl font-bold text-slate-900">SH-2026</p>
              <p className="mt-1 text-xs text-slate-600">Sequential job tracking per request</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl font-bold text-slate-900">{services.length || 6} Core Trades</p>
              <p className="mt-1 text-xs text-slate-600">Electrical, HVAC, Plumbing, Carpentry & more</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl font-bold text-slate-900">100% Verified</p>
              <p className="mt-1 text-xs text-slate-600">Admin-reviewed CNIC & trade licenses</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl font-bold text-slate-900">Zero Double-Charge</p>
              <p className="mt-1 text-xs text-slate-600">UUID idempotency keys on every transaction</p>
            </div>
          </div>
        </div>
      </section>

      {/* Service Catalog */}
      <section id="services" className="max-w-[1280px] mx-auto px-4 sm:px-6 py-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              Service Catalog
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Transparent upfront pricing across all supported city neighborhoods.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedCategory === cat
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((idx) => (
              <div key={idx} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="aspect-[4/3] skeleton-line" />
                <div className="p-5 space-y-3">
                  <div className="h-4 w-2/3 rounded skeleton-line" />
                  <div className="h-3 w-full rounded skeleton-line" />
                  <div className="h-9 w-full rounded skeleton-line" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredServices.map((svc) => (
              <article
                key={svc.id}
                className="group bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between hover:border-slate-300 transition-colors"
              >
                <div>
                  <ServiceArtwork
                    imageUrl={svc.imageUrl}
                    category={svc.category}
                    title={svc.title}
                  />
                  <div className="p-5">
                    <div className="flex items-center gap-2 text-xs text-slate-500 mb-1.5">
                      <span>{svc.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{svc.durationMinutes} min</span>
                    </div>
                    <h3 className="font-display text-lg font-semibold text-slate-900">
                      {svc.title}
                    </h3>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                      {svc.description}
                    </p>
                  </div>
                </div>

                <div className="px-5 pb-5 pt-3 border-t border-slate-100 flex items-center justify-between gap-4">
                  <div>
                    <span className="text-xs text-slate-500 block">Starting rate</span>
                    <span className="font-mono tabular-nums text-base font-bold text-slate-900">
                      PKR {svc.basePrice.toLocaleString()}
                    </span>
                  </div>
                  <Link
                    to={user ? getHomePathForRole(user.role) : '/register'}
                    className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
                  >
                    Book Now
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Verified Providers Roster */}
      <section id="providers" className="bg-white border-t border-slate-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900">
                Admin-Verified Specialists
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Every provider below has passed document review and carries an active Verified badge.
              </p>
            </div>
            <Link
              to="/register"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 whitespace-nowrap"
            >
              Join as a Service Provider →
            </Link>
          </div>

          {providers.length === 0 ? (
            <div className="border border-slate-200 rounded-xl p-8 bg-slate-50 text-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-900">
                No verified providers are listed yet.
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Register a Provider account, upload a verification document, and approve it from the Admin console to display verified specialists here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {providers.map((prov) => (
                <div
                  key={prov.id}
                  className="p-4 border border-slate-200 rounded-xl bg-white flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        {prov.name}
                      </h3>
                      <VerifiedBadge compact />
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {prov.specialty} · {prov.experienceYears} yrs exp
                    </p>
                    <p className="mt-2 inline-flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{prov.area}</span>
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
