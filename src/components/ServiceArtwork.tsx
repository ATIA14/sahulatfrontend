import { useState } from 'react';
import { Hammer, Paintbrush, Sparkles, Wrench, Zap, Wind } from 'lucide-react';
import { assetUrl } from '../utils/assetUrl';

interface ServiceArtworkProps {
  imageUrl?: string;
  category: string;
  title: string;
  className?: string;
}

function getCategoryIcon(category: string) {
  switch (category) {
    case 'Electrical':
      return Zap;
    case 'HVAC & Cooling':
      return Wind;
    case 'Plumbing':
      return Wrench;
    case 'Carpentry':
      return Hammer;
    case 'Deep Cleaning':
      return Sparkles;
    case 'Painting':
      return Paintbrush;
    default:
      return Wrench;
  }
}

export default function ServiceArtwork({
  imageUrl,
  category,
  title,
  className = 'w-full aspect-[4/3]',
}: ServiceArtworkProps) {
  const [imgError, setImgError] = useState(false);
  const Icon = getCategoryIcon(category);

  if (imageUrl && !imgError) {
    return (
      <div className={`relative overflow-hidden bg-slate-100 ${className}`}>
        <img
          src={assetUrl(imageUrl)}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  const isIndigo = category === 'Deep Cleaning' || category === 'Painting';
  return (
    <div
      className={`relative overflow-hidden flex flex-col items-center justify-center border-b border-slate-200 ${
        isIndigo
          ? 'bg-gradient-to-br from-indigo-50 via-white to-slate-50 text-indigo-700'
          : 'bg-gradient-to-br from-emerald-50 via-white to-slate-50 text-emerald-700'
      } ${className}`}
    >
      <svg
        className="absolute inset-0 w-full h-full opacity-35 pointer-events-none"
        viewBox="0 0 400 300"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <pattern id={`grid-${category.replace(/\s+/g, '-')}`} width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" stroke="currentColor" strokeOpacity="0.16" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="400" height="300" fill={`url(#grid-${category.replace(/\s+/g, '-')})`} />
        <circle cx="320" cy="60" r="72" stroke="currentColor" strokeOpacity="0.14" strokeWidth="1.5" />
        <circle cx="80" cy="240" r="48" stroke="currentColor" strokeOpacity="0.12" strokeWidth="1.5" />
      </svg>
      <div className="relative z-10 flex flex-col items-center gap-2 px-4 text-center">
        <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 flex items-center justify-center shadow-xs">
          <Icon className="w-6 h-6" aria-hidden="true" />
        </div>
        <span className="text-xs font-medium text-slate-600">{category}</span>
      </div>
    </div>
  );
}
