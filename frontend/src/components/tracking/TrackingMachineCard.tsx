import React from 'react';
import { Cpu, Tag, Hash, Layers } from 'lucide-react';
import type { PublicTrackingRecord } from '../../services/publicTracking';
import type { TrackingTranslations } from '../../services/trackingTranslations';

interface TrackingMachineCardProps {
  record: PublicTrackingRecord;
  t: TrackingTranslations;
}

export const TrackingMachineCard: React.FC<TrackingMachineCardProps> = ({
  record,
  t,
}) => {
  return (
    <section className="bg-white rounded-2xl p-4 sm:p-6 shadow-sm border border-slate-200">
      <div className="flex items-center space-x-2 text-slate-800 pb-3 border-b border-slate-100 mb-4">
        <Cpu className="w-5 h-5 text-blue-600 flex-shrink-0" />
        <h3 className="text-base font-bold text-slate-900">
          {t.machineInfoTitle}
        </h3>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs sm:text-sm">
        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
          <span className="flex items-center space-x-1 text-slate-500 font-semibold text-[11px] uppercase tracking-wider mb-1">
            <Layers className="w-3.5 h-3.5" />
            <span>{t.categoryLabel}</span>
          </span>
          <p className="font-bold text-slate-800">{record.machineCategory}</p>
        </div>

        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
          <span className="flex items-center space-x-1 text-slate-500 font-semibold text-[11px] uppercase tracking-wider mb-1">
            <Tag className="w-3.5 h-3.5" />
            <span>{t.brandLabel}</span>
          </span>
          <p className="font-bold text-slate-800">{record.machineBrand}</p>
        </div>

        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
          <span className="flex items-center space-x-1 text-slate-500 font-semibold text-[11px] uppercase tracking-wider mb-1">
            <Tag className="w-3.5 h-3.5" />
            <span>{t.modelLabel}</span>
          </span>
          <p className="font-bold text-slate-800">{record.machineModel}</p>
        </div>

        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
          <span className="flex items-center space-x-1 text-slate-500 font-semibold text-[11px] uppercase tracking-wider mb-1">
            <Hash className="w-3.5 h-3.5" />
            <span>{t.serialNumberLabel}</span>
          </span>
          <p className="font-mono font-bold text-slate-800">
            {record.serialNumber ? record.serialNumber : t.notAvailable}
          </p>
        </div>
      </div>
    </section>
  );
};
