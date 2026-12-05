import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { TRACKING_TRANSLATIONS } from '../services/trackingTranslations';
import type { TrackingLanguage, TrackingTranslations } from '../services/trackingTranslations';
import { fetchPublicTrackingRecord, type PublicTrackingRecord } from '../services/publicTracking';
import { ApiError } from '../services/api';
import { TrackingHeader } from '../components/tracking/TrackingHeader';
import { TrackingSummaryCard } from '../components/tracking/TrackingSummaryCard';
import { TrackingCurrentUpdateCard } from '../components/tracking/TrackingCurrentUpdateCard';
import { TrackingTimeline } from '../components/tracking/TrackingTimeline';
import { TrackingMachineCard } from '../components/tracking/TrackingMachineCard';
import { TrackingCollectionCard } from '../components/tracking/TrackingCollectionCard';
import { TrackingHelpCard } from '../components/tracking/TrackingHelpCard';
import { TrackingNotFound } from '../components/tracking/TrackingNotFound';

export const PublicTrackingPage: React.FC = () => {
  const { trackingToken } = useParams<{ trackingToken: string }>();

  const [lang, setLang] = useState<TrackingLanguage>('en');
  const t: TrackingTranslations = useMemo(() => TRACKING_TRANSLATIONS[lang], [lang]);

  const [record, setRecord] = useState<PublicTrackingRecord | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [networkError, setNetworkError] = useState<string | null>(null);

  const loadTracking = useCallback(async (signal?: AbortSignal) => {
    const token = trackingToken?.trim() || '';
    if (!token || token.length < 8 || token.length > 128) {
      setRecord(null);
      setNotFound(true);
      setNetworkError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setNotFound(false);
    setNetworkError(null);

    try {
      const data = await fetchPublicTrackingRecord(token, lang, signal);
      if (signal?.aborted) return;
      setRecord(data);
    } catch (err) {
      if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        return;
      }
      setRecord(null);
      if (err instanceof ApiError && (err.status === 404 || err.status === 400 || err.status === 422)) {
        setNotFound(true);
      } else {
        setNetworkError(
          lang === 'hi'
            ? 'सर्वर से जुड़ने में समस्या आ रही है। कृपया कुछ देर बाद पुनः प्रयास करें।'
            : 'Unable to load tracking status right now. Please check your connection and try again.'
        );
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, [trackingToken, lang]);

  useEffect(() => {
    const controller = new AbortController();
    loadTracking(controller.signal);
    return () => controller.abort();
  }, [loadTracking]);

  const toggleLanguage = () => {
    setLang((prev) => (prev === 'en' ? 'hi' : 'en'));
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 font-sans antialiased flex flex-col justify-between selection:bg-blue-600 selection:text-white">
      <TrackingHeader lang={lang} t={t} onToggleLang={toggleLanguage} />

      <main className="flex-1 w-full max-w-xl mx-auto px-4 py-6 space-y-5">
        {loading ? (
          <section className="bg-white rounded-2xl p-8 shadow-sm border border-slate-200 flex flex-col items-center justify-center text-center space-y-3">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
            <p className="text-sm font-semibold text-slate-700">
              {lang === 'hi' ? 'सर्विस विवरण लोड हो रहा है...' : 'Loading live service status...'}
            </p>
          </section>
        ) : networkError ? (
          <div className="space-y-5">
            <section className="bg-white rounded-2xl p-6 sm:p-8 shadow-sm border border-rose-200 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-bold text-slate-900">
                {lang === 'hi' ? 'कनेक्शन त्रुटि' : 'Connection Error'}
              </h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">{networkError}</p>
              <button
                type="button"
                onClick={() => loadTracking()}
                className="inline-flex items-center space-x-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{lang === 'hi' ? 'पुनः प्रयास करें' : 'Try Again'}</span>
              </button>
            </section>
            <TrackingHelpCard lang={lang} t={t} />
          </div>
        ) : notFound || !record ? (
          <TrackingNotFound lang={lang} t={t} />
        ) : (
          <>
            <section className="bg-white rounded-2xl p-4 sm:p-5 shadow-2xs border border-slate-200">
              <span className="text-[11px] font-black uppercase tracking-wider text-blue-600 block">
                {lang === 'hi' ? 'कस्टमर सर्विस पोर्टल' : 'Official Service Portal'}
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-0.5">
                {t.welcomeTitle}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                {t.welcomeDesc}
              </p>
            </section>

            <TrackingSummaryCard record={record} lang={lang} t={t} />
            <TrackingCurrentUpdateCard record={record} lang={lang} t={t} />
            <TrackingCollectionCard record={record} lang={lang} t={t} />
            <TrackingTimeline record={record} lang={lang} t={t} />
            <TrackingMachineCard record={record} t={t} />
            <TrackingHelpCard serviceId={record.serviceId} lang={lang} t={t} />
          </>
        )}
      </main>

      <footer className="mt-8 bg-slate-900 text-slate-400 py-6 px-4 text-center border-t border-slate-800 text-xs">
        <div className="max-w-xl mx-auto space-y-1.5">
          <p className="font-medium text-slate-300">{t.footerNotice}</p>
          <p className="text-slate-500 text-[11px]">
            © {new Date().getFullYear()} {t.poweredBy}. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
};
