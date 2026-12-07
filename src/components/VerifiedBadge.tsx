import { ShieldCheck } from 'lucide-react';

export default function VerifiedBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0"
      title="Admin-verified Sahulat professional"
    >
      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
      <span>{compact ? 'Verified' : 'Verified Pro'}</span>
    </span>
  );
}
