import React from 'react';
import { Globe } from 'lucide-react';
import type { TrackingLanguage, TrackingTranslations } from '../../services/trackingTranslations';

interface TrackingHeaderProps {
  lang: TrackingLanguage;
  t: TrackingTranslations;
  onToggleLang: () => void;
}

export const TrackingHeader: React.FC<TrackingHeaderProps> = ({
  t,
  onToggleLang,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-slate-900 text-white shadow-md border-b border-slate-800">
      <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between">
        {/* Brand Logo & Name */}
        <div className="flex items-center space-x-2.5">
          <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center p-1 shadow-sm flex-shrink-0 overflow-hidden">
            <img src="/logo.png" alt="Shanta Marketing" className="w-full h-full object-contain" />
          </div>
          <div>
            <h1 className="text-base font-black tracking-tight text-white leading-tight">
              {t.brandTitle}
            </h1>
            <p className="text-[11px] font-semibold text-blue-300 leading-none mt-0.5">
              {t.brandSubtitle}
            </p>
          </div>
        </div>

        {/* Language Switch Button */}
        <button
          type="button"
          onClick={onToggleLang}
          className="flex items-center space-x-1.5 bg-slate-800 hover:bg-slate-700 active:bg-slate-600 text-amber-300 border border-slate-700 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors shadow-sm min-h-[38px] focus:outline-none focus:ring-2 focus:ring-amber-400"
          title="Switch Language / भाषा बदलें"
        >
          <Globe className="w-3.5 h-3.5 text-amber-400" />
          <span>{t.langToggle}</span>
        </button>
      </div>
    </header>
  );
};
