import React from 'react';
import { Check, Clock, XCircle } from 'lucide-react';
import type { 
  PublicTrackingRecord, 
  TrackingStageId, 
  TimelineEventItem 
} from '../../services/publicTracking';
import type { TrackingLanguage, TrackingTranslations } from '../../services/trackingTranslations';

interface TrackingTimelineProps {
  record: PublicTrackingRecord;
  lang: TrackingLanguage;
  t: TrackingTranslations;
}

// Fixed standard 8-stage customer service journey
const STANDARD_STAGES: TrackingStageId[] = [
  'received',
  'diagnosing',
  'estimated',
  'approved',
  'repairing',
  'testing',
  'ready_for_delivery',
  'delivered',
];

export const TrackingTimeline: React.FC<TrackingTimelineProps> = ({
  record,
  lang,
  t,
}) => {
  const isCancelled = record.status === 'cancelled';
  const normalizedStage: TrackingStageId =
    record.status === 'waiting_parts' ? 'repairing' : record.status;
  const currentStageIndex = STANDARD_STAGES.indexOf(normalizedStage);

  // Helper to get stage label from translation dictionary
  const getStageLabel = (stageId: TrackingStageId): string => {
    switch (stageId) {
      case 'received':
        return t.stageReceived;
      case 'diagnosing':
        return t.stageDiagnosing;
      case 'estimated':
        return t.stageEstimated;
      case 'approved':
        return t.stageApproved;
      case 'repairing':
        return t.stageRepairing;
      case 'testing':
        return t.stageTesting;
      case 'ready_for_delivery':
        return t.stageReadyForDelivery;
      case 'delivered':
        return t.stageDelivered;
      case 'cancelled':
        return t.stageCancelled;
      default:
        return stageId;
    }
  };

  // Find corresponding recorded timeline event
  const findEvent = (stageId: TrackingStageId): TimelineEventItem | undefined => {
    return record.timelineEvents.find((e) => e.stageId === stageId);
  };

  return (
    <section className="bg-white rounded-2xl p-4 sm:p-6 shadow-sm border border-slate-200">
      <div className="flex items-center justify-between pb-4 border-b border-slate-100">
        <div>
          <h3 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
            {t.timelineTitle}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'hi'
              ? 'मशीन रिपेयर की प्रत्येक अवस्था का लाइव रिकॉर्ड'
              : 'Stage-by-stage verification of your service request'}
          </p>
        </div>
      </div>

      {/* Special Cancelled View */}
      {isCancelled ? (
        <div className="mt-5 space-y-4">
          <div className="flex items-start space-x-3 bg-rose-50 border border-rose-200 rounded-xl p-4">
            <XCircle className="w-6 h-6 text-rose-600 flex-shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-bold text-rose-950">
                {t.cancelledTitle}
              </h4>
              <p className="text-xs text-rose-800 mt-1 leading-relaxed">
                {t.cancelledDesc}
              </p>
            </div>
          </div>

          <div className="relative pl-6 sm:pl-8 space-y-6 before:absolute before:left-3 sm:before:left-4 before:top-2 before:bottom-2 before:w-0.5 before:bg-rose-200">
            {record.timelineEvents.map((evt, idx) => (
              <div key={idx} className="relative">
                <div className="absolute -left-6 sm:-left-8 top-0.5 w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center text-xs shadow-xs">
                  <XCircle className="w-3.5 h-3.5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {getStageLabel(evt.stageId)}
                  </p>
                  {evt.completedAt && (
                    <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                      {evt.completedAt}
                    </p>
                  )}
                  <p className="text-xs text-slate-600 mt-1">
                    {lang === 'hi' ? evt.customerNoteHi : evt.customerNoteEn}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* Standard 8-Stage Vertical Timeline */
        <div className="relative pl-6 sm:pl-8 mt-6 space-y-7 before:absolute before:left-3 sm:before:left-4 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200">
          {STANDARD_STAGES.map((stageId, idx) => {
            const isCompleted = currentStageIndex > idx;
            const isCurrent = currentStageIndex === idx;
            const isUpcoming = currentStageIndex < idx;
            const eventData = findEvent(stageId);

            return (
              <div key={stageId} className="relative">
                {/* Node icon / indicator */}
                <div
                  className={`absolute -left-6 sm:-left-8 top-0.5 w-6 h-6 rounded-full flex items-center justify-center transition-all ${
                    isCompleted
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : isCurrent
                      ? 'bg-blue-600 text-white ring-4 ring-blue-100 shadow-sm animate-pulse'
                      : 'bg-slate-100 border-2 border-slate-300 text-slate-400'
                  }`}
                >
                  {isCompleted ? (
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  ) : isCurrent ? (
                    <Clock className="w-3.5 h-3.5 animate-spin-slow" />
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                  )}
                </div>

                {/* Stage Content */}
                <div className={`transition-opacity ${isUpcoming ? 'opacity-40' : 'opacity-100'}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-sm font-extrabold ${
                        isCurrent
                          ? 'text-blue-900'
                          : isCompleted
                          ? 'text-slate-900'
                          : 'text-slate-500'
                      }`}
                    >
                      {getStageLabel(stageId)}
                    </span>

                    {/* Stage status indicator badge */}
                    {isCurrent && (
                      <span className="inline-flex items-center text-[10px] font-black uppercase tracking-wider bg-blue-100 text-blue-900 px-2 py-0.5 rounded-md border border-blue-200 shadow-2xs">
                        {t.currentStageBadge}
                      </span>
                    )}

                    {isCompleted && (
                      <span className="inline-flex items-center text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                        {t.completedBadge}
                      </span>
                    )}
                  </div>

                  {/* Timestamp if available */}
                  {eventData?.completedAt && (
                    <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                      {eventData.completedAt}
                    </p>
                  )}

                  {/* Customer-visible explanation */}
                  {eventData && (
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      {lang === 'hi' ? eventData.customerNoteHi : eventData.customerNoteEn}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
