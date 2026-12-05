import React from 'react';
import { PhoneCall, Clock, Mail, HelpCircle, AlertCircle } from 'lucide-react';
import { WORKSHOP_OFFICE_CONTACT } from '../../services/publicTracking';
import type { TrackingLanguage, TrackingTranslations } from '../../services/trackingTranslations';

interface TrackingHelpCardProps {
  serviceId?: string;
  lang: TrackingLanguage;
  t: TrackingTranslations;
}

export const TrackingHelpCard: React.FC<TrackingHelpCardProps> = ({
  serviceId,
  lang,
  t,
}) => {
  const office = WORKSHOP_OFFICE_CONTACT;

  return (
    <section className="bg-white rounded-2xl p-4 sm:p-6 shadow-sm border border-slate-200">
      <div className="flex items-center space-x-2 text-slate-800 pb-3 border-b border-slate-100 mb-3">
        <HelpCircle className="w-5 h-5 text-blue-600 flex-shrink-0" />
        <div>
          <h3 className="text-base font-bold text-slate-900 leading-tight">
            {t.helpTitle}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {t.helpSubtitle}
          </p>
        </div>
      </div>

      <div className="space-y-3 mt-4">
        {/* Call Button (≥ 48px height for touch targets) */}
        <a
          href={`tel:${office.phone}`}
          className="w-full min-h-[48px] bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl font-bold text-sm sm:text-base flex items-center justify-center space-x-2 shadow-sm transition-all focus:outline-none focus:ring-4 focus:ring-blue-200"
        >
          <PhoneCall className="w-5 h-5" />
          <span>{t.callButtonLabel}</span>
          <span className="text-xs text-blue-200 font-normal">
            ({office.formattedPhone})
          </span>
        </a>

        {/* Operating Hours & Support Email */}
        <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs space-y-2">
          <div className="flex items-start space-x-2 text-slate-700">
            <Clock className="w-4 h-4 text-slate-500 flex-shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-slate-900">{t.officeHoursLabel}:</span>{' '}
              <span>{lang === 'hi' ? office.hoursHi : office.hoursEn}</span>
            </div>
          </div>

          <div className="flex items-center space-x-2 text-slate-700 pt-1 border-t border-slate-200/60">
            <Mail className="w-4 h-4 text-slate-500 flex-shrink-0" />
            <div>
              <span className="font-bold text-slate-900">{t.officeEmailLabel}:</span>{' '}
              <span className="font-mono text-slate-600">{office.email}</span>
            </div>
          </div>
        </div>

        {/* Advisory prompt */}
        {serviceId && (
          <p className="text-[11px] text-slate-500 flex items-center space-x-1.5 pt-1">
            <AlertCircle className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
            <span>
              {lang === 'hi'
                ? `कॉल करते समय कृपया अपना सर्विस ID (${serviceId}) अवश्य बताएं।`
                : `Please quote your Service ID (${serviceId}) when contacting support.`}
            </span>
          </p>
        )}
      </div>
    </section>
  );
};
