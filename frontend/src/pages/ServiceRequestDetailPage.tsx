import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { 
  ChevronRight, 
  ArrowLeft, 
  Printer, 
  User, 
  Phone, 
  Mail, 
  Building2, 
  Wrench, 
  AlertTriangle, 
  History, 
  AlertCircle,
  Loader2,
  UserCheck,
  HardHat
} from 'lucide-react';
import { serviceRequestService } from '../services/serviceRequest';
import { useAuth } from '../hooks/useAuth';
import { AssignTechnicianModal } from '../components/AssignTechnicianModal';
import { EstimateAndApprovalPanel } from '../components/office/EstimateAndApprovalPanel';
import { WorkshopAssessmentAndVerifyPanel } from '../components/office/WorkshopAssessmentAndVerifyPanel';
import { PaymentAndWaiverPanel } from '../components/office/PaymentAndWaiverPanel';
import { DeliveryConfirmationPanel } from '../components/office/DeliveryConfirmationPanel';
import { CustomerUpdatesPanel } from '../components/office/CustomerUpdatesPanel';
import type { 
  ServiceRequestDetailResponse, 
  ServiceRequestStatus, 
  PaymentStatus,
  TechnicianAssignmentRecord,
  EstimateApprovalHistoryRecord,
  PaymentSummaryResponse
} from '../types';

