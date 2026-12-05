import React, { useState } from 'react';
import {
  IndianRupee,
  Receipt,
  Percent,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { serviceRequestService } from '../../services/serviceRequest';
import type {
  PaymentSummaryResponse,
  PaymentMethod,
  PaymentStatus,
} from '../../types';

interface PaymentAndWaiverPanelProps {
  serviceRequestId: string;
  paymentSummary: PaymentSummaryResponse | null;
  loadingPayment: boolean;
  paymentLoadError: string | null;
  isOfficeOrAdmin: boolean;
  onRefreshAll: () => Promise<void>;
}

const PAYMENT_METHODS: Array<{ value: PaymentMethod; label: string }> = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'neft', label: 'NEFT / Bank Transfer' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'card', label: 'Card' },
  { value: 'other', label: 'Other' },
];

export const PaymentAndWaiverPanel: React.FC<PaymentAndWaiverPanelProps> = ({
  serviceRequestId,
  paymentSummary,
  loadingPayment,
  paymentLoadError,
  isOfficeOrAdmin,
  onRefreshAll,
}) => {
  // Payment collection form state
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [payAmount, setPayAmount] = useState<string>('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('cash');
  const [payRef, setPayRef] = useState<string>('');
  const [payNotes, setPayNotes] = useState<string>('');
  const [isSubmittingPay, setIsSubmittingPay] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [paySuccess, setPaySuccess] = useState<string | null>(null);

  // Separate Waiver form & confirmation state
  const [showWaiverForm, setShowWaiverForm] = useState(false);
  const [waiverAmount, setWaiverAmount] = useState<string>('');
  const [waiverReason, setWaiverReason] = useState<string>('');
  const [confirmingWaiver, setConfirmingWaiver] = useState(false);
  const [isSubmittingWaiver, setIsSubmittingWaiver] = useState(false);
  const [waiverError, setWaiverError] = useState<string | null>(null);
  const [waiverSuccess, setWaiverSuccess] = useState<string | null>(null);

  const getPaymentStatusBadge = (status: PaymentStatus) => {
    switch (status) {
      case 'paid':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded text-[11px] font-semibold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
            Paid
          </span>
        );
      case 'partial':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded text-[11px] font-semibold uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200">
            Partial
          </span>
        );
      case 'waived':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded text-[11px] font-semibold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-300">
            Waived
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded text-[11px] font-semibold uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-200">
            Pending
          </span>
        );
    }
  };

  const hasAuthorizedAmount =
    paymentSummary?.authorized_amount !== null &&
    paymentSummary?.authorized_amount !== undefined;
  const authorizedNumeric = hasAuthorizedAmount
    ? Number(paymentSummary!.authorized_amount)
    : null;
  const isZeroValueBill = authorizedNumeric !== null && authorizedNumeric === 0;
  const balanceDueNumeric = paymentSummary ? Number(paymentSummary.balance_due) : 0;
  const canAcceptTransactions =
    isOfficeOrAdmin &&
    hasAuthorizedAmount &&
    !isZeroValueBill &&
    balanceDueNumeric > 0;

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAcceptTransactions) return;

    const amt = Number(payAmount);
    if (payAmount.trim() === '' || Number.isNaN(amt) || amt <= 0) {
      setPayError('Payment amount must be greater than zero.');
      return;
    }

    setIsSubmittingPay(true);
    setPayError(null);
    setPaySuccess(null);

    try {
      await serviceRequestService.recordPayment(serviceRequestId, {
        amount: amt.toFixed(2),
        payment_method: payMethod,
        reference_number: payRef.trim() || null,
        notes: payNotes.trim() || null,
      });

      await onRefreshAll();
      setShowPaymentForm(false);
      setPayAmount('');
      setPayRef('');
      setPayNotes('');
      setPaySuccess(`Payment of ₹${amt.toFixed(2)} recorded in ledger.`);
    } catch (err: any) {
      setPayError(err?.message || 'Failed to record payment transaction.');
    } finally {
      setIsSubmittingPay(false);
    }
  };

  const handleWaiverPrepareConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAcceptTransactions) return;

    const amt = Number(waiverAmount);
    if (waiverAmount.trim() === '' || Number.isNaN(amt) || amt <= 0) {
      setWaiverError('Waiver amount must be greater than zero.');
      return;
    }
    if (!waiverReason.trim()) {
      setWaiverError('A non-blank reason is required when recording a waiver.');
      return;
    }

    setWaiverError(null);
    setConfirmingWaiver(true);
  };

  const handleConfirmWaiver = async () => {
    if (!canAcceptTransactions) return;
    const amt = Number(waiverAmount);

    setIsSubmittingWaiver(true);
    setWaiverError(null);
    setWaiverSuccess(null);

    try {
      await serviceRequestService.recordWaiver(serviceRequestId, {
        amount: amt.toFixed(2),
        reason: waiverReason.trim(),
      });

      await onRefreshAll();
      setConfirmingWaiver(false);
      setShowWaiverForm(false);
      setWaiverAmount('');
      setWaiverReason('');
      setWaiverSuccess(`Waiver of ₹${amt.toFixed(2)} recorded separately from cash receipts.`);
    } catch (err: any) {
      setConfirmingWaiver(false);
      setWaiverError(err?.message || 'Failed to record fee waiver.');
    } finally {
      setIsSubmittingWaiver(false);
    }
  };

  return (
    <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div className="flex items-center space-x-2 text-slate-800 font-semibold">
          <IndianRupee className="w-4 h-4 text-blue-600" />
          <h2 className="text-sm uppercase tracking-wider">Payment Collection, Waivers &amp; Ledger</h2>
        </div>

        {paymentSummary && (
          <div className="flex items-center space-x-2">
            {getPaymentStatusBadge(paymentSummary.payment_status)}
            {paymentSummary.is_partially_waived && (
              <span className="text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded">
                Includes Waiver
              </span>
            )}
          </div>
        )}
      </div>

      {/* Feedback Alerts */}
      {paySuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800 flex items-start space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
          <span>{paySuccess}</span>
        </div>
      )}
      {waiverSuccess && (
        <div className="p-3 bg-slate-100 border border-slate-300 rounded text-xs text-slate-800 flex items-start space-x-2">
          <CheckCircle2 className="w-4 h-4 text-slate-600 flex-shrink-0 mt-0.5" />
          <span>{waiverSuccess}</span>
        </div>
      )}

      {loadingPayment ? (
        <div className="py-6 flex items-center justify-center space-x-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
          <span>Loading payment ledger...</span>
        </div>
      ) : paymentLoadError ? (
        <div className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-800 flex items-start space-x-2">
          <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
          <span>{paymentLoadError}</span>
        </div>
      ) : paymentSummary ? (
        <>
          {/* Zero-Value Bill Review Banner (Task 9) */}
          {isZeroValueBill && (
            <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-md text-xs text-amber-950 flex items-start space-x-2.5">
              <ShieldAlert className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold">Flagged for Review — Zero-Value Authorized Bill (₹0.00)</p>
                <p className="text-[11px] text-amber-900 leading-relaxed">
                  The authorized bill amount is currently ₹0.00. Positive payment and waiver submissions are
                  blocked until billing charges are updated or management confirms zero-charge handling.
                </p>
              </div>
            </div>
          )}

          {/* Unset Bill Notice */}
          {!hasAuthorizedAmount && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded text-xs text-slate-600 flex items-start space-x-2">
              <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
              <span>
                No authorized bill amount yet. Payments and waivers can be recorded after an estimate is
                approved by the customer or final charges are finalized during office verification.
              </span>
            </div>
          )}

          {/* Ledger Breakdown Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded">
              <span className="text-slate-500 block">Authorized Amount</span>
              <span className="font-mono font-bold text-slate-900 text-sm mt-0.5 block">
                {hasAuthorizedAmount ? `₹${Number(paymentSummary.authorized_amount).toFixed(2)}` : 'Pending'}
              </span>
            </div>

            <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded">
              <span className="text-emerald-800 block font-medium">Total Paid (Cash Collected)</span>
              <span className="font-mono font-bold text-emerald-700 text-sm mt-0.5 block">
                ₹{Number(paymentSummary.total_paid).toFixed(2)}
              </span>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded">
              <span className="text-slate-600 block font-medium">Total Waived (Discount)</span>
              <span className="font-mono font-bold text-slate-800 text-sm mt-0.5 block">
                ₹{Number(paymentSummary.total_waived).toFixed(2)}
              </span>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded">
              <span className="text-slate-500 block">Total Refunded</span>
              <span className="font-mono font-bold text-slate-800 text-sm mt-0.5 block">
                ₹{Number(paymentSummary.total_refunded).toFixed(2)}
              </span>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded">
              <span className="text-slate-500 block">Total Credited</span>
              <span className="font-mono font-bold text-slate-900 text-sm mt-0.5 block">
                ₹{Number(paymentSummary.total_credited).toFixed(2)}
              </span>
            </div>

            <div className="p-3 bg-blue-50/70 border border-blue-200 rounded">
              <span className="text-blue-900 block font-medium">Balance Due</span>
              <span className="font-mono font-bold text-blue-700 text-sm mt-0.5 block">
                ₹{Number(paymentSummary.balance_due).toFixed(2)}
              </span>
            </div>
          </div>

          {/* Office Action Buttons (No Refund Button as no refund endpoint exists) */}
          {canAcceptTransactions && (
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowPaymentForm((prev) => !prev);
                  setShowWaiverForm(false);
                  setConfirmingWaiver(false);
                  setPayError(null);
                }}
                className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-semibold shadow-xs transition-colors"
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>Record Payment</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowWaiverForm((prev) => !prev);
                  setShowPaymentForm(false);
                  setConfirmingWaiver(false);
                  setWaiverError(null);
                }}
                className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded text-xs font-semibold shadow-xs transition-colors"
              >
                <Percent className="w-3.5 h-3.5 text-amber-600" />
                <span>Issue Fee Waiver</span>
              </button>
            </div>
          )}

          {/* Record Payment Form */}
          {showPaymentForm && canAcceptTransactions && (
            <form
              onSubmit={handleRecordPayment}
              className="p-4 bg-emerald-50/40 border border-emerald-200 rounded-md space-y-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-900">
                  Record Customer Payment (Remaining: ₹{balanceDueNumeric.toFixed(2)})
                </h3>
                <button
                  type="button"
                  onClick={() => setShowPaymentForm(false)}
                  className="text-slate-500 hover:text-slate-700 font-medium"
                >
                  Cancel
                </button>
              </div>

              {payError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded text-red-800 flex items-start space-x-2">
                  <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                  <span>{payError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="pay-amount" className="block font-semibold text-slate-700 mb-1">
                    Amount (₹) <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="pay-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder={`Max ${balanceDueNumeric.toFixed(2)}`}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white text-slate-900 font-mono focus:outline-none focus:ring-1 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label htmlFor="pay-method" className="block font-semibold text-slate-700 mb-1">
                    Payment Method <span className="text-red-500">*</span>
                  </label>
                  <select
                    id="pay-method"
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="pay-ref" className="block font-semibold text-slate-700 mb-1">
                    Reference / UTR / Cheque #
                  </label>
                  <input
                    id="pay-ref"
                    type="text"
                    maxLength={100}
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder="Optional transaction ref"
                    className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white text-slate-900 font-mono focus:outline-none focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="pay-notes" className="block font-semibold text-slate-700 mb-1">
                  Payment Notes (Optional)
                </label>
                <input
                  id="pay-notes"
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="e.g. Advance collected at desk"
                  className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowPaymentForm(false)}
                  disabled={isSubmittingPay}
                  className="px-3 py-1.5 border border-slate-300 bg-white text-slate-700 rounded font-semibold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPay}
                  className="inline-flex items-center space-x-1.5 px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-semibold disabled:opacity-50"
                >
                  {isSubmittingPay && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Payment Entry</span>
                </button>
              </div>
            </form>
          )}

          {/* Separate Waiver Form + Confirmation Step */}
          {showWaiverForm && canAcceptTransactions && (
            <div className="p-4 bg-amber-50/50 border border-amber-300 rounded-md space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900">Record Fee / Payment Waiver</h3>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Waivers reduce balance due but are logged separately and never counted as cash revenue.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowWaiverForm(false);
                    setConfirmingWaiver(false);
                  }}
                  className="text-slate-500 hover:text-slate-700 font-medium"
                >
                  Cancel
                </button>
              </div>

              {waiverError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded text-red-800 flex items-start space-x-2">
                  <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                  <span>{waiverError}</span>
                </div>
              )}

              {!confirmingWaiver ? (
                <form onSubmit={handleWaiverPrepareConfirm} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="waiver-amount" className="block font-semibold text-slate-700 mb-1">
                        Waiver Amount (₹) <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="waiver-amount"
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={waiverAmount}
                        onChange={(e) => setWaiverAmount(e.target.value)}
                        placeholder={`Max ${balanceDueNumeric.toFixed(2)}`}
                        className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white text-slate-900 font-mono focus:outline-none focus:ring-1 focus:ring-amber-600"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label htmlFor="waiver-reason" className="block font-semibold text-slate-700 mb-1">
                        Mandatory Waiver Reason <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="waiver-reason"
                        type="text"
                        required
                        value={waiverReason}
                        onChange={(e) => setWaiverReason(e.target.value)}
                        placeholder="e.g. Management-approved warranty goodwill adjustment"
                        className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-amber-600"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end space-x-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowWaiverForm(false)}
                      className="px-3 py-1.5 border border-slate-300 bg-white text-slate-700 rounded font-semibold hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded font-semibold"
                    >
                      Review Waiver
                    </button>
                  </div>
                </form>
              ) : (
                <div className="p-3 bg-white border border-amber-300 rounded space-y-3">
                  <p className="font-bold text-slate-900">Confirm Immutable Fee Waiver</p>
                  <p className="text-slate-700">
                    You are about to waive{' '}
                    <strong className="font-mono">₹{Number(waiverAmount).toFixed(2)}</strong> from the
                    outstanding balance. Reason: <em>&quot;{waiverReason.trim()}&quot;</em>
                  </p>
                  <div className="flex justify-end space-x-2">
                    <button
                      type="button"
                      onClick={() => setConfirmingWaiver(false)}
                      disabled={isSubmittingWaiver}
                      className="px-3 py-1.5 border border-slate-300 bg-white text-slate-700 rounded font-semibold"
                    >
                      Back to Edit
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmWaiver}
                      disabled={isSubmittingWaiver}
                      className="inline-flex items-center space-x-1.5 px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded font-semibold disabled:opacity-50"
                    >
                      {isSubmittingWaiver && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Confirm &amp; Record Waiver</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Transaction History */}
          <div className="pt-2 border-t border-slate-100 space-y-2">
            <h3 className="text-xs font-semibold text-slate-700">Transaction Ledger History</h3>

            {paymentSummary.transactions.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No payment, waiver, or refund transactions recorded yet.</p>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-semibold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Amount</th>
                      <th className="px-3 py-2">Method</th>
                      <th className="px-3 py-2">Reference</th>
                      <th className="px-3 py-2">Recorded By</th>
                      <th className="px-3 py-2">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {paymentSummary.transactions.map((tx) => {
                      const typeBadge =
                        tx.transaction_type === 'payment'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : tx.transaction_type === 'waiver'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200';

                      return (
                        <tr key={tx.id} className="align-top">
                          <td className="px-3 py-2 whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${typeBadge}`}>
                              {tx.transaction_type}
                            </span>
                          </td>
                          <td className="px-3 py-2 font-mono font-bold text-slate-900 whitespace-nowrap">
                            ₹{Number(tx.amount).toFixed(2)}
                          </td>
                          <td className="px-3 py-2 uppercase text-[11px] text-slate-700 whitespace-nowrap">
                            {tx.payment_method || 'N/A'}
                          </td>
                          <td className="px-3 py-2 text-[11px] text-slate-600">
                            <div className="font-mono">{tx.reference_number || '—'}</div>
                            {tx.notes && <div className="text-slate-500 mt-0.5">{tx.notes}</div>}
                          </td>
                          <td className="px-3 py-2 text-[11px] text-slate-600 whitespace-nowrap">
                            {tx.received_by_name || 'Office Staff'}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                            {new Date(tx.received_at).toLocaleString(undefined, {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
};
