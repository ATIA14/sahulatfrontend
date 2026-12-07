import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, UserPlus } from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { getHomePathForRole } from '../components/ProtectedRoute';
import { UserRole } from '../types';

const AREAS = [
  'Gulberg III',
  'DHA Phase 5',
  'Model Town',
  'Johar Town',
  'Bahria Town',
  'Clifton Block 4',
];

export default function Register() {
  const { register, loading } = useAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState<UserRole>('Customer');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [area, setArea] = useState(AREAS[0]);
  const [adminInviteCode, setAdminInviteCode] = useState('');
  const [adminStatus, setAdminStatus] = useState<{
    inviteCodeConfigured: boolean;
    adminClaimed: boolean;
  } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (role !== 'Admin') return;
    api
      .get<{ inviteCodeConfigured: boolean; adminClaimed: boolean }>('/auth/admin-bootstrap-status')
      .then((res) => setAdminStatus(res.data))
      .catch(() => setAdminStatus(null));
  }, [role]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const user = await register({
        name,
        email,
        password,
        role,
        area,
        phone,
        adminInviteCode: role === 'Admin' ? adminInviteCode : undefined,
      });
      if (user.role === 'Provider') {
        navigate('/provider/apply', { replace: true });
      } else {
        navigate(getHomePathForRole(user.role), { replace: true });
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Registration failed. Please review your details.';
      setError(msg);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-10 sm:py-14 animate-page-enter">
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Create a Sahulat account
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Choose your role to get started immediately.
        </p>

        {/* Role Selector */}
        <div className="mt-5 grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
          {(['Customer', 'Provider', 'Admin'] as UserRole[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => {
                setRole(r);
                setError('');
              }}
              className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                role === r
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Full Name
              </label>
              <input
                id="reg-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ayesha Khan"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label htmlFor="reg-phone" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Phone Number
              </label>
              <input
                id="reg-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+92 300 1234567"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Email Address
            </label>
            <input
              id="reg-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="reg-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password
              </label>
              <input
                id="reg-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label htmlFor="reg-area" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Neighborhood Zone
              </label>
              <select
                id="reg-area"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {AREAS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {role === 'Admin' && (
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
              {adminStatus?.inviteCodeConfigured ? (
                <div>
                  <label
                    htmlFor="reg-invite"
                    className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 mb-1.5"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
                    <span>Admin Invite Code</span>
                  </label>
                  <input
                    id="reg-invite"
                    type="password"
                    required
                    value={adminInviteCode}
                    onChange={(e) => setAdminInviteCode(e.target.value)}
                    placeholder="Enter ADMIN_INVITE_CODE"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
              ) : adminStatus && !adminStatus.adminClaimed ? (
                <p className="text-xs text-slate-700 leading-relaxed">
                  <strong>First-Run Admin Setup:</strong> No Admin account has been claimed yet. Creating this account claims initial Admin access; configure <code className="font-mono text-[11px] bg-slate-200 px-1 py-0.5 rounded">ADMIN_INVITE_CODE</code> in server Secrets to add additional Admins later.
                </p>
              ) : (
                <p className="text-xs text-amber-800 leading-relaxed">
                  An initial Admin account is already claimed. Set <code className="font-mono text-[11px] bg-amber-100 px-1 py-0.5 rounded">ADMIN_INVITE_CODE</code> in environment Secrets to register another Admin, or sign in with the existing Admin account.
                </p>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60 transition-colors"
          >
            <UserPlus className="w-4 h-4" aria-hidden="true" />
            <span>
              {loading
                ? 'Creating account...'
                : role === 'Provider'
                ? 'Continue to Verification Upload'
                : `Create ${role} Account`}
            </span>
          </button>
        </form>

        <p className="mt-6 pt-5 border-t border-slate-200 text-xs text-slate-600 text-center">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-emerald-700 hover:text-emerald-800">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
