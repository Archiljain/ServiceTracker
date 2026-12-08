import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { 
  Wrench, 
  CheckCircle2, 
  AlertTriangle, 
  Clock, 
  User, 
  Cpu, 
  ArrowRight, 
  Languages, 
  ShieldCheck, 
  Flame, 
  LogOut,
  RefreshCw,
  Search,
  AlertCircle
} from 'lucide-react';
import { TRANSLATIONS } from '../services/technicianTranslations';
import type { Language, Translations } from '../services/technicianTranslations';
import { technicianService } from '../services/technicianService';
import type { TechnicianJobItem, ServiceRequestStatus } from '../types';

export const TechnicianQueuePage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Language state (default Simple Hindi)
  const [lang, setLang] = useState<Language>('hi');
  const t: Translations = TRANSLATIONS[lang];

  // Data states
  const [jobs, setJobs] = useState<TechnicianJobItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'today' | 'completed'>('today');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [claimingJobId, setClaimingJobId] = useState<string | null>(null);

  // Fetch jobs assigned to the authenticated technician
  const loadJobs = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const data = await technicianService.getTechnicianJobs({
        search: searchQuery.trim() || undefined,
      });
      setJobs(data);
    } catch (err: any) {
      console.error('Failed to load technician jobs queue:', err);
      setError(
        err?.message || 
        (lang === 'hi' 
          ? 'काम की सूची लोड करने में असमर्थ। कृपया पुनः प्रयास करें।' 
          : 'Unable to load your assigned jobs. Please try again.')
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [searchQuery, lang]);

  const handleTakeJob = async (jobId: string) => {
    setClaimingJobId(jobId);
    setError(null);
    try {
      await technicianService.claimTechnicianJob(jobId);
      navigate(`/technician/jobs/${jobId}`);
    } catch (err: any) {
      const msg =
        err?.status === 409
          ? lang === 'hi'
            ? 'यह काम किसी और तकनीशियन ने ले लिया है।'
            : 'This job has already been taken by another technician.'
          : err?.message ||
            (lang === 'hi' ? 'काम लेने में त्रुटि हुई।' : 'Unable to take this job.');
      setError(msg);
      loadJobs(true);
    } finally {
      setClaimingJobId(null);
    }
  };

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  // Terminal workshop statuses for separating active vs completed jobs
  const completedStatuses: ServiceRequestStatus[] = useMemo(
    () => ['ready_for_delivery', 'delivered', 'cancelled'],
    []
  );

  const todayJobs = useMemo(
    () => jobs.filter((j) => !completedStatuses.includes(j.status)),
    [jobs, completedStatuses]
  );

  const completedJobs = useMemo(
    () => jobs.filter((j) => completedStatuses.includes(j.status)),
    [jobs, completedStatuses]
  );

  const displayedJobs = activeTab === 'today' ? todayJobs : completedJobs;

  // Status badge formatter
  const getStatusDisplay = (status: ServiceRequestStatus) => {
    switch (status) {
      case 'received':
        return { label: t.statusReceived, color: 'bg-slate-100 text-slate-800 border-slate-300' };
      case 'diagnosing':
        return { label: t.statusDiagnosing, color: 'bg-blue-100 text-blue-900 border-blue-300 font-bold' };
      case 'repairing':
        return { label: t.statusRepairing, color: 'bg-amber-100 text-amber-900 border-amber-300 font-bold' };
      case 'waiting_parts':
        return { label: t.statusWaitingParts, color: 'bg-purple-100 text-purple-900 border-purple-300 font-bold' };
      case 'testing':
        return { label: t.statusTesting, color: 'bg-cyan-100 text-cyan-900 border-cyan-300 font-bold' };
      case 'ready_for_delivery':
        return { label: t.statusReadyForDelivery, color: 'bg-emerald-100 text-emerald-900 border-emerald-300 font-bold' };
      case 'delivered':
        return { label: t.statusDelivered, color: 'bg-green-100 text-green-900 border-green-300' };
      case 'cancelled':
        return { label: t.statusCancelled, color: 'bg-rose-100 text-rose-900 border-rose-300' };
      default:
        return { label: status, color: 'bg-slate-100 text-slate-800 border-slate-300' };
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 antialiased font-sans pb-16">
      {/* Top Header Bar with language switch and portal nav */}
      <header className="sticky top-0 z-30 bg-slate-900 text-white shadow-md px-4 py-3 border-b border-slate-800">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center p-1 shadow-sm flex-shrink-0 overflow-hidden">
              <img src="/logo.png" alt="Shanta Marketing" className="w-full h-full object-contain" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white leading-tight">
                ServiceTrack
              </h1>
              <p className="text-xs text-blue-300 font-medium">
                {t.technicianView}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {/* Language Switch Button */}
            <button
              type="button"
              onClick={() => setLang(lang === 'hi' ? 'en' : 'hi')}
              className="flex items-center space-x-1.5 bg-slate-800 hover:bg-slate-700 active:bg-slate-600 text-amber-300 border border-slate-700 px-3 py-2 rounded-lg text-xs font-bold transition-colors shadow-sm min-h-[40px] focus:outline-none focus:ring-2 focus:ring-amber-400"
              title="भाषा बदलें / Switch Language"
            >
              <Languages className="w-4 h-4 text-amber-400" />
              <span>{t.switchLanguage}</span>
            </button>

            {/* Logout Button */}
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login', { replace: true });
              }}
              className="inline-flex items-center space-x-1.5 bg-rose-950/70 hover:bg-rose-900 active:bg-rose-800 text-rose-200 border border-rose-800/80 px-3 py-2 rounded-lg text-xs font-bold transition-colors shadow-sm min-h-[40px] focus:outline-none focus:ring-2 focus:ring-rose-400"
              title={lang === 'hi' ? 'लॉग आउट करें / Logout' : 'Logout'}
            >
              <LogOut className="w-4 h-4 text-rose-300" />
              <span>{lang === 'hi' ? 'लॉग आउट' : 'Logout'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Container - optimized for 360px - 430px mobile screens, scales gracefully */}
      <main className="max-w-xl mx-auto px-4 pt-4 sm:pt-6">
        {/* Technician Greeting Card */}
        <section className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-slate-200 mb-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
                {t.greeting} 🙏
              </p>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-0.5">
                {user?.full_name || 'तकनीशियन / Technician'}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {t.subtitle}
              </p>
            </div>

            {/* Refresh Button */}
            <button
              type="button"
              onClick={() => loadJobs(true)}
              disabled={loading || refreshing}
              className="flex items-center space-x-1.5 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-700 px-3 py-2 rounded-xl text-xs font-bold border border-slate-300 transition-all min-h-[40px] disabled:opacity-50"
              title="रीफ्रेश करें / Refresh"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-blue-600' : ''}`} />
              <span className="hidden sm:inline">{lang === 'hi' ? 'रीफ्रेश' : 'Refresh'}</span>
            </button>
          </div>

          {/* Prominent Job Count Banner */}
          <div className="mt-4 bg-blue-50 border-2 border-blue-200 rounded-xl p-3.5 flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center font-black text-2xl shadow-sm">
                {todayJobs.length}
              </div>
              <div>
                <p className="text-base font-extrabold text-blue-950 leading-tight">
                  {lang === 'hi' ? `${todayJobs.length} ${t.assignedCount}` : `${todayJobs.length} ${t.assignedCount}`}
                </p>
                <p className="text-xs text-blue-700 font-medium">
                  {lang === 'hi' ? 'आज इन मशीनों पर काम करना है' : 'Assigned machines requiring action today'}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Search Bar */}
        <div className="mb-4 relative">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={lang === 'hi' ? 'सर्विस नंबर या मशीन खोजें...' : 'Search by service ID or machine...'}
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 shadow-sm"
            />
          </div>
        </div>

        {/* Tab Switcher - Extra Large for Easy Tapping */}
        <div className="grid grid-cols-2 gap-2 mb-4 bg-slate-200 p-1.5 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('today')}
            className={`min-h-[48px] rounded-lg font-bold text-sm flex items-center justify-center space-x-2 transition-all ${
              activeTab === 'today'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-transparent text-slate-700 hover:text-slate-900 active:bg-slate-300'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>{t.todayJobs}</span>
            <span className={`text-xs px-2 py-0.5 rounded-full ${
              activeTab === 'today' ? 'bg-blue-800 text-white' : 'bg-slate-300 text-slate-700'
            }`}>
              {todayJobs.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('completed')}
            className={`min-h-[48px] rounded-lg font-bold text-sm flex items-center justify-center space-x-2 transition-all ${
              activeTab === 'completed'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-transparent text-slate-700 hover:text-slate-900 active:bg-slate-300'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{t.completedJobs}</span>
            <span className={`text-xs px-2 py-0.5 rounded-full ${
              activeTab === 'completed' ? 'bg-emerald-800 text-white' : 'bg-slate-300 text-slate-700'
            }`}>
              {completedJobs.length}
            </span>
          </button>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="mb-4 bg-rose-50 border border-rose-200 rounded-2xl p-4 text-rose-900 text-sm flex items-start space-x-3">
            <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-bold">{lang === 'hi' ? 'त्रुटि हुई' : 'Error occurred'}</p>
              <p className="text-xs text-rose-700 mt-0.5">{error}</p>
              <button
                type="button"
                onClick={() => loadJobs()}
                className="mt-2 text-xs font-bold text-rose-800 underline hover:text-rose-950"
              >
                {lang === 'hi' ? 'पुनः प्रयास करें' : 'Try again'}
              </button>
            </div>
          </div>
        )}

        {/* Loading Spinner */}
        {loading && (
          <div className="bg-white rounded-2xl p-12 text-center border border-slate-200 shadow-sm">
            <RefreshCw className="w-8 h-8 text-blue-600 animate-spin mx-auto mb-3" />
            <p className="text-sm font-bold text-slate-700">
              {lang === 'hi' ? 'असाइन काम लोड हो रहे हैं...' : 'Loading your assigned jobs...'}
            </p>
          </div>
        )}

        {/* Job Cards List */}
        {!loading && (
          <div className="space-y-4">
            {displayedJobs.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 shadow-sm">
                <CheckCircle2 className="w-14 h-14 text-emerald-500 mx-auto mb-3" />
                <p className="text-base font-bold text-slate-800">
                  {activeTab === 'today' ? t.noJobsToday : t.noCompletedJobs}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {lang === 'hi' 
                    ? 'नए काम असाइन होने पर यहाँ दिखाई देंगे।' 
                    : 'New jobs assigned to you will appear here.'}
                </p>
              </div>
            ) : (
              displayedJobs.map((job) => {
                const statusDisplay = getStatusDisplay(job.status);
                const isHighPriority = job.urgency === 'urgent' || job.urgency === 'high';

                return (
                  <div
                    key={job.id}
                    className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-slate-200 hover:border-blue-300 transition-all flex flex-col justify-between"
                  >
                    {/* Top Header of Card: Service ID & Urgency Badge */}
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                      <div className="flex items-center space-x-2">
                        <span className="font-mono text-sm font-extrabold text-slate-900 bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200">
                          {job.service_number}
                        </span>
                      </div>

                      <div className="flex items-center space-x-2">
                        {job.is_assigned_to_me === false && (
                          <span className="inline-flex items-center text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md">
                            {lang === 'hi' ? 'नया काम (असाइन नहीं)' : 'Unassigned'}
                          </span>
                        )}
                        {isHighPriority && (
                          <span className="inline-flex items-center space-x-1 text-xs font-black text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-md">
                            <Flame className="w-3.5 h-3.5 text-rose-600" />
                            <span>{t.priorityHigh}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Customer & Machine Details */}
                    <div className="pt-3 pb-3 space-y-2.5">
                      {/* Machine Brand & Model */}
                      <div className="flex items-start space-x-2.5">
                        <Cpu className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
                        <div>
                          <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider">
                            {t.machineName}
                          </p>
                          <p className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                            {job.machine_brand} <span className="font-semibold text-slate-700">{job.machine_model}</span>
                          </p>
                        </div>
                      </div>

                      {/* Customer Name (Strictly no phone/email exposed) */}
                      <div className="flex items-start space-x-2.5">
                        <User className="w-5 h-5 text-slate-500 mt-0.5 flex-shrink-0" />
                        <div>
                          <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider">
                            {t.customerName}
                          </p>
                          <p className="text-sm font-bold text-slate-800">
                            {job.customer_name}
                          </p>
                        </div>
                      </div>

                      {/* Customer Reported Problem */}
                      <div className="bg-amber-50 rounded-xl p-3 border border-amber-200 text-xs sm:text-sm">
                        <p className="font-bold text-amber-900 flex items-center space-x-1">
                          <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                          <span>{t.problem}:</span>
                        </p>
                        <p className="text-amber-950 font-medium mt-1 leading-relaxed">
                          {job.reported_problem}
                        </p>
                      </div>

                      {/* Status Display Pill */}
                      <div className="flex items-center space-x-2 pt-1">
                        <span className="text-xs text-slate-500 font-semibold">
                          {t.status}:
                        </span>
                        <span className={`inline-flex items-center text-xs px-2.5 py-1 rounded-md border ${statusDisplay.color}`}>
                          {statusDisplay.label}
                        </span>
                      </div>
                    </div>

                    {/* Single Big Action Button (min 48px height for thumbs) */}
                    <div className="pt-2">
                      {job.is_assigned_to_me === false ? (
                        <button
                          type="button"
                          disabled={claimingJobId === job.id}
                          onClick={() => handleTakeJob(job.id)}
                          className="w-full min-h-[48px] bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 disabled:opacity-60 text-white rounded-xl font-bold text-base flex items-center justify-center space-x-2 shadow-sm transition-all focus:outline-none focus:ring-4 focus:ring-emerald-300"
                        >
                          <CheckCircle2 className="w-5 h-5" />
                          <span>
                            {claimingJobId === job.id
                              ? lang === 'hi'
                                ? 'काम असाइन हो रहा है...'
                                : 'Taking Job...'
                              : lang === 'hi'
                                ? 'काम लें (Take Job)'
                                : 'Take Job'}
                          </span>
                          <ArrowRight className="w-5 h-5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => navigate(`/technician/jobs/${job.id}`)}
                          className="w-full min-h-[48px] bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl font-bold text-base flex items-center justify-center space-x-2 shadow-sm transition-all focus:outline-none focus:ring-4 focus:ring-blue-300"
                        >
                          <Wrench className="w-5 h-5" />
                          <span>{t.viewJobButton}</span>
                          <ArrowRight className="w-5 h-5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Informational Office Workflow Notice (Non-clickable) */}
        <section className="mt-8 mb-6 bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs text-slate-700 flex items-start space-x-2.5">
          <ShieldCheck className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
          <p className="leading-relaxed font-medium">
            {t.officeWorkflowNotice}
          </p>
        </section>
      </main>
    </div>
  );
};
