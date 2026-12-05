import React from 'react';
import { PackageCheck, MapPin, Clock, FileCheck2 } from 'lucide-react';
import type { PublicTrackingRecord } from '../../services/publicTracking';
import { WORKSHOP_OFFICE_CONTACT } from '../../services/publicTracking';
import type { TrackingLanguage, TrackingTranslations } from '../../services/trackingTranslations';

interface TrackingCollectionCardProps {
  record: PublicTrackingRecord;
  lang: TrackingLanguage;
  t: TrackingTranslations;
}

export const TrackingCollectionCard: React.FC<TrackingCollectionCardProps> = ({
  record,
  lang,
  t,
}) => {
  // Only display if machine is ready for delivery or delivered
  if (record.status !== 'ready_for_delivery' && record.status !== 'delivered') {
    return null;
  }

  const office = WORKSHOP_OFFICE_CONTACT;

  return (
    <section className="bg-gradient-to-br from-emerald-50 via-teal-50/50 to-white rounded-2xl p-4 sm:p-6 border-2 border-emerald-400 shadow-sm">
      <div className="flex items-start space-x-3 pb-3 border-b border-emerald-200 mb-4">
        <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center flex-shrink-0 shadow-sm">
          <PackageCheck className="w-6 h-6" />
        </div>
        <div>
          <h3 className="text-base sm:text-lg font-black text-emerald-950 leading-tight">
            {t.readyForCollectionHeading}
          </h3>
          <p className="text-xs text-emerald-800 mt-0.5">
            {t.collectionNotice}
          </p>
        </div>
      </div>

      <div className="space-y-3 text-xs sm:text-sm">
        {/* Workshop Address */}
        <div className="bg-white/80 p-3 rounded-xl border border-emerald-200">
          <span className="flex items-center space-x-1.5 text-emerald-800 font-bold uppercase tracking-wider text-[11px] mb-1">
            <MapPin className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>{t.workshopAddressLabel}</span>
          </span>
          <p className="text-slate-800 font-medium leading-relaxed pl-5">
            {lang === 'hi' ? office.addressHi : office.addressEn}
          </p>
        </div>

        {/* Collection Hours */}
        <div className="bg-white/80 p-3 rounded-xl border border-emerald-200">
          <span className="flex items-center space-x-1.5 text-emerald-800 font-bold uppercase tracking-wider text-[11px] mb-1">
            <Clock className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>{t.collectionHoursLabel}</span>
          </span>
          <p className="text-slate-800 font-medium pl-5">
            {lang === 'hi' ? office.hoursHi : office.hoursEn}
          </p>
        </div>

        {/* Receipt Verification Reminder */}
        <div className="flex items-center space-x-2 text-[11px] text-emerald-900 bg-emerald-100/60 p-2.5 rounded-lg border border-emerald-200">
          <FileCheck2 className="w-4 h-4 text-emerald-700 flex-shrink-0" />
          <span>
            {lang === 'hi'
              ? 'कृपया काउंटर पर सर्विस नंबर (' + record.serviceId + ') दिखाएँ।'
              : 'Please show Service ID (' + record.serviceId + ') at the collection counter.'}
          </span>
        </div>
      </div>
    </section>
  );
};
