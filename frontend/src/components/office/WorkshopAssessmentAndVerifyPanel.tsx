import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Wrench,
  Package,
  ClipboardCheck,
} from 'lucide-react';
import { serviceRequestService } from '../../services/serviceRequest';
import type { ServiceRequestDetailResponse } from '../../types';

interface WorkshopAssessmentAndVerifyPanelProps {
  request: ServiceRequestDetailResponse;
  isOfficeOrAdmin: boolean;
  onRefreshAll: () => Promise<void>;
}

export const WorkshopAssessmentAndVerifyPanel: React.FC<WorkshopAssessmentAndVerifyPanelProps> = ({
  request,
  isOfficeOrAdmin,
  onRefreshAll,
}) => {
  const [showVerifyForm, setShowVerifyForm] = useState(false);
  const [finalCharges, setFinalCharges] = useState<string>(
    request.final_charges !== null && request.final_charges !== undefined
      ? String(request.final_charges)
      : request.estimated_cost !== null && request.estimated_cost !== undefined
      ? String(request.estimated_cost)
      : ''
  );
  const [customerProgressUpdate, setCustomerProgressUpdate] = useState<string>('');
  const [internalNotes, setInternalNotes] = useState<string>('');
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifySuccess, setVerifySuccess] = useState<string | null>(null);

  useEffect(() => {
    if (request.final_charges !== null && request.final_charges !== undefined) {
      setFinalCharges(String(request.final_charges));
    } else if (request.estimated_cost !== null && request.estimated_cost !== undefined) {
      setFinalCharges(String(request.estimated_cost));
    }
  }, [request.final_charges, request.estimated_cost]);

  // Extract diagnosis lines vs work notes from technician_notes cleanly
  const noteLines = (request.technician_notes || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const diagnosisLines = noteLines
    .filter((l) => l.startsWith('[Diagnosis]'))
    .map((l) => l.replace(/^\[Diagnosis\]\s*/i, ''));
  const workNotesLines = noteLines.filter((l) => !l.startsWith('[Diagnosis]'));

  // Normalize required_parts (supports string[], object[], or string)
  const partsList: string[] = Array.isArray(request.required_parts)
    ? request.required_parts.map((part: any) =>
        typeof part === 'string'
          ? part
          : part?.part_name
          ? `${part.part_name}${part.part_number ? ` (${part.part_number})` : ''}${
              part.qty ? ` × ${part.qty}` : ''
            }`
          : JSON.stringify(part)
      )
    : typeof request.required_parts === 'string' && request.required_parts.trim()
    ? request.required_parts
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean)
    : [];

  const isVerified = Boolean(request.verified_at);
  const verificationHistory = request.status_history?.find(
    (h) => h.to_status === 'ready_for_delivery'
  );
  const canVerify = isOfficeOrAdmin && request.status === 'testing';

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canVerify) return;

    let parsedFinalCharges: string | null = null;
    if (finalCharges.trim() !== '') {
      const numeric = Number(finalCharges);
      if (Number.isNaN(numeric) || numeric < 0) {
        setVerifyError('Final charges must be a valid non-negative amount.');
        return;
      }
      parsedFinalCharges = numeric.toFixed(2);
    }

    setIsVerifying(true);
    setVerifyError(null);
    setVerifySuccess(null);

    try {
      await serviceRequestService.verifyServiceRequest(request.id, {
        final_charges: parsedFinalCharges,
        customer_progress_update: customerProgressUpdate.trim() || null,
        internal_notes: internalNotes.trim() || null,
      });

      await onRefreshAll();
      setShowVerifyForm(false);
      setCustomerProgressUpdate('');
      setInternalNotes('');
      setVerifySuccess('Repair verified and machine marked Ready for Delivery.');
    } catch (err: any) {
      setVerifyError(err?.message || 'Failed to verify completed repair.');
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div className="flex items-center space-x-2 text-slate-800 font-semibold">
          <ShieldCheck className="w-4 h-4 text-blue-600" />
          <h2 className="text-sm uppercase tracking-wider">
            Diagnosis, Workshop Progress & Office Verification
          </h2>
        </div>
        <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
          Status: {request.status.replace(/_/g, ' ')}
        </span>
      </div>

      {verifySuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800 flex items-start space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
          <span>{verifySuccess}</span>
        </div>
      )}

      {/* Technician Diagnosis & Work Notes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="p-3.5 bg-slate-50 rounded border border-slate-200 space-y-1.5">
          <div className="font-semibold text-slate-700 flex items-center space-x-1.5">
            <Wrench className="w-3.5 h-3.5 text-blue-600" />
            <span>Technician Diagnosis</span>
          </div>
          {diagnosisLines.length > 0 ? (
            <ul className="space-y-1 text-slate-800 leading-relaxed list-disc list-inside">
              {diagnosisLines.map((line, idx) => (
                <li key={idx}>{line}</li>
              ))}
            </ul>
          ) : (
            <p className="text-slate-400 italic">No separate diagnosis notes logged yet.</p>
          )}
        </div>

        <div className="p-3.5 bg-slate-50 rounded border border-slate-200 space-y-1.5">
          <div className="font-semibold text-slate-700 flex items-center space-x-1.5">
            <ClipboardCheck className="w-3.5 h-3.5 text-blue-600" />
            <span>Technician Work Notes</span>
          </div>
          {workNotesLines.length > 0 ? (
            <div className="text-slate-800 whitespace-pre-wrap leading-relaxed">
              {workNotesLines.join('\n')}
            </div>
          ) : (
            <p className="text-slate-400 italic">No technician repair notes submitted yet.</p>
          )}
        </div>
      </div>

      {/* Required Parts */}
      <div className="text-xs space-y-1.5">
        <div className="font-semibold text-slate-700 flex items-center space-x-1.5">
          <Package className="w-3.5 h-3.5 text-slate-500" />
          <span>Required Spare Parts</span>
        </div>
        {partsList.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {partsList.map((part, idx) => (
              <span
                key={`${part}-${idx}`}
                className="px-2.5 py-1 bg-purple-50 text-purple-900 border border-purple-200 rounded font-medium"
              >
                {part}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-slate-400 italic">No spare parts logged by technician.</p>
        )}
      </div>

      {/* Office Verification Summary */}
      <div className="pt-3 border-t border-slate-100 text-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 p-3.5 rounded border border-slate-200">
          <div className="space-y-1">
            <div className="font-semibold text-slate-800">Office Quality Verification</div>
            {isVerified ? (
              <div className="text-emerald-700 flex items-center space-x-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                <span>
                  Verified on{' '}
                  {new Date(request.verified_at!).toLocaleString(undefined, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                  {verificationHistory?.changed_by_user?.full_name
                    ? ` by ${verificationHistory.changed_by_user.full_name}`
                    : ''}
                </span>
              </div>
            ) : request.status === 'testing' ? (
              <p className="text-purple-700 font-medium">
                Technician testing complete — awaiting office verification and final billing confirmation.
              </p>
            ) : (
              <p className="text-slate-500">
                Verification becomes available once the assigned technician moves this job to &quot;Testing&quot;.
              </p>
            )}
          </div>

          <div className="text-left sm:text-right flex-shrink-0">
            <span className="text-slate-400 block">Final Charges</span>
            <span className="font-mono font-bold text-sm text-slate-900">
              {request.final_charges !== null && request.final_charges !== undefined
                ? `₹${Number(request.final_charges).toFixed(2)}`
                : 'Not finalized'}
            </span>
          </div>
        </div>

        {canVerify && !showVerifyForm && (
          <div>
            <button
              type="button"
              onClick={() => {
                setShowVerifyForm(true);
                setVerifyError(null);
              }}
              className="inline-flex items-center space-x-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-semibold shadow-xs transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Verify Repair &amp; Mark Ready for Delivery</span>
            </button>
          </div>
        )}

        {showVerifyForm && canVerify && (
          <form
            onSubmit={handleVerifySubmit}
            className="p-4 bg-emerald-50/50 border border-emerald-200 rounded-md space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Office Repair Verification</h3>
              <button
                type="button"
                onClick={() => setShowVerifyForm(false)}
                className="text-slate-500 hover:text-slate-700 font-medium"
              >
                Cancel
              </button>
            </div>

            {verifyError && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded text-red-800 flex items-start space-x-2">
                <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                <span>{verifyError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="verify-final-charges" className="block font-semibold text-slate-700 mb-1">
                  Final Charges (₹)
                </label>
                <input
                  id="verify-final-charges"
                  type="number"
                  step="0.01"
                  min="0"
                  value={finalCharges}
                  onChange={(e) => setFinalCharges(e.target.value)}
                  placeholder="Leave blank to keep unset"
                  className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white text-slate-900 font-mono focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Updating final charges automatically recalculates payment status against existing transactions.
                </p>
              </div>

              <div>
                <label htmlFor="verify-internal" className="block font-semibold text-slate-700 mb-1">
                  Internal QA Verification Notes
                </label>
                <input
                  id="verify-internal"
                  type="text"
                  value={internalNotes}
                  onChange={(e) => setInternalNotes(e.target.value)}
                  placeholder="e.g. Verified test stitching and motor load"
                  className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div>
              <label htmlFor="verify-public" className="block font-semibold text-slate-700 mb-1">
                Customer-Visible Readiness Message (Optional)
              </label>
              <input
                id="verify-public"
                type="text"
                value={customerProgressUpdate}
                onChange={(e) => setCustomerProgressUpdate(e.target.value)}
                placeholder="Default: Repair work verified and tested. Machine is ready for collection."
                className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-600"
              />
            </div>

            <div className="flex justify-end space-x-2 pt-1">
              <button
                type="button"
                onClick={() => setShowVerifyForm(false)}
                disabled={isVerifying}
                className="px-3 py-1.5 border border-slate-300 bg-white text-slate-700 rounded font-semibold hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isVerifying}
                className="inline-flex items-center space-x-1.5 px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-semibold disabled:opacity-50"
              >
                {isVerifying && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm Verification &amp; Ready for Delivery</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
