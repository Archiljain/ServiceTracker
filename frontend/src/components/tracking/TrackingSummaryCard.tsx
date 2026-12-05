import React from 'react';
import { 
  FileText, 
  Calendar, 
  Clock, 
  ShieldCheck, 
  User, 
  Phone 
} from 'lucide-react';
import type { PublicTrackingRecord } from '../../services/publicTracking';
import type { TrackingLanguage, TrackingTranslations } from '../../services/trackingTranslations';

interface TrackingSummaryCardProps {
  record: PublicTrackingRecord;
  lang: TrackingLanguage;
  t: TrackingTranslations;
}

export const TrackingSummaryCard: React.FC<TrackingSummaryCardProps> = ({
  record,
  t,
}) => {
  // Format current status badge
  const getStatusBadge = () => {
    switch (record.status) {
      case 'received':
        return {
          label: t.stageReceived,
          className: 'bg-slate-100 text-slate-800 border-slate-300',
        };
      case 'diagnosing':
        return {
          label: t.stageDiagnosing,
          className: 'bg-blue-100 text-blue-900 border-blue-300 font-bold',
        };
      case 'estimated':
        return {
          label: t.stageEstimated,
          className: 'bg-indigo-100 text-indigo-900 border-indigo-300 font-bold',
        };
      case 'approved':
        return {
          label: t.stageApproved,
          className: 'bg-teal-100 text-teal-900 border-teal-300 font-bold',
        };
      case 'repairing':
        return {
          label: t.stageRepairing,
          className: 'bg-amber-100 text-amber-900 border-amber-300 font-bold',
        };
      case 'waiting_parts':
        return {
          label: record.status === 'waiting_parts' ? 'Waiting for Parts' : t.stageRepairing,
          className: 'bg-orange-100 text-orange-900 border-orange-300 font-bold',
        };
      case 'testing':
        return {
          label: t.stageTesting,
          className: 'bg-cyan-100 text-cyan-900 border-cyan-300 font-bold',
        };
      case 'ready_for_delivery':
        return {
          label: t.stageReadyForDelivery,
          className: 'bg-emerald-100 text-emerald-900 border-emerald-300 font-bold',
        };
      case 'delivered':
        return {
          label: t.stageDelivered,
          className: 'bg-green-100 text-green-900 border-green-300 font-bold',
        };
      case 'cancelled':
        return {
          label: t.stageCancelled,
          className: 'bg-rose-100 text-rose-900 border-rose-300 font-bold',
        };
      default:
        return {
          label: record.status,
          className: 'bg-slate-100 text-slate-800 border-slate-300',
        };
    }
  };

  const badge = getStatusBadge();

  return (
    <section className="bg-white rounded-2xl p-4 sm:p-6 shadow-sm border border-slate-200">
      {/* Top Bar: Service ID & Current Status Badge */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
            <FileText className="w-4 h-4" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              {t.serviceIdLabel}
            </span>
            <span className="font-mono text-base font-black text-slate-900">
              {record.serviceId}
            </span>
          </div>
        </div>

        <span
          className={`inline-flex items-center px-3 py-1 rounded-full text-xs border shadow-2xs ${badge.className}`}
        >
          {badge.label}
        </span>
      </div>

      {/* Main Machine Title */}
      <div className="pt-4">
        <span className="text-xs font-bold uppercase tracking-wider text-blue-600 block mb-0.5">
          {t.machineLabel}
        </span>
        <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-snug">
          {record.machineBrand} {record.machineModel}
        </h2>
      </div>

      {/* Key Metadata Grid */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 mt-4 pt-4 border-t border-slate-100 text-xs sm:text-sm">
        <div className="space-y-1">
          <span className="flex items-center space-x-1 text-slate-500 font-semibold text-[11px] uppercase tracking-wider">
            <Calendar className="w-3.5 h-3.5" />
            <span>{t.dateReceivedLabel}</span>
          </span>
          <p className="font-bold text-slate-800">{record.dateReceived}</p>
        </div>

        <div className="space-y-1">
          <span className="flex items-center space-x-1 text-slate-500 font-semibold text-[11px] uppercase tracking-wider">
            <Clock className="w-3.5 h-3.5" />
            <span>{t.lastUpdatedLabel}</span>
          </span>
          <p className="font-bold text-slate-800">{record.lastUpdated}</p>
        </div>

        <div className="space-y-1">
          <span className="flex items-center space-x-1 text-slate-500 font-semibold text-[11px] uppercase tracking-wider">
            <User className="w-3.5 h-3.5" />
            <span>{t.customerNameLabel}</span>
          </span>
          <p className="font-medium text-slate-800">{record.customerName}</p>
        </div>

        <div className="space-y-1">
          <span className="flex items-center space-x-1 text-slate-500 font-semibold text-[11px] uppercase tracking-wider">
            <Phone className="w-3.5 h-3.5" />
            <span>{t.phoneLabel}</span>
          </span>
          <p className="font-mono font-medium text-slate-700">{record.maskedPhone}</p>
        </div>
      </div>

      {/* Privacy Guarantee Note */}
      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center space-x-2 text-[11px] text-slate-500">
        <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
        <span>
          Customer privacy protected • Phone masked • No sensitive data exposed
        </span>
      </div>
    </section>
  );
};
