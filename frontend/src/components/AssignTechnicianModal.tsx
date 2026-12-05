import React, { useState, useEffect } from 'react';
import { 
  X, 
  UserCheck, 
  AlertCircle, 
  CheckCircle2, 
  Loader2, 
  HardHat, 
  AlertTriangle 
} from 'lucide-react';
import { serviceRequestService } from '../services/serviceRequest';
import { useAuth } from '../hooks/useAuth';
import type { 
  ServiceRequest, 
  ServiceRequestDetailResponse, 
  User 
} from '../types';

interface AssignTechnicianModalProps {
  isOpen: boolean;
  onClose: () => void;
  serviceRequest: ServiceRequest | ServiceRequestDetailResponse;
  onAssigned: (updatedRequest: ServiceRequestDetailResponse) => void;
}

export const AssignTechnicianModal: React.FC<AssignTechnicianModalProps> = ({
  isOpen,
  onClose,
  serviceRequest,
  onAssigned,
}) => {
  const { user } = useAuth();
  const isOfficeOrAdmin = user?.role === 'admin' || user?.role === 'office';

  const [technicians, setTechnicians] = useState<User[]>([]);
  const [selectedTechId, setSelectedTechId] = useState<string>('');
  const [reassignmentReason, setReassignmentReason] = useState<string>('');
  const [internalNotes, setInternalNotes] = useState<string>('');
  
  const [isLoadingTechs, setIsLoadingTechs] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const isReassignment = Boolean(serviceRequest.assigned_technician_id || serviceRequest.assigned_technician);

  // Load technicians when modal opens
  useEffect(() => {
    if (!isOpen) return;

    setError(null);
    setSuccessMessage(null);
    setReassignmentReason('');
    setInternalNotes('');

    // Preselect current technician if exists, otherwise empty
    setSelectedTechId(serviceRequest.assigned_technician_id || '');

    let isMounted = true;
    setIsLoadingTechs(true);

    serviceRequestService.getActiveTechnicians()
      .then((techs) => {
        if (isMounted) {
          setTechnicians(techs);
          // If no current assignment and we have techs, don't auto-force, let user choose explicitly
        }
      })
      .catch((err: any) => {
        if (isMounted) {
          console.error('Failed to load active technicians:', err);
          setError(err.message || 'Failed to load technicians list from server.');
        }
      })
      .finally(() => {
        if (isMounted) setIsLoadingTechs(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, serviceRequest]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOfficeOrAdmin) {
      setError('Only office staff and administrators have permission to assign technicians.');
      return;
    }

    if (!selectedTechId) {
      setError('Please select an active technician from the list.');
      return;
    }

    if (selectedTechId === serviceRequest.assigned_technician_id) {
      setError('The selected technician is already assigned to this service request.');
      return;
    }

    // Enforce non-empty reassignment reason when reassigning
    if (isReassignment && !reassignmentReason.trim()) {
      setError('A meaningful reassignment reason is required when changing the assigned technician.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const payload = {
        technician_id: selectedTechId,
        internal_notes: internalNotes.trim() || undefined,
        reassignment_reason: reassignmentReason.trim() || undefined,
      };

      const updated = await serviceRequestService.assignTechnician(serviceRequest.id, payload);
      
      const techName = updated.assigned_technician?.full_name || 'Technician';
      setSuccessMessage(`Successfully assigned ${techName} to ${serviceRequest.service_number}`);
      
      // Notify parent component
      onAssigned(updated);

      // Brief delay to display positive feedback before closing
      setTimeout(() => {
        onClose();
      }, 1000);
    } catch (err: any) {
      console.error('Assignment error:', err);
      setError(err.message || 'Failed to assign technician. Please verify technician status and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div 
        className="bg-white rounded-lg border border-slate-200 shadow-xl max-w-lg w-full overflow-hidden transition-all animate-in fade-in-50 zoom-in-95 duration-150"
        role="dialog"
        aria-modal="true"
        aria-labelledby="assign-modal-title"
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-md bg-blue-100 text-blue-700 flex items-center justify-center">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 id="assign-modal-title" className="text-base font-bold text-slate-900 leading-tight">
                {isReassignment ? 'Reassign Technician' : 'Assign Technician'}
              </h2>
              <div className="text-xs text-slate-500 font-mono mt-0.5">
                {serviceRequest.service_number} • {serviceRequest.machine_brand} {serviceRequest.machine_model}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isSubmitting}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-md hover:bg-slate-100 transition-colors disabled:opacity-50"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body / Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Current Assignment Status Pill */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-md flex items-center justify-between text-xs">
            <span className="text-slate-500 font-medium">Currently Assigned:</span>
            {serviceRequest.assigned_technician?.full_name ? (
              <span className="font-semibold text-slate-800 flex items-center">
                <HardHat className="w-3.5 h-3.5 text-blue-600 mr-1.5" />
                {serviceRequest.assigned_technician.full_name}
              </span>
            ) : (
              <span className="font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                Unassigned
              </span>
            )}
          </div>

          {/* Feedback alerts */}
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800 flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-800 flex items-start space-x-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Technician Selection */}
          <div className="space-y-1.5">
            <label htmlFor="technician-select" className="block text-xs font-semibold text-slate-700">
              Select Available Technician <span className="text-red-500">*</span>
            </label>

            {isLoadingTechs ? (
              <div className="py-3 px-3 bg-slate-50 rounded-md border border-slate-200 flex items-center space-x-2 text-xs text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                <span>Loading available technicians...</span>
              </div>
            ) : technicians.length === 0 ? (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-800 flex items-start space-x-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <span>No active technicians available in the system. Please ensure technician accounts are active.</span>
              </div>
            ) : (
              <select
                id="technician-select"
                value={selectedTechId}
                onChange={(e) => {
                  setSelectedTechId(e.target.value);
                  setError(null);
                }}
                disabled={isSubmitting}
                className="w-full text-xs rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-800 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-slate-100 disabled:cursor-not-allowed"
                required
              >
                <option value="">-- Choose an active technician --</option>
                {technicians.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name} ({t.email})
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Reassignment Reason (Mandatory when changing an existing technician) */}
          {isReassignment ? (
            <div className="space-y-1.5">
              <label htmlFor="reassignment-reason" className="block text-xs font-semibold text-slate-700">
                Reassignment Reason <span className="text-red-500">*</span>
                <span className="text-slate-400 font-normal ml-1">(Required for audit trail)</span>
              </label>
              <input
                id="reassignment-reason"
                type="text"
                value={reassignmentReason}
                onChange={(e) => {
                  setReassignmentReason(e.target.value);
                  setError(null);
                }}
                disabled={isSubmitting}
                placeholder="e.g. Technician on leave, workload rebalance, specialized repair required"
                className={`w-full text-xs rounded-md border px-3 py-2 text-slate-800 placeholder-slate-400 shadow-sm focus:outline-none focus:ring-1 disabled:bg-slate-100 ${
                  reassignmentReason.trim()
                    ? 'border-slate-300 focus:border-blue-500 focus:ring-blue-500'
                    : 'border-amber-300 focus:border-amber-500 focus:ring-amber-500'
                }`}
                required
              />
              {!reassignmentReason.trim() && (
                <p className="text-[11px] text-amber-600 flex items-center mt-1">
                  <AlertCircle className="w-3 h-3 mr-1 flex-shrink-0" />
                  Please provide a reason for reassigning to a different technician.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-1.5">
              <label htmlFor="reassignment-reason" className="block text-xs font-semibold text-slate-700">
                Assignment Note <span className="text-slate-400 font-normal">(Optional audit note)</span>
              </label>
              <input
                id="reassignment-reason"
                type="text"
                value={reassignmentReason}
                onChange={(e) => {
                  setReassignmentReason(e.target.value);
                  setError(null);
                }}
                disabled={isSubmitting}
                placeholder="e.g. Initial triage, priority diagnostic inspection"
                className="w-full text-xs rounded-md border border-slate-300 px-3 py-2 text-slate-800 placeholder-slate-400 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-slate-100"
              />
            </div>
          )}

          {/* Internal Dispatch Notes */}
          <div className="space-y-1.5">
            <label htmlFor="dispatch-notes" className="block text-xs font-semibold text-slate-700">
              Internal Workshop Notes <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <textarea
              id="dispatch-notes"
              rows={2}
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              disabled={isSubmitting}
              placeholder="e.g. Customer requested motor winding inspection before 2 PM"
              className="w-full text-xs rounded-md border border-slate-300 px-3 py-2 text-slate-800 placeholder-slate-400 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-slate-100 resize-none"
            />
          </div>

          {/* Modal Actions */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-end space-x-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-md transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                isSubmitting || 
                isLoadingTechs || 
                technicians.length === 0 || 
                !selectedTechId ||
                selectedTechId === serviceRequest.assigned_technician_id ||
                (isReassignment && !reassignmentReason.trim())
              }
              className="inline-flex items-center space-x-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-md shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving Assignment...</span>
                </>
              ) : (
                <>
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>{isReassignment ? 'Confirm Reassignment' : 'Assign Technician'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
