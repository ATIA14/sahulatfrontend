import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, FileText, Upload, XCircle } from 'lucide-react';
import api from '../api/axios';
import VerifiedBadge from '../components/VerifiedBadge';
import { useAuth } from '../context/AuthContext';

const SPECIALTIES = [
  'Electrical',
  'HVAC & Cooling',
  'Plumbing',
  'Carpentry',
  'Deep Cleaning',
  'Painting',
];

const AREAS = [
  'Gulberg III',
  'DHA Phase 5',
  'Model Town',
  'Johar Town',
  'Bahria Town',
  'Clifton Block 4',
];

export default function ProviderApply() {
  const { user, refreshUser, fetchNotifications } = useAuth();
  const navigate = useNavigate();

  const [specialty, setSpecialty] = useState(user?.specialty || SPECIALTIES[0]);
  const [experienceYears, setExperienceYears] = useState(String(user?.experienceYears || 3));
  const [area, setArea] = useState(user?.area || AREAS[0]);
  const [phone, setPhone] = useState(user?.phone || '');
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!file) {
      setError('Please select a CNIC, trade license, or certificate file (PDF/PNG/JPG/WEBP).');
      return;
    }

    const formData = new FormData();
    formData.append('specialty', specialty);
    formData.append('experienceYears', experienceYears);
    formData.append('area', area);
    formData.append('phone', phone);
    formData.append('document', file);

    setSubmitting(true);
    try {
      await api.post('/providers/apply', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      await refreshUser();
      await fetchNotifications();
      setSuccess('Verification document uploaded successfully. An Admin will review your application shortly.');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Upload failed. Please verify the file type and size (max 5 MB).';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-10 animate-page-enter">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Provider Verification Application
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload your trade license or government ID to unlock Verified Pro status.
          </p>
        </div>
        <Link
          to="/provider"
          className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
        >
          Back to Dispatch
        </Link>
      </div>

      {user?.verificationStatus === 'approved' && (
        <div className="mb-6 p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" aria-hidden="true" />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-emerald-950">Verification Approved</span>
                <VerifiedBadge compact />
              </div>
              <p className="text-xs text-emerald-800 mt-0.5">
                You are active in customer dispatch and visible on the verified specialists roster.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/provider')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 whitespace-nowrap"
          >
            View Jobs
          </button>
        </div>
      )}

      {user?.verificationStatus === 'rejected' && (
        <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3">
          <XCircle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-rose-950">Previous submission was declined</p>
            <p className="text-xs text-rose-800 mt-0.5">
              {user.rejectionReason || 'Please upload a clearer copy of your credentials and resubmit.'}
            </p>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-6">
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
            {error}
          </div>
        )}
        {success && (
          <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prov-specialty" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Primary Trade Specialty
              </label>
              <select
                id="prov-specialty"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {SPECIALTIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prov-exp" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Years of Experience
              </label>
              <input
                id="prov-exp"
                type="number"
                min={0}
                max={60}
                required
                value={experienceYears}
                onChange={(e) => setExperienceYears(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prov-area" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Primary Service Zone
              </label>
              <select
                id="prov-area"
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

            <div>
              <label htmlFor="prov-phone" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Contact Phone
              </label>
              <input
                id="prov-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+92 300 0000000"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div>
            <label htmlFor="prov-doc" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Verification Document (PDF, PNG, JPG, WEBP · Max 5 MB)
            </label>
            <label
              htmlFor="prov-doc"
              className="mt-1 flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-6 cursor-pointer hover:border-emerald-500 hover:bg-emerald-50/30 transition-colors"
            >
              <Upload className="w-6 h-6 text-slate-400 mb-2" aria-hidden="true" />
              <span className="text-sm font-medium text-slate-800">
                {file ? file.name : 'Choose a file to upload'}
              </span>
              <span className="mt-1 text-xs text-slate-500">
                {file
                  ? `${(file.size / 1024).toFixed(1)} KB ready`
                  : user?.documentOriginalName
                  ? `Current file on record: ${user.documentOriginalName}`
                  : 'National ID, Electrical/HVAC License, or Workshop Certificate'}
              </span>
              <input
                id="prov-doc"
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="sr-only"
              />
            </label>
          </div>

          {user?.documentOriginalName && (
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <FileText className="w-4 h-4 text-slate-400" aria-hidden="true" />
              <span>
                Latest uploaded document: <strong className="text-slate-900">{user.documentOriginalName}</strong> ({user.verificationStatus})
              </span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60 transition-colors"
          >
            {submitting ? 'Uploading document...' : 'Submit Verification Application'}
          </button>
        </form>
      </div>
    </div>
  );
}
