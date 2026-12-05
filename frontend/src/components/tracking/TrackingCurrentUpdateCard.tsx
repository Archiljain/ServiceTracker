import React from 'react';
import { Sparkles, CalendarCheck } from 'lucide-react';
import type { PublicTrackingRecord } from '../../services/publicTracking';
import type { TrackingLanguage, TrackingTranslations } from '../../services/trackingTranslations';

interface TrackingCurrentUpdateCardProps {
  record: PublicTrackingRecord;
  lang: TrackingLanguage;
  t: TrackingTranslations;
}

export const TrackingCurrentUpdateCard: React.FC<TrackingCurrentUpdateCardProps> = ({
  record,
  lang,
  t,
}) => {
  const message =
    lang === 'hi'
      ? record.customerProgressUpdateHi
      : record.customerProgressUpdateEn;

  return (
    <section className="bg-gradient-to-br from-blue-50 to-indigo-50/50 rounded-2xl p-4 sm:p-6 border-2 border-blue-200 shadow-sm">
      <div className="flex items-center space-x-2 text-blue-800 pb-2 border-b border-blue-200/60 mb-3">
        <Sparkles className="w-5 h-5 text-blue-600 flex-shrink-0" />
        <h3 className="text-base font-extrabold text-blue-950">
          {t.currentUpdateTitle}
        </h3>
      </div>

      <p className="text-sm sm:text-base font-medium text-slate-800 leading-relaxed bg-white/80 p-3.5 rounded-xl border border-blue-100">
        "{message}"
      </p>

      {/* Approved Expected Completion Date - strictly shown only when approved by supervisor */}
      {record.approvedExpectedCompletionDate && (
        <div className="mt-3.5 flex items-center space-x-2 bg-emerald-100/70 border border-emerald-300 rounded-xl p-2.5 text-xs text-emerald-950 font-bold">
          <CalendarCheck className="w-4 h-4 text-emerald-700 flex-shrink-0" />
          <span>
            {t.expectedDateLabel}:{' '}
            <strong className="underline decoration-emerald-500">
              {record.approvedExpectedCompletionDate}
            </strong>
          </span>
          <span className="text-[10px] text-emerald-800 font-normal ml-auto">
            ({t.approvedNotice})
          </span>
        </div>
      )}
    </section>
  );
};
