import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  ArrowLeft, 
  Cpu, 
  User, 
  AlertTriangle, 
  CheckCircle2, 
  Mic, 
  MicOff, 
  Send, 
  Languages, 
  Wrench, 
  Clock, 
  Package, 
  FileText,
  AlertCircle,
  RefreshCw,
  History,
  ShieldCheck,
  Info,
  Plus,
  Trash2
} from 'lucide-react';
import { TRANSLATIONS } from '../services/technicianTranslations';
import type { Language, Translations } from '../services/technicianTranslations';
import { technicianService } from '../services/technicianService';
import type { 
  TechnicianJobDetail, 
  ServiceRequestStatus,
  TechnicianWorkUpdateInput
} from '../types';

export const TechnicianJobDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  // Language state (default Simple Hindi)
  const [lang, setLang] = useState<Language>('hi');
  const t: Translations = TRANSLATIONS[lang];

  // Job data
  const [job, setJob] = useState<TechnicianJobDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Workflow Form State
  const [selectedNextStatus, setSelectedNextStatus] = useState<ServiceRequestStatus | 'keep'>('keep');
  const [workNotes, setWorkNotes] = useState<string>('');
  const [diagnosisNotes, setDiagnosisNotes] = useState<string>('');
  const [partRows, setPartRows] = useState<Array<{ part_name: string; qty: number }>>([
    { part_name: '', qty: 1 },
  ]);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  
  // Speech-to-Text State
  const [isListening, setIsListening] = useState<boolean>(false);
  const [speechSupported, setSpeechSupported] = useState<boolean>(true);
  const recognitionRef = useRef<any>(null);

  // Modal & feedback states
  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);
  const [submittedFeedback, setSubmittedFeedback] = useState<boolean>(false);

  // Fetch job
  const fetchJobDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);

    try {
      const data = await technicianService.getTechnicianJobById(id);
      setJob(data);
      setWorkNotes(data.technician_notes || '');
      
      // Load structured spare parts (supports object[], string[], or string)
      if (Array.isArray(data.required_parts) && data.required_parts.length > 0) {
        const parsed = data.required_parts
          .map((p: any) => {
            if (typeof p === 'string') {
              return { part_name: p.trim(), qty: 1 };
            }
            if (p && typeof p === 'object') {
              return {
                part_name: String(p.part_name || p.name || '').trim(),
                qty: Math.max(1, Number(p.qty || p.quantity) || 1),
              };
            }
            return null;
          })
          .filter((x: { part_name: string; qty: number } | null): x is { part_name: string; qty: number } => Boolean(x && x.part_name));
        setPartRows(parsed.length > 0 ? parsed : [{ part_name: '', qty: 1 }]);
      } else if (typeof data.required_parts === 'string' && data.required_parts.trim()) {
        const parsed = data.required_parts
          .split(',')
          .map((p) => p.trim())
          .filter(Boolean)
          .map((p) => ({ part_name: p, qty: 1 }));
        setPartRows(parsed.length > 0 ? parsed : [{ part_name: '', qty: 1 }]);
      } else {
        setPartRows([{ part_name: '', qty: 1 }]);
      }

      // Default next status option along the simplified 4-step workflow
      if (data.status === 'received') {
        setSelectedNextStatus('diagnosing');
      } else if (data.status === 'diagnosing') {
        setSelectedNextStatus('repairing');
      } else if (data.status === 'repairing' || data.status === 'approved' || data.status === 'waiting_parts' || data.status === 'testing') {
        setSelectedNextStatus('ready_for_delivery');
      } else if (data.status === 'ready_for_delivery') {
        setSelectedNextStatus('delivered');
      } else {
        setSelectedNextStatus('keep');
      }
    } catch (err: any) {
      console.error('Failed to load job details:', err);
      setError(
        err?.message ||
        (lang === 'hi' ? 'यह काम लोड नहीं किया जा सका।' : 'Failed to load this job details.')
      );
    } finally {
      setLoading(false);
    }
  }, [id, lang]);

  useEffect(() => {
    fetchJobDetail();
  }, [fetchJobDetail]);

  // Setup Web Speech API for Hindi / English
  useEffect(() => {
    const SpeechRecognition = 
      (window as any).SpeechRecognition || 
      (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setSpeechSupported(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';

      recognition.onresult = (event: any) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        if (transcript) {
          setWorkNotes((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };

      recognition.onerror = () => {
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
    } catch {
      setSpeechSupported(false);
    }
  }, [lang]);

  const toggleSpeechRecognition = () => {
    if (!speechSupported || !recognitionRef.current) return;

    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      try {
        recognitionRef.current.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
        recognitionRef.current.start();
        setIsListening(true);
      } catch (err) {
        console.warn('Speech recognition error:', err);
        setIsListening(false);
      }
    }
  };

  // Status badge display
  const statusBadge = useMemo(() => {
    if (!job) return { label: '', color: '' };
    switch (job.status) {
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
        return { label: job.status, color: 'bg-slate-100 text-slate-800 border-slate-300' };
    }
  }, [job, t]);

  // Step-by-step status options in Step 2:
  // 1) received -> Diagnosis
  // 2) diagnosing -> Repairing
  // 3) repairing (or approved/waiting_parts/testing) -> Ready for Delivery OR Repairing Remaining
  // 4) ready_for_delivery -> Delivered
  const transitionOptions = useMemo(() => {
    if (!job) return [];
    const list: Array<{ value: ServiceRequestStatus | 'keep'; label: string; icon: any }> = [];

    switch (job.status) {
      case 'received':
        list.push({
          value: 'diagnosing',
          label: lang === 'hi' ? 'जाँच शुरू करें (Diagnosis)' : 'Diagnosis',
          icon: Clock,
        });
        list.push({
          value: 'keep',
          label: lang === 'hi' ? 'स्थिति न बदलें (केवल नोट्स/पार्ट्स जोड़ें)' : 'Keep Status (Add Notes/Parts Only)',
          icon: FileText,
        });
        break;

      case 'diagnosing':
        list.push({
          value: 'repairing',
          label: lang === 'hi' ? 'मरम्मत शुरू करें (Repairing)' : 'Repairing',
          icon: Wrench,
        });
        list.push({
          value: 'keep',
          label: lang === 'hi' ? 'जाँच जारी रखें (केवल नोट्स/पार्ट्स जोड़ें)' : 'Keep Diagnosing (Add Notes/Parts Only)',
          icon: FileText,
        });
        break;

      case 'estimated':
        list.push({
          value: 'keep',
          label:
            lang === 'hi'
              ? 'ग्राहक स्वीकृति की प्रतीक्षा (केवल नोट्स/पार्ट्स जोड़ें)'
              : 'Awaiting Customer Approval (Add Notes/Parts Only)',
          icon: FileText,
        });
        break;

      case 'approved':
      case 'waiting_parts':
      case 'testing':
      case 'repairing':
        list.push({
          value: 'ready_for_delivery',
          label: lang === 'hi' ? 'डिलीवरी के लिए तैयार (Ready for Delivery)' : 'Ready for Delivery',
          icon: Package,
        });
        list.push({
          value: job.status === 'repairing' ? 'keep' : 'repairing',
          label: lang === 'hi' ? 'मरम्मत बाकी है (Repairing Remaining)' : 'Repairing Remaining',
          icon: Wrench,
        });
        break;

      case 'ready_for_delivery':
        list.push({
          value: 'delivered',
          label: lang === 'hi' ? 'डिलीवर हो गई (Delivered)' : 'Delivered',
          icon: CheckCircle2,
        });
        list.push({
          value: 'keep',
          label: lang === 'hi' ? 'स्थिति न बदलें (केवल नोट्स/पार्ट्स जोड़ें)' : 'Keep Status (Add Notes/Parts Only)',
          icon: FileText,
        });
        break;

      default:
        list.push({
          value: 'keep',
          label: lang === 'hi' ? 'काम पूरा या बंद हो चुका है' : 'Job is finished or closed',
          icon: CheckCircle2,
        });
        break;
    }

    return list;
  }, [job, lang]);

  // Submission handler
  const handleConfirmSubmit = async () => {
    if (!job) return;
    setSubmitting(true);
    setSubmitError(null);

    const partsList = partRows
      .map((r) => ({
        part_name: r.part_name.trim(),
        qty: Math.max(1, Number(r.qty) || 1),
      }))
      .filter((r) => r.part_name.length > 0);

    const payload: TechnicianWorkUpdateInput = {
      technician_notes: workNotes.trim() || null,
      diagnosis_notes: diagnosisNotes.trim() || null,
      required_parts: partsList.length > 0 ? partsList : null,
      status: selectedNextStatus !== 'keep' ? selectedNextStatus : null,
    };

    // Make sure at least one valid field is provided
    if (
      !payload.technician_notes &&
      !payload.diagnosis_notes &&
      !payload.required_parts &&
      !payload.status
    ) {
      setSubmitError(
        lang === 'hi'
          ? 'कृपया कम से कम नोट्स, आवश्यक पार्ट्स या स्थिति का चयन करें।'
          : 'Please provide at least work notes, required parts, or a status update.'
      );
      setSubmitting(false);
      return;
    }

    try {
      const updatedJob = await technicianService.updateTechnicianWork(job.id, payload);
      setJob(updatedJob);
      setSubmittedFeedback(true);
      setShowConfirmModal(false);
      setSubmitError(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      console.error('Failed to submit work update:', err);
      setSubmitError(
        err?.message ||
        (lang === 'hi'
          ? 'अपडेट सबमिट करने में विफल। कृपया पुनः प्रयास करें।'
          : 'Failed to submit update. Please check inputs and try again.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white p-6 rounded-2xl shadow-sm text-center">
          <RefreshCw className="w-8 h-8 text-blue-600 animate-spin mx-auto mb-2" />
          <p className="text-sm font-bold text-slate-700">
            {lang === 'hi' ? 'काम का विवरण लोड हो रहा है...' : 'Loading job details...'}
          </p>
        </div>
      </div>
    );
  }

  if (error || !job) {
    return (
      <div className="min-h-screen bg-slate-100 p-4 flex flex-col items-center justify-center">
        <div className="bg-white p-6 rounded-2xl shadow-sm text-center max-w-sm w-full">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-slate-900">
            {lang === 'hi' ? 'काम नहीं मिला' : 'Job Not Found'}
          </h2>
          <p className="text-xs text-slate-500 mt-1 mb-4">
            {error || (lang === 'hi' ? 'यह सर्विस जॉब आपको असाइन नहीं है या मौजूद नहीं है।' : 'This job is not assigned to you or does not exist.')}
          </p>
          <button
            type="button"
            onClick={() => navigate('/technician')}
            className="w-full min-h-[48px] bg-blue-600 text-white font-bold rounded-xl"
          >
            {t.backButton}
          </button>
        </div>
      </div>
    );
  }

  const isTerminalStatus = ['delivered', 'cancelled'].includes(job.status);

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 antialiased font-sans pb-24">
      {/* Top Mobile-Friendly Sticky Navigation */}
      <header className="sticky top-0 z-30 bg-slate-900 text-white shadow-md px-4 py-3 border-b border-slate-800">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate('/technician')}
            className="min-h-[44px] flex items-center space-x-1.5 bg-slate-800 hover:bg-slate-700 active:bg-slate-600 text-white px-3 py-1.5 rounded-xl text-sm font-bold border border-slate-700 transition"
          >
            <ArrowLeft className="w-5 h-5 text-white" />
            <span>{t.backButton}</span>
          </button>

          <div className="text-center">
            <span className="font-mono text-xs font-bold text-slate-300 block">
              {job.service_number}
            </span>
          </div>

          {/* Language Toggle */}
          <button
            type="button"
            onClick={() => setLang(lang === 'hi' ? 'en' : 'hi')}
            className="min-h-[44px] flex items-center space-x-1 bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 px-3 py-1.5 rounded-xl text-xs font-bold transition"
          >
            <Languages className="w-4 h-4 text-amber-400" />
            <span>{t.currentLangLabel}</span>
          </button>
        </div>
      </header>

      {/* Main Content Container - 360px to 430px mobile first */}
      <main className="max-w-xl mx-auto px-4 pt-4 sm:pt-6 space-y-4">
        {/* Success Feedback Alert after submission */}
        {submittedFeedback && (
          <div className="bg-emerald-50 border-2 border-emerald-400 rounded-2xl p-4 text-emerald-950 shadow-sm animate-fade-in">
            <div className="flex items-start space-x-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 flex-shrink-0 mt-0.5" />
              <div>
                <h3 className="font-bold text-base leading-tight">
                  {t.submitSuccessTitle}
                </h3>
                <p className="text-xs text-emerald-800 mt-1">
                  {t.submitSuccessDesc}
                </p>
                <div className="mt-2 bg-emerald-100/70 rounded-lg p-2 text-xs font-semibold text-emerald-900">
                  ✓ {lang === 'hi' ? 'लाइव सर्वर पर अपडेट सुरक्षित हो गया है' : 'Live server database updated successfully'}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Machine & Status Hero Card */}
        <section className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono font-bold text-slate-700 bg-slate-100 px-2 py-1 rounded">
              {job.service_number}
            </span>
            <span className={`text-xs px-2.5 py-1 rounded-md border ${statusBadge.color}`}>
              {statusBadge.label}
            </span>
          </div>

          <h1 className="text-xl sm:text-2xl font-black text-slate-900 mt-2 leading-tight">
            {job.machine_brand} {job.machine_model}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5 font-medium">
            {t.category}: {job.machine_category}
          </p>
        </section>

        {/* SECTION A: ग्राहक की जानकारी (Customer Information) */}
        {/* PRIVACY POLICY ENFORCED: No customer phone or email is displayed or requested */}
        <section className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-slate-200">
          <div className="flex items-center space-x-2 text-blue-600 pb-2 border-b border-slate-100 mb-3">
            <User className="w-5 h-5 flex-shrink-0" />
            <h2 className="text-base font-bold text-slate-900">
              {t.sectionA}
            </h2>
          </div>

          <div className="space-y-3">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                {t.customerName}
              </p>
              <p className="text-base font-bold text-slate-900">
                {job.customer?.full_name || 'N/A'}
              </p>
              {job.customer?.company_name && (
                <p className="text-xs text-slate-600 font-medium mt-0.5">
                  {job.customer.company_name}
                </p>
              )}
            </div>

            {/* Privacy indicator */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex items-center space-x-2 text-xs text-slate-600">
              <ShieldCheck className="w-4 h-4 text-blue-600 flex-shrink-0" />
              <span>
                {lang === 'hi' 
                  ? 'सुरक्षा नियम: ग्राहक संपर्क विवरण केवल ऑफ़िस द्वारा प्रबंधित किया जाता है।' 
                  : 'Privacy rule: Customer direct contact details are managed exclusively by office.'}
              </span>
            </div>
          </div>
        </section>

        {/* SECTION B: मशीन की जानकारी (Machine Information) */}
        <section className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-slate-200">
          <div className="flex items-center space-x-2 text-blue-600 pb-2 border-b border-slate-100 mb-3">
            <Cpu className="w-5 h-5 flex-shrink-0" />
            <h2 className="text-base font-bold text-slate-900">
              {t.sectionB}
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                ब्रांड / Brand
              </p>
              <p className="font-bold text-slate-800">{job.machine_brand}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                मॉडल / Model
              </p>
              <p className="font-bold text-slate-800">{job.machine_model}</p>
            </div>
            <div className="col-span-2 pt-2 border-t border-slate-100">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                {t.serialNumber}
              </p>
              <p className="font-mono font-bold text-slate-900">
                {job.machine_serial_number || 'N/A (लागू नहीं)'}
              </p>
            </div>
            {job.accessories_received && (
              <div className="col-span-2 pt-2 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  साथ में आए सामान / Accessories Received
                </p>
                <p className="text-slate-800 font-medium text-xs mt-0.5">
                  {job.accessories_received}
                </p>
              </div>
            )}
            {job.condition_notes && (
              <div className="col-span-2 pt-2 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  मशीन की भौतिक स्थिति / Condition Notes
                </p>
                <p className="text-slate-800 font-medium text-xs mt-0.5">
                  {job.condition_notes}
                </p>
              </div>
            )}
          </div>
        </section>

        {/* SECTION C: ग्राहक की समस्या (Customer Problem) */}
        <section className="bg-amber-50 rounded-2xl p-4 sm:p-5 border-2 border-amber-300 shadow-sm">
          <div className="flex items-center space-x-2 text-amber-800 mb-2">
            <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0" />
            <h2 className="text-base font-bold text-amber-950">
              {t.sectionC}
            </h2>
          </div>
          <p className="text-base font-semibold text-amber-950 leading-relaxed bg-white/70 p-3 rounded-xl border border-amber-200">
            "{job.reported_problem}"
          </p>
        </section>

        {/* SECTION D: वर्तमान तकनीशियन नोट्स व इतिहास (Status & Notes) */}
        {(job.technician_notes || (job.status_history && job.status_history.length > 0)) && (
          <section className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-slate-200">
            <div className="flex items-center space-x-2 text-blue-600 pb-2 border-b border-slate-100 mb-3">
              <History className="w-5 h-5 flex-shrink-0" />
              <h2 className="text-base font-bold text-slate-900">
                {lang === 'hi' ? 'पूर्व प्रगति व नोट्स' : 'Previous Progress & Notes'}
              </h2>
            </div>

            {job.technician_notes && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 mb-3">
                <p className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">
                  {t.previousNotesTitle}
                </p>
                <p className="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                  {job.technician_notes}
                </p>
              </div>
            )}

            {job.status_history && job.status_history.length > 0 && (
              <div className="space-y-2 mt-2">
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  {lang === 'hi' ? 'स्थिति का इतिहास' : 'Status History'}
                </p>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {job.status_history.map((entry) => (
                    <div key={entry.id} className="text-xs bg-slate-50 p-2 rounded-lg border border-slate-200 flex items-start justify-between">
                      <div>
                        <span className="font-bold text-slate-800">{entry.to_status}</span>
                        {entry.internal_notes && (
                          <p className="text-slate-600 mt-0.5">{entry.internal_notes}</p>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 whitespace-nowrap ml-2">
                        {new Date(entry.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* SECTION E: काम की जानकारी (Guided Repair Workflow) */}
        {!isTerminalStatus ? (
          <section className="bg-white rounded-2xl p-4 sm:p-5 shadow-md border-2 border-blue-500">
            <div className="flex items-center space-x-2 text-blue-700 pb-2 border-b border-blue-100 mb-4">
              <Wrench className="w-6 h-6 flex-shrink-0" />
              <div>
                <h2 className="text-lg font-black text-slate-900">
                  {t.sectionE}
                </h2>
                <p className="text-xs text-blue-600 font-semibold">
                  {t.workflowTitle}
                </p>
              </div>
            </div>

            <div className="space-y-5">
              {/* Step 1: Inspection notice */}
              <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
                <p className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  {t.step1Title}
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  {t.step1Desc}
                </p>
              </div>

              {/* Step 2: Choose Next Status (Allowed transitions for workshop) */}
              <div>
                <label className="block text-sm font-extrabold text-slate-900 mb-2">
                  {t.step2Title}
                </label>

                <div className="space-y-2.5">
                  {transitionOptions.map((opt) => {
                    const isSelected = selectedNextStatus === opt.value;
                    const IconComp = opt.icon;

                    return (
                      <button
                        key={String(opt.value)}
                        type="button"
                        onClick={() => setSelectedNextStatus(opt.value)}
                        className={`w-full text-left min-h-[48px] p-3.5 rounded-xl border-2 flex items-center justify-between transition-all ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50 text-blue-950 font-bold shadow-sm'
                            : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        <div className="flex items-center space-x-3">
                          <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                            isSelected ? 'border-blue-600 bg-blue-600' : 'border-slate-400'
                          }`}>
                            {isSelected && (
                              <div className="w-2 h-2 rounded-full bg-white" />
                            )}
                          </div>
                          <span className="text-sm font-bold">
                            {opt.label}
                          </span>
                        </div>
                        <IconComp className={`w-5 h-5 ${isSelected ? 'text-blue-600' : 'text-slate-300'}`} />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Diagnosis Findings Notes */}
              <div>
                <label htmlFor="diag-notes" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  {lang === 'hi' ? 'जाँच का निष्कर्ष (Diagnosis Findings)' : 'Diagnosis Findings'}
                </label>
                <textarea
                  id="diag-notes"
                  rows={2}
                  value={diagnosisNotes}
                  onChange={(e) => setDiagnosisNotes(e.target.value)}
                  placeholder={lang === 'hi' ? 'उदा. वाइंडिंग जली हुई है, बेयरिंग जाम है...' : 'e.g. Winding burnt, bearing seized...'}
                  className="w-full rounded-xl border border-slate-300 p-3 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 leading-relaxed shadow-inner"
                />
              </div>

              {/* Step 3: Work Notes Input + Voice Mic Input */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="work-notes" className="text-sm font-extrabold text-slate-900">
                    {t.step3Title}
                  </label>
                </div>

                {/* Big Voice Input Button */}
                {speechSupported && (
                  <div className="mb-2">
                    <button
                      type="button"
                      onClick={toggleSpeechRecognition}
                      className={`w-full min-h-[48px] rounded-xl font-bold text-sm flex items-center justify-center space-x-2 transition-all ${
                        isListening
                          ? 'bg-rose-600 text-white animate-pulse shadow-md ring-4 ring-rose-200'
                          : 'bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-800 border border-slate-300'
                      }`}
                    >
                      {isListening ? (
                        <>
                          <MicOff className="w-5 h-5" />
                          <span>{t.speechListening} ({t.speechStop})</span>
                        </>
                      ) : (
                        <>
                          <Mic className="w-5 h-5 text-blue-600" />
                          <span>{t.speechStart}</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {/* Textarea for manual editing */}
                <textarea
                  id="work-notes"
                  rows={4}
                  value={workNotes}
                  onChange={(e) => setWorkNotes(e.target.value)}
                  placeholder={t.step3Placeholder}
                  className="w-full rounded-xl border border-slate-300 p-3 text-base font-medium text-slate-900 focus:outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-500 leading-relaxed shadow-inner"
                />
              </div>

              {/* Required Spare Parts structured input: Name of Part & No. of Parts */}
              <div className="bg-purple-50 border border-purple-200 rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="block text-xs font-bold uppercase tracking-wider text-purple-950">
                    {lang === 'hi' ? 'ज़रूरी स्पेयर पार्ट्स (नाम और संख्या)' : 'Spare Parts (Name & No. of Parts)'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPartRows((prev) => [...prev, { part_name: '', qty: 1 }])}
                    className="inline-flex items-center space-x-1 text-xs font-bold text-purple-700 hover:text-purple-900 bg-white border border-purple-300 px-2.5 py-1 rounded-lg"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{lang === 'hi' ? 'पार्ट जोड़ें' : 'Add Part'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-12 gap-2 text-[11px] font-bold text-purple-900 px-0.5">
                  <div className="col-span-8">{lang === 'hi' ? 'पार्ट का नाम' : 'Name of Part'}</div>
                  <div className="col-span-3 text-center">{lang === 'hi' ? 'संख्या' : 'No. of Parts'}</div>
                  <div className="col-span-1" />
                </div>

                <div className="space-y-2">
                  {partRows.map((row, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={row.part_name}
                        onChange={(e) =>
                          setPartRows((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, part_name: e.target.value } : item))
                          )
                        }
                        placeholder={lang === 'hi' ? 'जैसे: रोटरी हुक, बेयरिंग' : 'e.g. Rotary Hook, Bearing'}
                        className="col-span-8 min-h-[44px] rounded-xl border border-purple-300 px-3 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500 bg-white"
                      />
                      <input
                        type="number"
                        min={1}
                        value={row.qty}
                        onChange={(e) =>
                          setPartRows((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, qty: Math.max(1, parseInt(e.target.value || '1', 10) || 1) } : item
                            )
                          )
                        }
                        className="col-span-3 min-h-[44px] rounded-xl border border-purple-300 px-2 text-sm font-bold text-center text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500 bg-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setPartRows((prev) =>
                            prev.length > 1 ? prev.filter((_, i) => i !== idx) : [{ part_name: '', qty: 1 }]
                          )
                        }
                        className="col-span-1 flex items-center justify-center min-h-[44px] text-rose-500 hover:text-rose-700"
                        title={lang === 'hi' ? 'हटाएँ' : 'Remove'}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Error feedback */}
              {submitError && (
                <div className="bg-rose-50 border border-rose-300 text-rose-900 text-xs p-3 rounded-xl flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Step 4: Submit Button (min 48px height, large primary action) */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowConfirmModal(true)}
                  disabled={submitting}
                  className="w-full min-h-[52px] bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl font-black text-base flex items-center justify-center space-x-2 shadow-lg transition-all focus:outline-none focus:ring-4 focus:ring-blue-300 disabled:opacity-50"
                >
                  <Send className="w-5 h-5" />
                  <span>{submitting ? (lang === 'hi' ? 'जमा हो रहा है...' : 'Submitting...') : t.submitButton}</span>
                </button>
              </div>
            </div>
          </section>
        ) : (
          <section className="bg-slate-100 rounded-2xl p-5 border border-slate-300 text-center">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto mb-2" />
            <h3 className="text-base font-bold text-slate-900">
              {lang === 'hi' ? 'यह काम वर्कशॉप से पूरा हो चुका है' : 'This job is completed or delivered'}
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              {lang === 'hi' 
                ? 'आगे की प्रक्रिया (बिलिंग, डिलीवरी) ऑफ़िस द्वारा की जाती है।' 
                : 'Further actions (billing, customer handover) are processed by the office.'}
            </p>
          </section>
        )}

        {/* Informational Office Workflow Notice (Non-clickable) */}
        <section className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs text-slate-700 flex items-start space-x-2.5">
          <Info className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
          <p className="leading-relaxed font-medium">
            {t.officeWorkflowNotice}
          </p>
        </section>
      </main>

      {/* Confirmation Modal before Submit */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 animate-scale-in">
            <div className="w-12 h-12 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center mx-auto mb-3">
              <Send className="w-6 h-6" />
            </div>

            <h3 className="text-lg font-black text-center text-slate-900 leading-tight">
              {t.confirmTitle}
            </h3>
            <p className="text-xs text-center text-slate-600 mt-2 leading-relaxed">
              {t.confirmMessage}
            </p>

            <div className="mt-5 space-y-2">
              <button
                type="button"
                onClick={handleConfirmSubmit}
                disabled={submitting}
                className="w-full min-h-[48px] bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold rounded-xl text-base shadow-sm disabled:opacity-50"
              >
                {submitting ? (lang === 'hi' ? 'जमा हो रहा है...' : 'Submitting...') : t.confirmSubmit}
              </button>

              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                disabled={submitting}
                className="w-full min-h-[48px] bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-sm"
              >
                {t.confirmCancel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