export const ServiceRequestDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isOfficeOrAdmin = user?.role === 'admin' || user?.role === 'office';

  const [request, setRequest] = useState<ServiceRequestDetailResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [isAssignModalOpen, setIsAssignModalOpen] = useState<boolean>(false);
  const [assignments, setAssignments] = useState<TechnicianAssignmentRecord[]>([]);
  const [estimateHistory, setEstimateHistory] = useState<EstimateApprovalHistoryRecord[]>([]);
  const [paymentSummary, setPaymentSummary] = useState<PaymentSummaryResponse | null>(null);
  const [loadingPayment, setLoadingPayment] = useState<boolean>(false);
  const [paymentLoadError, setPaymentLoadError] = useState<string | null>(null);

  const loadOfficeSubResources = useCallback(async (serviceRequestId: string) => {
    if (!isOfficeOrAdmin) return;
    setLoadingPayment(true);
    setPaymentLoadError(null);

    const [assignResult, estHistResult, payResult] = await Promise.allSettled([
      serviceRequestService.getTechnicianAssignments(serviceRequestId),
      serviceRequestService.getEstimateHistory(serviceRequestId),
      serviceRequestService.getPaymentSummary(serviceRequestId),
    ]);

    if (assignResult.status === 'fulfilled') {
      setAssignments(assignResult.value);
    } else {
      console.warn('Could not load assignment history:', assignResult.reason);
    }

    if (estHistResult.status === 'fulfilled') {
      setEstimateHistory(estHistResult.value);
    } else {
      console.warn('Could not load estimate history:', estHistResult.reason);
    }

    if (payResult.status === 'fulfilled') {
      setPaymentSummary(payResult.value);
    } else {
      setPaymentLoadError(
        payResult.reason?.message || 'Unable to load payment summary from server.'
      );
    }

    setLoadingPayment(false);
  }, [isOfficeOrAdmin]);

  const refreshAll = useCallback(async () => {
    if (!id) return;
    const data = await serviceRequestService.getServiceRequestByIdOrNumber(id);
    setRequest(data);
    if (isOfficeOrAdmin && data?.id) {
      await loadOfficeSubResources(data.id);
    }
  }, [id, isOfficeOrAdmin, loadOfficeSubResources]);

  useEffect(() => {
    let isMounted = true;

    const fetchDetails = async () => {
      if (!id) {
        setLoading(false);
        setError('Missing service request ID');
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const data = await serviceRequestService.getServiceRequestByIdOrNumber(id);
        if (isMounted) {
          setRequest(data);
          if (isOfficeOrAdmin && data?.id) {
            await loadOfficeSubResources(data.id);
          }
        }
      } catch (err: any) {
        if (isMounted) {
          setError(err.message || 'Service request not found');
          setRequest(null);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchDetails();

    return () => {
      isMounted = false;
    };
  }, [id, isOfficeOrAdmin, loadOfficeSubResources]);

  const handleAssigned = (updated: ServiceRequestDetailResponse) => {
    setRequest(updated);
    if (updated.id && isOfficeOrAdmin) {
      serviceRequestService.getTechnicianAssignments(updated.id)
        .then(setAssignments)
        .catch(console.warn);
    }
  };

  // Handle native browser printing with clean styling
  const handlePrint = () => {
    window.print();
  };

  // Status Badge Helper matching backend enums
  const getStatusBadge = (status: ServiceRequestStatus) => {
    switch (status) {
      case 'received':
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 mr-1.5"></span>
            Received
          </span>
        );
      case 'diagnosing':
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mr-1.5 animate-pulse"></span>
            Diagnosing
          </span>
        );
      case 'estimated':
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded text-xs font-semibold bg-orange-50 text-orange-700 border border-orange-200">
            <span className="w-1.5 h-1.5 rounded-full bg-orange-500 mr-1.5"></span>
            Estimated
          </span>
        );
      case 'approved':
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded text-xs font-semibold bg-teal-50 text-teal-700 border border-teal-200">
            <span className="w-1.5 h-1.5 rounded-full bg-teal-500 mr-1.5"></span>
            Approved
          </span>
        );
      case 'repairing':
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-600 mr-1.5"></span>
            Under Repair
          </span>
        );
      case 'waiting_parts':
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 mr-1.5"></span>
            Waiting for Parts
          </span>
        );
      case 'testing':
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200">
            <span className="w-1.5 h-1.5 rounded-full bg-purple-600 mr-1.5"></span>
            Testing & QA
          </span>
        );
      case 'ready_for_delivery':
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 mr-1.5"></span>
            Ready for Delivery
          </span>
        );
      case 'delivered':
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded text-xs font-semibold bg-slate-100 text-slate-800 border border-slate-300">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-600 mr-1.5"></span>
            Delivered
          </span>
        );
      case 'cancelled':
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded text-xs font-semibold bg-slate-100 text-slate-500 border border-slate-200">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-300 mr-1.5"></span>
            Cancelled
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded text-xs font-semibold bg-slate-100 text-slate-700">
            {status}
          </span>
        );
    }
  };

  // Payment Badge Helper
  const getPaymentBadge = (status: PaymentStatus) => {
    switch (status) {
      case 'paid':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
            Paid
          </span>
        );
      case 'partial':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200">
            Partial
          </span>
        );
      case 'pending':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-200">
            Pending
          </span>
        );
      case 'waived':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold uppercase tracking-wider bg-slate-100 text-slate-600 border border-slate-200">
            Waived
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold uppercase tracking-wider bg-slate-100 text-slate-700">
            {status}
          </span>
        );
    }
  };

  // 1. Loading State
  if (loading) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4 text-center">
        <Loader2 className="w-8 h-8 text-blue-600 animate-spin mx-auto mb-3" />
        <h2 className="text-base font-semibold text-slate-900">Loading Service Record</h2>
        <p className="text-xs text-slate-500 mt-1">Retrieving details from workshop database...</p>
      </div>
    );
  }

  // 2. Invalid or Missing Service ID Fallback
  if (error || !request) {
    return (
      <div className="max-w-2xl mx-auto py-12 px-4 text-center">
        <div className="w-14 h-14 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-4">
          <AlertCircle className="w-8 h-8 text-slate-400" />
        </div>
        <h2 className="text-xl font-bold text-slate-900">Service Request Not Found</h2>
        <p className="text-sm text-slate-500 mt-2">
          {error || `The requested Service Record ${id} could not be found or has not been registered in the database.`}
        </p>
        <div className="mt-6 flex justify-center space-x-3">
          <Link
            to="/service-requests"
            className="inline-flex items-center space-x-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-sm font-semibold shadow-sm transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Service Requests</span>
          </Link>
        </div>
      </div>
    );
  }

  const createdDate = new Date(request.created_at);
  const dateReceived = createdDate.toLocaleDateString(undefined, { 
    year: 'numeric', 
    month: 'short', 
    day: 'numeric' 
  });
  const timeReceived = createdDate.toLocaleTimeString(undefined, { 
    hour: '2-digit', 
    minute: '2-digit' 
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* 2. Breadcrumb Navigation (Hidden when printing) */}
      <nav className="print:hidden flex items-center space-x-2 text-xs text-slate-500 font-medium">
        <Link to="/" className="hover:text-slate-800 transition-colors">
          Dashboard
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        <Link to="/service-requests" className="hover:text-slate-800 transition-colors">
          Service Requests
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        <span className="text-slate-800 font-semibold">{request.service_number}</span>
      </nav>

      {/* 3. Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center space-x-3">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 font-mono">
              {request.service_number}
            </h1>
            {getStatusBadge(request.status)}
          </div>
          <p className="text-xs text-slate-500 mt-1 flex items-center space-x-2">
            <span>Intake Date: <strong className="text-slate-700">{dateReceived}</strong></span>
            <span>•</span>
            <span>Time: <strong className="text-slate-700">{timeReceived}</strong></span>
          </p>
        </div>

        {/* Action Buttons (Print & Back) */}
        <div className="print:hidden flex items-center space-x-2.5">
          <button
            type="button"
            onClick={() => navigate('/service-requests')}
            className="inline-flex items-center space-x-1.5 px-3 py-2 border border-slate-300 rounded-md bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-sm transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Requests</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center space-x-1.5 px-3.5 py-2 border border-slate-300 rounded-md bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-sm transition-colors"
          >
            <Printer className="w-3.5 h-3.5 text-slate-600" />
            <span>Print Service Slip</span>
          </button>
        </div>
      </div>

      {/* 4. Two-Column Layout: Primary Information (Left 2/3) + Operational Panel (Right 1/3) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* ========================================================
            LEFT COLUMN (Sections A, B, C, D, E)
           ======================================================== */}
        <div className="lg:col-span-2 space-y-6">
          {/* SECTION A — Customer Information */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="flex items-center space-x-2 pb-3 border-b border-slate-100 text-slate-800 font-semibold">
              <User className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm uppercase tracking-wider">Customer Information</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-slate-400 font-medium">Customer Full Name:</span>
                <div className="text-sm font-bold text-slate-900 mt-0.5">{request.customer?.full_name || 'N/A'}</div>
              </div>

              <div>
                <span className="text-slate-400 font-medium">Company / Business Name:</span>
                <div className="text-sm font-semibold text-slate-800 mt-0.5 flex items-center">
                  <Building2 className="w-3.5 h-3.5 mr-1 text-slate-400 flex-shrink-0" />
                  <span>{request.customer?.company_name || 'Individual Customer'}</span>
                </div>
              </div>

              <div>
                <span className="text-slate-400 font-medium">Contact Number:</span>
                <div className="text-xs font-mono font-semibold text-slate-900 mt-0.5 flex items-center">
                  <Phone className="w-3.5 h-3.5 mr-1.5 text-blue-600 flex-shrink-0" />
                  <span>{request.customer?.mobile_number || 'N/A'}</span>
                </div>
              </div>

              <div>
                <span className="text-slate-400 font-medium">Email Address:</span>
                <div className="text-xs font-mono text-slate-700 mt-0.5 flex items-center">
                  <Mail className="w-3.5 h-3.5 mr-1.5 text-slate-400 flex-shrink-0" />
                  <span>{request.customer?.email || 'N/A'}</span>
                </div>
              </div>

              <div>
                <span className="text-slate-400 font-medium">Customer Type:</span>
                <div className="text-xs font-medium text-slate-800 mt-0.5 capitalize">
                  {request.customer?.customer_type === 'business' ? 'Commercial Business' : 'Individual Workshop'}
                </div>
              </div>

              <div>
                <span className="text-slate-400 font-medium">Customer Address:</span>
                <div className="text-xs font-medium text-slate-800 mt-0.5">
                  <span className="text-slate-700">
                    {request.customer?.address || 'No address specified'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* SECTION B — Machine Information */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="flex items-center space-x-2 pb-3 border-b border-slate-100 text-slate-800 font-semibold">
              <Wrench className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm uppercase tracking-wider">Machinery Details</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-slate-400 font-medium">Equipment Category:</span>
                <div className="text-sm font-semibold text-slate-900 mt-0.5">{request.machine_category}</div>
              </div>

              <div>
                <span className="text-slate-400 font-medium">Manufacturer / Brand:</span>
                <div className="text-sm font-semibold text-slate-900 mt-0.5">{request.machine_brand}</div>
              </div>

              <div>
                <span className="text-slate-400 font-medium">Machine Model:</span>
                <div className="text-sm font-bold text-slate-900 mt-0.5">{request.machine_model}</div>
              </div>

              <div>
                <span className="text-slate-400 font-medium">Serial Number:</span>
                <div className="text-xs font-mono font-semibold text-slate-800 mt-0.5">
                  {request.machine_serial_number || <span className="text-slate-400 font-normal italic">Not specified on intake</span>}
                </div>
              </div>

              <div className="sm:col-span-2">
                <span className="text-slate-400 font-medium">Condition on Arrival:</span>
                <div className="text-xs text-slate-700 mt-0.5 bg-slate-50 p-2.5 rounded border border-slate-200">
                  {request.condition_notes || 'Standard workshop wear; no notable physical damage.'}
                </div>
              </div>

              <div className="sm:col-span-2">
                <span className="text-slate-400 font-medium">Accessories Received:</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {request.accessories_received ? (
                    request.accessories_received.split(',').map((acc) => acc.trim()).filter(Boolean).map((acc) => (
                      <span
                        key={acc}
                        className="text-xs bg-slate-100 text-slate-700 border border-slate-200 px-2.5 py-1 rounded"
                      >
                        {acc}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-400 italic">None specified</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* SECTION C — Reported Problem */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="flex items-center space-x-2 pb-3 border-b border-slate-100 text-slate-800 font-semibold">
              <AlertTriangle className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm uppercase tracking-wider">Reported Problem & Complaint</h2>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <span className="text-slate-400 font-medium">Customer Reported Fault:</span>
                <div className="mt-1 p-3 bg-red-50/40 border border-red-200 rounded text-slate-900 font-medium leading-relaxed">
                  {request.reported_problem}
                </div>
              </div>
            </div>
          </div>

          {/* SECTION D — Diagnosis, Workshop Progress & Office Verification */}
          <WorkshopAssessmentAndVerifyPanel
            request={request}
            isOfficeOrAdmin={isOfficeOrAdmin}
            onRefreshAll={refreshAll}
          />

          {/* SECTION E — Repair Estimate & Customer Decision */}
          {isOfficeOrAdmin && (
            <EstimateAndApprovalPanel
              request={request}
              estimateHistory={estimateHistory}
              isOfficeOrAdmin={isOfficeOrAdmin}
              onRefreshAll={refreshAll}
            />
          )}

          {/* SECTION F — Payment Collection, Waivers & Ledger */}
          {isOfficeOrAdmin && (
            <PaymentAndWaiverPanel
              serviceRequestId={request.id}
              paymentSummary={paymentSummary}
              loadingPayment={loadingPayment}
              paymentLoadError={paymentLoadError}
              isOfficeOrAdmin={isOfficeOrAdmin}
              onRefreshAll={refreshAll}
            />
          )}

          {/* SECTION G — Machine Handover & Delivery */}
          {isOfficeOrAdmin && (
            <DeliveryConfirmationPanel
              request={request}
              paymentSummary={paymentSummary}
              isOfficeOrAdmin={isOfficeOrAdmin}
              onRefreshAll={refreshAll}
            />
          )}

          {/* SECTION H — Customer-Visible Progress Updates */}
          {isOfficeOrAdmin && (
            <CustomerUpdatesPanel
              request={request}
              isOfficeOrAdmin={isOfficeOrAdmin}
              onRefreshAll={refreshAll}
            />
          )}

          {/* SECTION I — Service Activity Timeline */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="flex items-center space-x-2 pb-3 border-b border-slate-100 text-slate-800 font-semibold">
              <History className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm uppercase tracking-wider">Service Activity Timeline</h2>
            </div>

            <div className="flow-root pt-1">
              <ol className="relative border-l border-slate-200 ml-3 space-y-5">
                {request.status_history && request.status_history.length > 0 ? (
                  request.status_history.map((event) => (
                    <li key={event.id} className="ml-6">
                      <span className="absolute -left-2.5 flex items-center justify-center w-5 h-5 bg-blue-600 text-white rounded-full ring-4 ring-white">
                        <span className="w-1.5 h-1.5 rounded-full bg-white" />
                      </span>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <h3 className="text-xs font-bold text-slate-900 capitalize">
                          {event.to_status.replace(/_/g, ' ')}
                        </h3>
                        <time className="text-[11px] font-mono text-slate-400">
                          {new Date(event.created_at).toLocaleString(undefined, { 
                            dateStyle: 'medium', 
                            timeStyle: 'short' 
                          })}
                        </time>
                      </div>
                      {event.internal_notes && (
                        <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                          {event.internal_notes}
                        </p>
                      )}
                      <span className="text-[10px] text-slate-400 font-medium">
                        Logged by {event.changed_by_user?.full_name || 'System'}
                      </span>
                    </li>
                  ))
                ) : (
                  <li className="ml-6">
                    <span className="absolute -left-2.5 flex items-center justify-center w-5 h-5 bg-blue-600 text-white rounded-full ring-4 ring-white">
                      <span className="w-1.5 h-1.5 rounded-full bg-white" />
                    </span>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <h3 className="text-xs font-bold text-slate-900">Intake Registered</h3>
                      <time className="text-[11px] font-mono text-slate-400">
                        {new Date(request.created_at).toLocaleString(undefined, { 
                          dateStyle: 'medium', 
                          timeStyle: 'short' 
                        })}
                      </time>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Service request created and assigned initial status: {request.status}
                    </p>
                    <span className="text-[10px] text-slate-400 font-medium">
                      Logged by {request.registered_by_user?.full_name || 'Office Intake Staff'}
                    </span>
                  </li>
                )}
              </ol>
            </div>
          </div>

          {/* SECTION F — Technician Assignment History Audit Trail */}
          {isOfficeOrAdmin && assignments.length > 0 && (
            <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-4">
              <div className="flex items-center space-x-2 pb-3 border-b border-slate-100 text-slate-800 font-semibold">
                <UserCheck className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm uppercase tracking-wider">Technician Assignment History</h2>
              </div>
              <div className="divide-y divide-slate-100">
                {assignments.map((a) => (
                  <div key={a.id} className="py-2.5 first:pt-0 last:pb-0 text-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <span className="font-semibold text-slate-800 flex items-center">
                        <HardHat className="w-3.5 h-3.5 text-blue-600 mr-1.5 flex-shrink-0" />
                        {a.technician_name || 'Technician'}
                      </span>
                      <time className="text-[11px] font-mono text-slate-400">
                        {new Date(a.assigned_at).toLocaleString(undefined, { 
                          dateStyle: 'medium', 
                          timeStyle: 'short' 
                        })}
                      </time>
                    </div>
                    {a.reassignment_reason && (
                      <div className="text-slate-600 mt-1 text-[11px] bg-slate-50 p-2 rounded border border-slate-200">
                        <span className="font-semibold text-slate-700">Reason / Note:</span> {a.reassignment_reason}
                      </div>
                    )}
                    <div className="text-[10px] text-slate-400 mt-1">
                      Assigned by {a.assigned_by_name || 'Office Staff'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ========================================================
            RIGHT COLUMN: Operational Summary Panel
           ======================================================== */}
        <div className="lg:col-span-1 space-y-6 lg:sticky lg:top-4">
          <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-5 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 pb-2 border-b border-slate-100">
              Operational Status
            </h3>

            <div className="space-y-3.5 text-xs">
              {/* Current Status */}
              <div>
                <span className="text-slate-400 font-medium">Current Status:</span>
                <div className="mt-1">{getStatusBadge(request.status)}</div>
              </div>

              {/* Assigned Technician */}
              <div>
                <span className="text-slate-400 font-medium">Assigned Technician:</span>
                <div className="text-xs font-semibold text-slate-900 mt-0.5">
                  {request.assigned_technician?.full_name ? (
                    <span className="flex items-center text-slate-900 font-medium">
                      <HardHat className="w-3.5 h-3.5 text-blue-600 mr-1.5 flex-shrink-0" />
                      {request.assigned_technician.full_name}
                    </span>
                  ) : (
                    <span className="inline-block text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                      Unassigned
                    </span>
                  )}
                </div>
              </div>

              {/* Service Priority */}
              <div>
                <span className="text-slate-400 font-medium">Service Priority:</span>
                <div className="mt-0.5">
                  <span className={`text-[11px] font-semibold uppercase px-2 py-0.5 rounded ${
                    request.urgency === 'urgent'
                      ? 'bg-red-50 text-red-700 border border-red-200'
                      : request.urgency === 'high'
                      ? 'bg-amber-50 text-amber-700 border border-amber-200'
                      : 'bg-slate-100 text-slate-700'
                  }`}>
                    {request.urgency}
                  </span>
                </div>
              </div>

              {/* Payment Status */}
              <div>
                <span className="text-slate-400 font-medium">Payment Status:</span>
                <div className="mt-1">
                  {getPaymentBadge(paymentSummary?.payment_status ?? request.payment_status)}
                </div>
              </div>

              {/* Customer Public Live Tracking Notice */}
              <div className="pt-2 border-t border-slate-100">
                <span className="text-slate-400 font-medium">Customer Tracking:</span>
                <div className="mt-1 text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded border border-slate-200 leading-relaxed">
                  One-time tracking link was issued to customer at intake. For customer security, raw tracking tokens are not stored in plain text.
                </div>
              </div>

              {/* Financials */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Estimated Repair:</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {request.estimated_cost != null ? `₹${Number(request.estimated_cost).toFixed(2)}` : 'Pending Estimate'}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Estimate Approval:</span>
                  <span className="font-semibold capitalize text-slate-800">
                    {request.estimated_cost != null ? (request.estimate_approval_status || 'pending') : 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Billed / Final Charges:</span>
                  <span className="font-mono font-bold text-blue-600">
                    {request.final_charges != null ? `₹${Number(request.final_charges).toFixed(2)}` : 'Pending Final Bill'}
                  </span>
                </div>
                {paymentSummary && (
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Balance Due:</span>
                    <span className="font-mono font-bold text-slate-900">
                      ₹{Number(paymentSummary.balance_due).toFixed(2)}
                    </span>
                  </div>
                )}
              </div>

              {/* Last Updated */}
              <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-400 flex items-center justify-between">
                <span>Last updated:</span>
                <span className="font-mono text-slate-600">
                  {request.updated_at 
                    ? new Date(request.updated_at).toLocaleString() 
                    : new Date(request.created_at).toLocaleString()}
                </span>
              </div>
            </div>

            {/* Operational Actions */}
            {isOfficeOrAdmin && (
              <div className="pt-4 border-t border-slate-100 space-y-2 print:hidden">
                <button
                  type="button"
                  onClick={() => setIsAssignModalOpen(true)}
                  className="w-full py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-semibold shadow-sm transition-colors flex items-center justify-center space-x-1.5"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>
                    {request.assigned_technician ? 'Reassign Technician' : 'Assign Technician'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Technician Assignment Modal */}
      {request && (
        <AssignTechnicianModal
          isOpen={isAssignModalOpen}
          onClose={() => setIsAssignModalOpen(false)}
          serviceRequest={request}
          onAssigned={handleAssigned}
        />
      )}
    </div>
  );
};
