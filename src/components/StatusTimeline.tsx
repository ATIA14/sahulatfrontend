import { Check, Clock, XCircle } from 'lucide-react';
import { BookingStatus, StatusHistoryEntry } from '../types';

const STEPS: BookingStatus[] = [
  'Requested',
  'Accepted',
  'On the way',
  'In Progress',
  'Completed',
];

interface StatusTimelineProps {
  currentStatus: BookingStatus;
  history: StatusHistoryEntry[];
  compact?: boolean;
}

export default function StatusTimeline({
  currentStatus,
  history,
  compact = false,
}: StatusTimelineProps) {
  const isCancelled = currentStatus === 'Cancelled';
  const currentIndex = STEPS.indexOf(currentStatus);
  const progressPercent = isCancelled
    ? 100
    : currentIndex <= 0
    ? 10
    : Math.round((currentIndex / (STEPS.length - 1)) * 100);

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between text-xs text-slate-600 mb-2">
          <span className="font-medium text-slate-800">
            Progress: {currentStatus}
          </span>
          <span className="font-mono tabular-nums text-slate-500">
            {isCancelled ? 'Terminated' : `${progressPercent}%`}
          </span>
        </div>

        <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-500 ease-out rounded-full ${
              isCancelled ? 'bg-rose-600' : 'bg-emerald-600'
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {!isCancelled ? (
          <div className="mt-3 grid grid-cols-5 gap-2">
            {STEPS.map((step, idx) => {
              const reached = idx <= currentIndex;
              const isCurrent = idx === currentIndex;
              return (
                <div key={step} className="flex flex-col items-start gap-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold transition-colors ${
                        reached
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 text-slate-500'
                      }`}
                    >
                      {reached ? <Check className="w-2.5 h-2.5" /> : idx + 1}
                    </span>
                    <span
                      className={`text-xs truncate ${
                        isCurrent
                          ? 'font-semibold text-slate-900'
                          : reached
                          ? 'font-medium text-slate-700'
                          : 'text-slate-400'
                      }`}
                    >
                      {step}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mt-2.5 flex items-center gap-2 text-xs font-medium text-rose-700">
            <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Booking cancelled. No further dispatch transitions will occur.</span>
          </div>
        )}
      </div>

      {!compact && history.length > 0 && (
        <div className="pt-3 border-t border-slate-200">
          <h4 className="text-xs font-semibold text-slate-700 mb-2.5">
            Immutable Status History
          </h4>
          <ol className="space-y-2">
            {history.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-baseline justify-between gap-2 text-xs py-1.5 border-b border-slate-100 last:border-b-0"
              >
                <div className="flex items-center gap-2 text-slate-800">
                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                  <span className="font-semibold">{entry.status}</span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="text-slate-600">
                    {entry.updatedByName} ({entry.updatedByRole})
                  </span>
                  {entry.note && (
                    <>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="text-slate-500">{entry.note}</span>
                    </>
                  )}
                </div>
                <time className="font-mono tabular-nums text-slate-500 text-[11px]">
                  {new Date(entry.timestamp).toLocaleString()}
                </time>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
