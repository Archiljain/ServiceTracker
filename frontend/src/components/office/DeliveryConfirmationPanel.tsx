import React, { useState } from 'react';
import {
  Truck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Clock,
} from 'lucide-react';
import { serviceRequestService } from '../../services/serviceRequest';
import type {
  ServiceRequestDetailResponse,
  PaymentSummaryResponse,
} from '../../types';

interface DeliveryConfirmationPanelProps {
  request: ServiceRequestDetailResponse;
  paymentSummary: PaymentSummaryResponse | null;
  isOfficeOrAdmin: boolean;
  onRefreshAll: () => Promise<void>;
}

export const DeliveryConfirmationPanel: React.FC<DeliveryConfirmationPanelProps> = ({
  request,
  paymentSummary,
  isOfficeOrAdmin,
  onRefreshAll,
}) => {
  const [showDeliverForm, setShowDeliverForm] = useState(false);
  const [customerNotes, setCustomerNotes] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deliverError, setDeliverError] = useState<string | null>(null);
  const [deliverSuccess, setDeliverSuccess] = useState<string | null>(null);

  const isReady = request.status === 'ready_for_delivery';
  const isDelivered = request.status === 'delivered';
  const deliveryHistory = request.status_history?.find(
    (h) => h.to_status === 'delivered'
  );

  const handleDeliverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOfficeOrAdmin || !isReady) return;

    setIsSubmitting(true);
    setDeliverError(null);
    setDeliverSuccess(null);

    try {
      await serviceRequestService.deliverServiceRequest(request.id, {
        customer_notes: customerNotes.trim() || null,
        internal_notes: internalNotes.trim() || null,
      });

      await onRefreshAll();
      setShowDeliverForm(false);
      setCustomerNotes('');
      setInternalNotes('');
      setDeliverSuccess('Machine handover confirmed and service request marked Delivered.');
    } catch (err: any) {
      setDeliverError(err?.message || 'Failed to record machine delivery.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
        <div className="flex items-center space-x-2 text-slate-800 font-semibold">
          <Truck className="w-4 h-4 text-blue-600" />
          <h2 className="text-sm uppercase tracking-wider">Machine Handover &amp; Delivery</h2>
        </div>

        <span
          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded border ${
            isDelivered
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : isReady
              ? 'bg-blue-50 text-blue-700 border-blue-200'
              : 'bg-slate-100 text-slate-600 border-slate-200'
          }`}
        >
          {isDelivered ? 'Delivered' : isReady ? 'Ready for Collection' : 'Not Ready'}
        </span>
      </div>

      {deliverSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800 flex items-start space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
          <span>{deliverSuccess}</span>
        </div>
      )}

      {/* Payment Position Summary (Informational — does not block delivery) */}
      <div className="p-3.5 bg-slate-50 border border-slate-200 rounded text-xs space-y-2">
        <div className="font-semibold text-slate-700">Current Payment Position (Independent of Handover)</div>
        {paymentSummary ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <span className="text-slate-400 block">Payment Status</span>
              <span className="font-bold uppercase text-slate-900">{paymentSummary.payment_status}</span>
            </div>
            <div>
              <span className="text-slate-400 block">Authorized</span>
              <span className="font-mono font-semibold text-slate-800">
                {paymentSummary.authorized_amount !== null && paymentSummary.authorized_amount !== undefined
                  ? `₹${Number(paymentSummary.authorized_amount).toFixed(2)}`
                  : 'Not set'}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Credited</span>
              <span className="font-mono font-semibold text-emerald-700">
                ₹{Number(paymentSummary.total_credited).toFixed(2)}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Balance Due</span>
              <span className="font-mono font-bold text-slate-900">
                ₹{Number(paymentSummary.balance_due).toFixed(2)}
              </span>
            </div>
          </div>
        ) : (
          <div className="text-slate-600">
            Payment Status: <strong className="uppercase">{request.payment_status}</strong>
          </div>
        )}
      </div>

      {/* State Display */}
      {isDelivered ? (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-900 space-y-1">
          <div className="font-bold flex items-center space-x-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Machine Handed Over to Customer</span>
          </div>
          {deliveryHistory && (
            <div className="text-[11px] text-emerald-800 space-y-0.5">
              <div>
                Delivered on{' '}
                {new Date(deliveryHistory.created_at).toLocaleString(undefined, {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
                {deliveryHistory.changed_by_user?.full_name
                  ? ` by ${deliveryHistory.changed_by_user.full_name}`
                  : ''}
              </div>
              {deliveryHistory.customer_visible_notes && (
                <div>Customer Note: {deliveryHistory.customer_visible_notes}</div>
              )}
              {deliveryHistory.internal_notes && (
                <div>Internal Handover Note: {deliveryHistory.internal_notes}</div>
              )}
            </div>
          )}
        </div>
      ) : isReady ? (
        isOfficeOrAdmin && (
          <div className="space-y-3 text-xs">
            {!showDeliverForm ? (
              <button
                type="button"
                onClick={() => {
                  setShowDeliverForm(true);
                  setDeliverError(null);
                }}
                className="inline-flex items-center space-x-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded font-semibold shadow-xs transition-colors"
              >
                <Truck className="w-3.5 h-3.5" />
                <span>Confirm Delivery to Customer</span>
              </button>
            ) : (
              <form
                onSubmit={handleDeliverSubmit}
                className="p-4 bg-blue-50/40 border border-blue-200 rounded-md space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-900">Confirm Machine Handover</h3>
                  <button
                    type="button"
                    onClick={() => setShowDeliverForm(false)}
                    className="text-slate-500 hover:text-slate-700 font-medium"
                  >
                    Cancel
                  </button>
                </div>

                {deliverError && (
                  <div className="p-2.5 bg-red-50 border border-red-200 rounded text-red-800 flex items-start space-x-2">
                    <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                    <span>{deliverError}</span>
                  </div>
                )}

                <div>
                  <label htmlFor="deliver-customer-notes" className="block font-semibold text-slate-700 mb-1">
                    Customer Handover Note (Optional, Visible on Tracking)
                  </label>
                  <input
                    id="deliver-customer-notes"
                    type="text"
                    value={customerNotes}
                    onChange={(e) => setCustomerNotes(e.target.value)}
                    placeholder="Default: Machine has been successfully delivered to customer."
                    className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label htmlFor="deliver-internal-notes" className="block font-semibold text-slate-700 mb-1">
                    Internal Handover Reference (Optional)
                  </label>
                  <input
                    id="deliver-internal-notes"
                    type="text"
                    value={internalNotes}
                    onChange={(e) => setInternalNotes(e.target.value)}
                    placeholder="e.g. Gate pass signed by plant representative"
                    className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>

                <div className="flex justify-end space-x-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowDeliverForm(false)}
                    disabled={isSubmitting}
                    className="px-3 py-1.5 border border-slate-300 bg-white text-slate-700 rounded font-semibold hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex items-center space-x-1.5 px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded font-semibold disabled:opacity-50"
                  >
                    {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Mark as Delivered</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )
      ) : (
        <div className="p-3 bg-slate-50 border border-slate-200 rounded text-xs text-slate-500 flex items-center space-x-2">
          <Clock className="w-4 h-4 text-slate-400 flex-shrink-0" />
          <span>
            Delivery confirmation is locked until the repair completes office quality verification and enters
            &quot;Ready for Delivery&quot;.
          </span>
        </div>
      )}
    </div>
  );
};
