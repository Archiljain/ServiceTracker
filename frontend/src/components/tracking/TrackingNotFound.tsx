import React from 'react';
import { AlertCircle } from 'lucide-react';
import type { TrackingLanguage, TrackingTranslations } from '../../services/trackingTranslations';
import { TrackingHelpCard } from './TrackingHelpCard';

interface TrackingNotFoundProps {
  lang: TrackingLanguage;
  t: TrackingTranslations;
}

export const TrackingNotFound: React.FC<TrackingNotFoundProps> = ({
  lang,
  t,
}) => {
  return (
    <div className="space-y-6 animate-fade-in">
      <section className="bg-white rounded-2xl p-6 sm:p-8 shadow-sm border border-slate-200 text-center">
        <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto mb-4">
          <AlertCircle className="w-8 h-8" />
        </div>

        <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
          {t.notFoundTitle}
        </h2>

        <p className="text-sm text-slate-600 max-w-md mx-auto mt-2 leading-relaxed">
          {t.notFoundDesc}
        </p>

        <div className="mt-4 p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-500 max-w-sm mx-auto">
          {lang === 'hi'
            ? 'सुरक्षा कारणों से, बिना मान्य ट्रैकिंग लिंक के सर्विस का विवरण नहीं देखा जा सकता।'
            : 'For privacy and security, service details are only accessible via verified tracking links.'}
        </div>
      </section>

      <TrackingHelpCard lang={lang} t={t} />
    </div>
  );
};
