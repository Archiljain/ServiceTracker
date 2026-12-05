import React, { useState } from 'react';
import {
  MessageSquare,
  Send,
  Globe,
  Lock,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { serviceRequestService } from '../../services/serviceRequest';
import type { ServiceRequestDetailResponse } from '../../types';

interface CustomerUpdatesPanelProps {
  request: ServiceRequestDetailResponse;
  isOfficeOrAdmin: boolean;
  onRefreshAll: () => Promise<void>;
}

export const CustomerUpdatesPanel: React.FC<CustomerUpdatesPanelProps> = ({
  request,
  isOfficeOrAdmin,
  onRefreshAll,
}) => {
  const [publicUpdate, setPublicUpdate] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishSuccess, setPublishSuccess] = useState<string | null>(null);

  const publishedEntries = (request.status_history || []).filter(
    (entry) => Boolean(entry.customer_visible_notes && entry.customer_visible_notes.trim())
  );

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOfficeOrAdmin) return;

    const trimmedPublic = publicUpdate.trim();
    if (!trimmedPublic) {
      setPublishError('Please enter a non-empty customer progress update before publishing.');
      return;
    }

    setIsPublishing(true);
    setPublishError(null);
    setPublishSuccess(null);

    try {
      await serviceRequestService.publishCustomerUpdate(request.id, {
        customer_progress_update: trimmedPublic,
        internal_notes: internalNotes.trim() || null,
      });

      await onRefreshAll();
      setPublicUpdate('');
      setInternalNotes('');
      setPublishSuccess('Customer-visible progress update published.');
    } catch (err: any) {
      setPublishError(err?.message || 'Failed to publish customer update.');
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
        <div className="flex items-center space-x-2 text-slate-800 font-semibold">
          <MessageSquare className="w-4 h-4 text-blue-600" />
          <h2 className="text-sm uppercase tracking-wider">Customer-Visible Progress Updates</h2>
        </div>
        <span className="inline-flex items-center space-x-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
          <Globe className="w-3 h-3" />
          <span>Public Tracking</span>
        </span>
      </div>

      {/* Latest Public Message */}
      <div className="p-3.5 bg-blue-50/50 border border-blue-200 rounded text-xs space-y-1">
        <div className="font-semibold text-blue-900 flex items-center space-x-1.5">
          <Globe className="w-3.5 h-3.5 text-blue-600" />
          <span>Current Customer-Visible Update</span>
        </div>
        {request.customer_progress_update ? (
          <p className="text-slate-900 font-medium leading-relaxed">
            {request.customer_progress_update}
          </p>
        ) : (
          <p className="text-slate-500 italic">No custom customer-facing update published yet.</p>
        )}
      </div>

      {publishSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800 flex items-start space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
          <span>{publishSuccess}</span>
        </div>
      )}

      {/* Office-Only Publish Form */}
      {isOfficeOrAdmin && (
        <form onSubmit={handlePublish} className="space-y-3 text-xs border border-slate-200 rounded-md p-4 bg-slate-50/70">
          <div className="p-2.5 bg-amber-50 border border-amber-200 rounded text-[11px] text-amber-900">
            <strong>Disclosure Notice:</strong> The public message below is shown on the customer tracking link.
            Keep internal workshop notes, supplier pricing, or staff remarks strictly in the internal notes box.
          </div>

          {publishError && (
            <div className="p-2.5 bg-red-50 border border-red-200 rounded text-red-800 flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
              <span>{publishError}</span>
            </div>
          )}

          <div>
            <label htmlFor="pub-cust-update" className="block font-semibold text-slate-700 mb-1 flex items-center space-x-1">
              <Globe className="w-3.5 h-3.5 text-blue-600" />
              <span>Customer-Visible Progress Message <span className="text-red-500">*</span></span>
            </label>
            <textarea
              id="pub-cust-update"
              rows={2}
              value={publicUpdate}
              onChange={(e) => setPublicUpdate(e.target.value)}
              placeholder="e.g. Spare bearing arrived; technician is assembling and calibrating the spindle."
              className="w-full px-3 py-2 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600 resize-none"
            />
          </div>

          <div>
            <label htmlFor="pub-internal-note" className="block font-semibold text-slate-700 mb-1 flex items-center space-x-1">
              <Lock className="w-3.5 h-3.5 text-slate-500" />
              <span>Confidential Internal Office Note (Optional, Hidden from Customer)</span>
            </label>
            <input
              id="pub-internal-note"
              type="text"
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              placeholder="e.g. Spoke to customer; vendor invoice verified internally"
              className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isPublishing || !publicUpdate.trim()}
              className="inline-flex items-center space-x-1.5 px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPublishing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>Publish Customer Update</span>
            </button>
          </div>
        </form>
      )}

      {/* Previously Published Updates */}
      <div className="pt-2 border-t border-slate-100 space-y-2">
        <h3 className="text-xs font-semibold text-slate-700">Previously Published Customer Messages</h3>
        {publishedEntries.length === 0 ? (
          <p className="text-xs text-slate-400 italic">No customer-visible updates logged in history yet.</p>
        ) : (
          <div className="space-y-2">
            {[...publishedEntries].reverse().map((entry) => (
              <div
                key={entry.id}
                className="p-3 bg-white border border-slate-200 rounded text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center space-x-1 text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                    <Globe className="w-3 h-3" />
                    <span>Public ({entry.to_status.replace(/_/g, ' ')})</span>
                  </span>
                  <time className="text-[11px] font-mono text-slate-400">
                    {new Date(entry.created_at).toLocaleString(undefined, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </time>
                </div>
                <p className="text-slate-800 font-medium">{entry.customer_visible_notes}</p>
                {entry.internal_notes && (
                  <p className="text-[11px] text-slate-500 flex items-center space-x-1">
                    <Lock className="w-3 h-3 text-slate-400 flex-shrink-0" />
                    <span>Internal note: {entry.internal_notes}</span>
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
