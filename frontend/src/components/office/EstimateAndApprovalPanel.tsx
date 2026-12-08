import React, { useState, useEffect } from 'react';
import {
  FileSpreadsheet,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  AlertCircle,
  Loader2,
  Edit3,
  History,
  PhoneCall,
  MessageCircle,
} from 'lucide-react';
import { serviceRequestService } from '../../services/serviceRequest';
import type {
  ServiceRequestDetailResponse,
  EstimateApprovalHistoryRecord,
  EstimateApprovalStatus,
} from '../../types';

interface EstimateAndApprovalPanelProps {
  request: ServiceRequestDetailResponse;
  estimateHistory: EstimateApprovalHistoryRecord[];
  isOfficeOrAdmin: boolean;
  onRefreshAll: () => Promise<void>;
}

const COMMUNICATION_METHODS = [
  { value: 'phone', label: 'Phone Call' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'in_person', label: 'In Person' },
  { value: 'email', label: 'Email' },
];

export const EstimateAndApprovalPanel: React.FC<EstimateAndApprovalPanelProps> = ({
  request,
  estimateHistory,
  isOfficeOrAdmin,
  onRefreshAll,
}) => {
  const isTerminal = request.status === 'delivered' || request.status === 'cancelled';
  const hasEstimate = request.estimated_cost !== null && request.estimated_cost !== undefined;
  const approvalStatus: EstimateApprovalStatus = request.estimate_approval_status || 'pending';
  const isCurrentlyApproved = approvalStatus === 'approved';

  // Estimate creation/edit form state
  const [showEstimateForm, setShowEstimateForm] = useState(false);
  const [estimatedCost, setEstimatedCost] = useState<string>(
    hasEstimate ? String(request.estimated_cost) : ''
  );
  const [expectedCompletionDate, setExpectedCompletionDate] = useState<string>(
    request.approved_completion_date || ''
  );
  const [customerNotes, setCustomerNotes] = useState<string>('');
  const [internalNotes, setInternalNotes] = useState<string>('');
  const [transitionToEstimated, setTransitionToEstimated] = useState<boolean>(true);
  const [isSavingEstimate, setIsSavingEstimate] = useState<boolean>(false);
  const [estimateError, setEstimateError] = useState<string | null>(null);
  const [estimateSuccess, setEstimateSuccess] = useState<string | null>(null);

  // Customer decision form state
  const [showDecisionForm, setShowDecisionForm] = useState(false);
  const [decisionChoice, setDecisionChoice] = useState<'approved' | 'rejected'>('approved');
  const [approvalMethod, setApprovalMethod] = useState<string>('phone');
  const [decisionNotes, setDecisionNotes] = useState<string>('');
  const [isSavingDecision, setIsSavingDecision] = useState<boolean>(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [decisionSuccess, setDecisionSuccess] = useState<string | null>(null);

  // Sync form defaults when request updates
  useEffect(() => {
    setEstimatedCost(
      request.estimated_cost !== null && request.estimated_cost !== undefined
        ? String(request.estimated_cost)
        : ''
    );
    setExpectedCompletionDate(request.approved_completion_date || '');
  }, [request.estimated_cost, request.approved_completion_date]);

  const latestDecisionEntry = estimateHistory.find(
    (entry) => entry.decision === 'approved' || entry.decision === 'rejected'
  );

  const getApprovalBadge = (status: EstimateApprovalStatus) => {
    switch (status) {
      case 'approved':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3 mr-1" />
            Customer Approved
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
            <XCircle className="w-3 h-3 mr-1" />
            Customer Rejected
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <Clock className="w-3 h-3 mr-1" />
            Pending Customer Decision
          </span>
        );
    }
  };

  const handleSaveEstimate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOfficeOrAdmin) return;

    const numericCost = Number(estimatedCost);
    if (estimatedCost.trim() === '' || Number.isNaN(numericCost) || numericCost < 0) {
      setEstimateError('Please enter a valid non-negative estimate amount.');
      return;
    }

    setIsSavingEstimate(true);
    setEstimateError(null);
    setEstimateSuccess(null);

    try {
      await serviceRequestService.updateEstimate(request.id, {
        estimated_cost: numericCost.toFixed(2),
        expected_completion_date: expectedCompletionDate || null,
        customer_notes: customerNotes.trim() || null,
        internal_notes: internalNotes.trim() || null,
        transition_to_estimated: transitionToEstimated,
      });

      await onRefreshAll();
      setShowEstimateForm(false);
      setCustomerNotes('');
      setInternalNotes('');
      setEstimateSuccess(
        isCurrentlyApproved
          ? 'Estimate updated. Previous customer approval was invalidated and a fresh decision is now required.'
          : 'Repair estimate saved successfully.'
      );
    } catch (err: any) {
      setEstimateError(err?.message || 'Failed to save repair estimate.');
    } finally {
      setIsSavingEstimate(false);
    }
  };

  const handleRecordDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOfficeOrAdmin) return;

    setIsSavingDecision(true);
    setDecisionError(null);
    setDecisionSuccess(null);

    try {
      await serviceRequestService.recordEstimateDecision(request.id, {
        decision: decisionChoice,
        approval_method: approvalMethod,
        notes: decisionNotes.trim() || null,
      });

      await onRefreshAll();
      setShowDecisionForm(false);
      setDecisionNotes('');
      setDecisionSuccess(
        decisionChoice === 'approved'
          ? 'Customer estimate approval recorded.'
          : 'Customer estimate rejection recorded. Repair progression is blocked.'
      );
    } catch (err: any) {
      setDecisionError(err?.message || 'Failed to record customer decision.');
    } finally {
      setIsSavingDecision(false);
    }
  };

  return (
    <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div className="flex items-center space-x-2 text-slate-800 font-semibold">
          <FileSpreadsheet className="w-4 h-4 text-blue-600" />
          <h2 className="text-sm uppercase tracking-wider">Repair Estimate & Customer Decision</h2>
        </div>

        <div className="flex items-center space-x-2">
          {hasEstimate && getApprovalBadge(approvalStatus)}
        </div>
      </div>

      {/* Feedback banners */}
      {estimateSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800 flex items-start space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
          <span>{estimateSuccess}</span>
        </div>
      )}
      {decisionSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800 flex items-start space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
          <span>{decisionSuccess}</span>
        </div>
      )}

      {/* Current Estimate Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-md border border-slate-200 text-xs">
        <div>
          <span className="text-slate-500 font-medium block">Estimated Repair Cost</span>
          <span className="text-lg font-mono font-bold text-slate-900 mt-0.5 block">
            {hasEstimate ? `₹${Number(request.estimated_cost).toFixed(2)}` : 'Not Prepared'}
          </span>
        </div>

        <div>
          <span className="text-slate-500 font-medium block">Target Completion Date</span>
          <span className="text-sm font-semibold text-slate-800 mt-1 block">
            {request.approved_completion_date
              ? new Date(request.approved_completion_date).toLocaleDateString(undefined, {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                })
              : 'Not set'}
          </span>
        </div>

        <div>
          <span className="text-slate-500 font-medium block">Latest Customer Decision</span>
          {hasEstimate ? (
            <div className="mt-1 space-y-0.5">
              <div className="font-semibold text-slate-800 capitalize">{approvalStatus}</div>
              {request.estimate_approved_at && (
                <div className="text-[11px] text-slate-500">
                  {new Date(request.estimate_approved_at).toLocaleString(undefined, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                  {request.estimate_approval_method ? ` • via ${request.estimate_approval_method}` : ''}
                </div>
              )}
              {latestDecisionEntry?.decided_by_name && (
                <div className="text-[11px] text-slate-500">
                  Recorded by {latestDecisionEntry.decided_by_name}
                </div>
              )}
            </div>
          ) : (
            <span className="text-slate-400 italic mt-1 block">Awaiting estimate</span>
          )}
        </div>
      </div>

      {/* Latest decision notes */}
      {request.estimate_approval_notes && (
        <div className="text-xs bg-slate-50 border border-slate-200 rounded p-3">
          <span className="font-semibold text-slate-700">Customer Communication Notes: </span>
          <span className="text-slate-600">{request.estimate_approval_notes}</span>
        </div>
      )}

      {/* Action Buttons (Office / Admin Only) */}
      {isOfficeOrAdmin && !isTerminal && (
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => {
              setShowEstimateForm((prev) => !prev);
              setEstimateError(null);
            }}
            className="inline-flex items-center space-x-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-semibold shadow-xs transition-colors"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{hasEstimate ? 'Edit Estimate' : 'Create Estimate'}</span>
          </button>

          {hasEstimate && (
            <button
              type="button"
              onClick={() => {
                setShowDecisionForm((prev) => !prev);
                setDecisionError(null);
              }}
              className="inline-flex items-center space-x-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded text-xs font-semibold shadow-xs transition-colors"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Record Customer Decision</span>
            </button>
          )}

          {hasEstimate && request.estimated_cost != null && (
            <a
              href={(() => {
                const digits = (request.customer?.mobile_number || '').replace(/\D/g, '');
                const waPhone =
                  digits.length === 10
                    ? `91${digits}`
                    : digits.startsWith('91') && digits.length >= 12
                    ? digits
                    : digits;
                const amount = Number(request.estimated_cost).toFixed(2);
                const msg = encodeURIComponent(
                  `Namaste ${request.customer?.full_name || 'Customer'},\n` +
                    `Shanta Marketing Service Update (${request.service_number}):\n` +
                    `Machine: ${request.machine_brand} ${request.machine_model}\n` +
                    `Estimated Repair Cost: ₹${amount}\n` +
                    (request.technician_notes ? `Diagnosis: ${request.technician_notes}\n` : '') +
                    `\nPlease reply OK to confirm & start repair.`
                );
                return waPhone ? `https://wa.me/${waPhone}?text=${msg}` : `https://wa.me/?text=${msg}`;
              })()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center space-x-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-semibold shadow-xs transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Send Estimate on WhatsApp</span>
            </a>
          )}
        </div>
      )}

      {/* Estimate Create / Edit Form */}
      {showEstimateForm && isOfficeOrAdmin && !isTerminal && (
        <form
          onSubmit={handleSaveEstimate}
          className="p-4 bg-blue-50/40 border border-blue-200 rounded-md space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900">
              {hasEstimate ? 'Update Repair Estimate' : 'Prepare Repair Estimate'}
            </h3>
            <button
              type="button"
              onClick={() => setShowEstimateForm(false)}
              className="text-slate-500 hover:text-slate-700 font-medium"
            >
              Cancel
            </button>
          </div>

          {isCurrentlyApproved && (
            <div className="p-3 bg-amber-50 border border-amber-300 rounded text-amber-900 flex items-start space-x-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Warning: Editing an Approved Estimate</p>
                <p className="text-[11px] mt-0.5">
                  Saving changes to an already-approved estimate will automatically invalidate the previous
                  customer approval, log an invalidation entry, and require a fresh customer decision before
                  repair proceeds.
                </p>
              </div>
            </div>
          )}

          {estimateError && (
            <div className="p-2.5 bg-red-50 border border-red-200 rounded text-red-800 flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
              <span>{estimateError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="est-cost" className="block font-semibold text-slate-700 mb-1">
                Estimated Cost (₹) <span className="text-red-500">*</span>
              </label>
              <input
                id="est-cost"
                type="number"
                step="0.01"
                min="0"
                required
                value={estimatedCost}
                onChange={(e) => setEstimatedCost(e.target.value)}
                placeholder="e.g. 3500.00"
                className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white text-slate-900 font-mono focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>

            <div>
              <label htmlFor="est-date" className="block font-semibold text-slate-700 mb-1">
                Expected Completion Date
              </label>
              <input
                id="est-date"
                type="date"
                value={expectedCompletionDate}
                onChange={(e) => setExpectedCompletionDate(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>
          </div>

          <div>
            <label htmlFor="est-customer-notes" className="block font-semibold text-slate-700 mb-1">
              Customer-Visible Estimate Notes (Optional)
            </label>
            <input
              id="est-customer-notes"
              type="text"
              value={customerNotes}
              onChange={(e) => setCustomerNotes(e.target.value)}
              placeholder="e.g. Estimate includes motor winding replacement and labor."
              className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="est-internal-notes" className="block font-semibold text-slate-700 mb-1">
              Internal Office Notes (Optional)
            </label>
            <input
              id="est-internal-notes"
              type="text"
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              placeholder="Internal breakdown (never shown to customer)"
              className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
          </div>

          <label className="flex items-center space-x-2 text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={transitionToEstimated}
              onChange={(e) => setTransitionToEstimated(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span>Transition job status to &quot;Estimated&quot; (when in intake, diagnosing, or re-estimated)</span>
          </label>

          <div className="flex justify-end space-x-2 pt-2">
            <button
              type="button"
              onClick={() => setShowEstimateForm(false)}
              disabled={isSavingEstimate}
              className="px-3 py-1.5 border border-slate-300 bg-white text-slate-700 rounded font-semibold hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSavingEstimate}
              className="inline-flex items-center space-x-1.5 px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded font-semibold disabled:opacity-50"
            >
              {isSavingEstimate && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{hasEstimate ? 'Save Revised Estimate' : 'Save Estimate'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Customer Decision Form (Office records decision after speaking with customer) */}
      {showDecisionForm && isOfficeOrAdmin && hasEstimate && !isTerminal && (
        <form
          onSubmit={handleRecordDecision}
          className="p-4 bg-slate-50 border border-slate-300 rounded-md space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900">Record Customer&apos;s Estimate Decision</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Logged by office staff after communicating the ₹{Number(request.estimated_cost).toFixed(2)} estimate to the customer.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowDecisionForm(false)}
              className="text-slate-500 hover:text-slate-700 font-medium"
            >
              Cancel
            </button>
          </div>

          {decisionError && (
            <div className="p-2.5 bg-red-50 border border-red-200 rounded text-red-800 flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
              <span>{decisionError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Customer Decision <span className="text-red-500">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDecisionChoice('approved')}
                  className={`py-2 px-3 rounded border font-semibold flex items-center justify-center space-x-1.5 transition-colors ${
                    decisionChoice === 'approved'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                      : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Approved</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDecisionChoice('rejected')}
                  className={`py-2 px-3 rounded border font-semibold flex items-center justify-center space-x-1.5 transition-colors ${
                    decisionChoice === 'rejected'
                      ? 'bg-rose-50 border-rose-500 text-rose-800'
                      : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Rejected</span>
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="comm-method" className="block font-semibold text-slate-700 mb-1">
                Communication Method <span className="text-red-500">*</span>
              </label>
              <select
                id="comm-method"
                value={approvalMethod}
                onChange={(e) => setApprovalMethod(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600"
              >
                {COMMUNICATION_METHODS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="decision-notes" className="block font-semibold text-slate-700 mb-1">
              Decision Notes (Optional)
            </label>
            <textarea
              id="decision-notes"
              rows={2}
              value={decisionNotes}
              onChange={(e) => setDecisionNotes(e.target.value)}
              placeholder="e.g. Customer confirmed repair cost over phone at 3:15 PM."
              className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600 resize-none"
            />
          </div>

          <div className="flex justify-end space-x-2 pt-1">
            <button
              type="button"
              onClick={() => setShowDecisionForm(false)}
              disabled={isSavingDecision}
              className="px-3 py-1.5 border border-slate-300 bg-white text-slate-700 rounded font-semibold hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSavingDecision}
              className={`inline-flex items-center space-x-1.5 px-4 py-1.5 text-white rounded font-semibold disabled:opacity-50 ${
                decisionChoice === 'approved'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {isSavingDecision && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {decisionChoice === 'approved' ? 'Confirm Customer Approval' : 'Confirm Customer Rejection'}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Estimate Decision & Invalidation History */}
      <div className="pt-2 border-t border-slate-100 space-y-2">
        <div className="flex items-center space-x-1.5 text-xs font-semibold text-slate-700">
          <History className="w-3.5 h-3.5 text-slate-500" />
          <span>Estimate Approval History</span>
        </div>

        {estimateHistory.length === 0 ? (
          <p className="text-xs text-slate-400 italic">No customer approval or rejection decisions recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-md overflow-hidden">
            {estimateHistory.map((entry) => {
              const badgeColor =
                entry.decision === 'approved'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : entry.decision === 'rejected'
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200';

              return (
                <div key={entry.id} className="p-3 bg-white text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center space-x-2">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${badgeColor}`}>
                        {entry.decision}
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        ₹{Number(entry.estimate_amount).toFixed(2)}
                      </span>
                      {entry.communication_method && (
                        <span className="text-[11px] text-slate-500 capitalize">
                          via {entry.communication_method.replace('_', ' ')}
                        </span>
                      )}
                    </div>
                    <time className="text-[11px] font-mono text-slate-400">
                      {new Date(entry.decided_at).toLocaleString(undefined, {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </time>
                  </div>

                  {entry.notes && (
                    <p className="text-slate-600 text-[11px] leading-relaxed">{entry.notes}</p>
                  )}

                  <div className="text-[10px] text-slate-400">
                    Recorded by {entry.decided_by_name || 'Office Staff'}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
