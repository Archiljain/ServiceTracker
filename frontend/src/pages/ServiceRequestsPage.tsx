import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { 
  ClipboardList, 
  Clock, 
  Wrench, 
  CheckCircle2, 
  PlusCircle, 
  Search, 
  X, 
  ArrowUpDown, 
  ArrowUpRight, 
  Loader2, 
  AlertCircle,
  HardHat
} from 'lucide-react';
import { serviceRequestService } from '../services/serviceRequest';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { AssignTechnicianModal } from '../components/AssignTechnicianModal';
import type { 
  ServiceRequest, 
  ServiceRequestStatus, 
  PaymentStatus, 
  ServiceRequestUrgency,
  ServiceRequestMetrics,
  User 
} from '../types';

const PAGE_SIZE = 20;

export const ServiceRequestsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { isHi } = useLanguage();
  const isOfficeOrAdmin = user?.role === 'admin' || user?.role === 'office';

  // Filter and search states
  const [searchTerm, setSearchTerm] = useState(() => searchParams.get('q') || searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<string>('all');
  const [urgencyFilter, setUrgencyFilter] = useState<string>('all');
  const [machineBrandFilter, setMachineBrandFilter] = useState<string>('');
  const [assignedTechnicianFilter, setAssignedTechnicianFilter] = useState<string>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  // Available technicians list for filter dropdown
  const [technicians, setTechnicians] = useState<User[]>([]);

  // Assignment modal and toast states
  const [selectedRequestForAssign, setSelectedRequestForAssign] = useState<ServiceRequest | null>(null);
  const [assignmentToast, setAssignmentToast] = useState<string | null>(null);

  // Keep search state aligned if header search parameter changes
  useEffect(() => {
    const q = searchParams.get('q') || searchParams.get('search');
    if (q !== null && q !== searchTerm) {
      setSearchTerm(q);
    }
  }, [searchParams]);

  // Load technicians on mount
  useEffect(() => {
    let isMounted = true;
    serviceRequestService.getActiveTechnicians()
      .then((techs) => {
        if (isMounted) setTechnicians(techs);
      })
      .catch((err) => {
        console.error('Failed to load active technicians for filter dropdown:', err);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  // Data states
  const [records, setRecords] = useState<ServiceRequest[]>([]);
  const [metrics, setMetrics] = useState<ServiceRequestMetrics>({
    total: 0,
    total_active: 0,
    in_diagnosis: 0,
    under_repair: 0,
    ready_or_delivered: 0,
    ready_for_delivery: 0,
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [hasMore, setHasMore] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Sorting state: 'desc' (newest first) or 'asc' (oldest first)
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');

  // Request race-condition guard
  const activeRequestIdRef = useRef<number>(0);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // Fetch first page of records whenever filters or search change
  const fetchInitialRecords = useCallback(async () => {
    const currentRequestId = ++activeRequestIdRef.current;
    setIsLoading(true);
    setError(null);
    setHasMore(true);

    const combinedSearch = [searchTerm.trim(), machineBrandFilter.trim()].filter(Boolean).join(' ') || undefined;

    const officeQueueParams = {
      search: combinedSearch,
      status: statusFilter !== 'all' ? (statusFilter as ServiceRequestStatus) : undefined,
      payment_status: paymentStatusFilter !== 'all' ? (paymentStatusFilter as PaymentStatus) : undefined,
      urgency: urgencyFilter !== 'all' ? (urgencyFilter as ServiceRequestUrgency) : undefined,
      assigned_technician_id: assignedTechnicianFilter !== 'all' ? assignedTechnicianFilter : undefined,
      start_date: startDate || undefined,
      end_date: endDate || undefined,
      sort_by: sortOrder === 'desc' ? ('newest' as const) : ('oldest' as const),
      offset: 0,
      limit: PAGE_SIZE,
    };

    const metricsParams = {
      search: searchTerm.trim() || undefined,
      status: statusFilter !== 'all' ? (statusFilter as ServiceRequestStatus) : undefined,
      payment_status: paymentStatusFilter !== 'all' ? (paymentStatusFilter as PaymentStatus) : undefined,
      urgency: urgencyFilter !== 'all' ? (urgencyFilter as ServiceRequestUrgency) : undefined,
      machine_brand: machineBrandFilter.trim() || undefined,
      assigned_technician_id: assignedTechnicianFilter !== 'all' ? assignedTechnicianFilter : undefined,
      start_date: startDate || undefined,
      end_date: endDate || undefined,
    };

    try {
      // Fetch office queue page and reliable whole-database metrics simultaneously
      const [data, liveMetrics] = await Promise.all([
        serviceRequestService.getOfficeQueue(officeQueueParams),
        serviceRequestService.getMetrics(metricsParams),
      ]);

      if (currentRequestId === activeRequestIdRef.current) {
        setRecords(data);
        setMetrics(liveMetrics);
        setHasMore(data.length === PAGE_SIZE);
      }
    } catch (err: any) {
      if (currentRequestId === activeRequestIdRef.current) {
        setError(err.message || 'Failed to load service requests from server.');
        setRecords([]);
        setHasMore(false);
      }
    } finally {
      if (currentRequestId === activeRequestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [
    searchTerm, 
    statusFilter, 
    paymentStatusFilter, 
    urgencyFilter, 
    machineBrandFilter, 
    assignedTechnicianFilter, 
    startDate, 
    endDate,
    sortOrder
  ]);

  // Trigger initial fetch on filter change
  useEffect(() => {
    fetchInitialRecords();
  }, [fetchInitialRecords]);

  // Load next page of records (infinite scroll)
  const loadMoreRecords = useCallback(async () => {
    if (isLoading || isLoadingMore || !hasMore) return;

    const currentRequestId = activeRequestIdRef.current;
    setIsLoadingMore(true);

    const combinedSearch = [searchTerm.trim(), machineBrandFilter.trim()].filter(Boolean).join(' ') || undefined;

    try {
      const nextBatch = await serviceRequestService.getOfficeQueue({
        search: combinedSearch,
        status: statusFilter !== 'all' ? (statusFilter as ServiceRequestStatus) : undefined,
        payment_status: paymentStatusFilter !== 'all' ? (paymentStatusFilter as PaymentStatus) : undefined,
        urgency: urgencyFilter !== 'all' ? (urgencyFilter as ServiceRequestUrgency) : undefined,
        assigned_technician_id: assignedTechnicianFilter !== 'all' ? assignedTechnicianFilter : undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        sort_by: sortOrder === 'desc' ? 'newest' : 'oldest',
        offset: records.length,
        limit: PAGE_SIZE,
      });

      if (currentRequestId === activeRequestIdRef.current) {
        if (nextBatch.length === 0) {
          setHasMore(false);
        } else {
          // Deduplicate records by ID
          setRecords((prev) => {
            const existingIds = new Set(prev.map((r) => r.id));
            const uniqueIncoming = nextBatch.filter((r) => !existingIds.has(r.id));
            return [...prev, ...uniqueIncoming];
          });
          setHasMore(nextBatch.length === PAGE_SIZE);
        }
      }
    } catch (err: any) {
      console.error('Failed to load next page of service requests:', err);
      setHasMore(false);
    } finally {
      if (currentRequestId === activeRequestIdRef.current) {
        setIsLoadingMore(false);
      }
    }
  }, [
    isLoading, 
    isLoadingMore, 
    hasMore, 
    records.length, 
    searchTerm, 
    statusFilter, 
    paymentStatusFilter, 
    urgencyFilter, 
    machineBrandFilter, 
    assignedTechnicianFilter, 
    startDate, 
    endDate,
    sortOrder
  ]);

  // IntersectionObserver for sentinel element
  useEffect(() => {
    const target = sentinelRef.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry.isIntersecting && hasMore && !isLoading && !isLoadingMore) {
          loadMoreRecords();
        }
      },
      {
        root: null,
        rootMargin: '150px',
        threshold: 0.1,
      }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, isLoading, isLoadingMore, loadMoreRecords]);

  // Clear all filters back to default
  const handleClearFilters = () => {
    setSearchTerm('');
    setStatusFilter('all');
    setPaymentStatusFilter('all');
    setUrgencyFilter('all');
    setMachineBrandFilter('');
    setAssignedTechnicianFilter('all');
    setStartDate('');
    setEndDate('');
  };

  const hasActiveFilters = 
    searchTerm.trim() !== '' || 
    statusFilter !== 'all' || 
    paymentStatusFilter !== 'all' ||
    urgencyFilter !== 'all' ||
    machineBrandFilter.trim() !== '' ||
    assignedTechnicianFilter !== 'all' ||
    startDate !== '' || 
    endDate !== '';

  // Sort displayed records locally for toggled view
  const sortedRecords = [...records].sort((a, b) => {
    const dateA = new Date(a.created_at).getTime();
    const dateB = new Date(b.created_at).getTime();
    return sortOrder === 'desc' ? dateB - dateA : dateA - dateB;
  });

  // Status Badge Helper
  const getStatusBadge = (status: ServiceRequestStatus) => {
    switch (status) {
      case 'received':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 mr-1.5"></span>
            Received
          </span>
        );
      case 'diagnosing':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mr-1.5 animate-pulse"></span>
            Diagnosing
          </span>
        );
      case 'estimated':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-orange-50 text-orange-700 border border-orange-200">
            <span className="w-1.5 h-1.5 rounded-full bg-orange-500 mr-1.5"></span>
            Estimated
          </span>
        );
      case 'approved':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-teal-50 text-teal-700 border border-teal-200">
            <span className="w-1.5 h-1.5 rounded-full bg-teal-500 mr-1.5"></span>
            Approved
          </span>
        );
      case 'repairing':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-600 mr-1.5"></span>
            Repairing
          </span>
        );
      case 'waiting_parts':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 mr-1.5"></span>
            Waiting Parts
          </span>
        );
      case 'testing':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-purple-50 text-purple-700 border border-purple-200">
            <span className="w-1.5 h-1.5 rounded-full bg-purple-600 mr-1.5"></span>
            Testing
          </span>
        );
      case 'ready_for_delivery':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 mr-1.5"></span>
            Ready for Delivery
          </span>
        );
      case 'delivered':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-800 border border-slate-300">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-600 mr-1.5"></span>
            Delivered
          </span>
        );
      case 'cancelled':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-500 border border-slate-200">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-300 mr-1.5"></span>
            Cancelled
          </span>
        );
    }
  };

  // Payment Status Badge Helper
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

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* 1. Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {isHi ? 'सर्विस अनुरोध' : 'Service Requests'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {isHi
              ? 'मशीन सर्विस अनुरोध प्रबंधित करें, मरम्मत की प्रगति देखें और तकनीशियन असाइन करें।'
              : 'Manage machine service requests, monitor repair progress and coordinate technicians.'}
          </p>
        </div>
        <div className="flex items-center space-x-3 flex-wrap">
          <Link
            to="/service-requests/new"
            className="inline-flex items-center justify-center space-x-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-md shadow-sm transition-colors"
          >
            <PlusCircle className="w-4 h-4" />
            <span>{isHi ? 'नया सर्विस अनुरोध' : 'New Service Request'}</span>
          </Link>
        </div>
      </div>

      {/* Assignment Success Notification Toast */}
      {assignmentToast && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-md text-xs font-medium flex items-center justify-between shadow-sm animate-in fade-in duration-150">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>{assignmentToast}</span>
          </div>
          <button
            onClick={() => setAssignmentToast(null)}
            className="text-emerald-600 hover:text-emerald-800 p-0.5 rounded hover:bg-emerald-100"
            title="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 2. Compact Live Summary Pipeline Cards (Accurate Database Aggregates) */}
      <div className="grid grid-cols-4 gap-2 sm:gap-4">
        {/* Total Database Matches */}
        <div className="bg-white p-2.5 sm:p-4 rounded-lg border border-slate-200 shadow-sm flex items-center justify-between min-w-0">
          <div className="min-w-0">
            <span className="block text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-tight sm:tracking-wider truncate">
              {hasActiveFilters ? 'Filtered' : 'Total'}
            </span>
            <div className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5 sm:mt-1">{metrics.total}</div>
          </div>
          <div className="hidden sm:flex w-9 h-9 rounded-md bg-slate-100 text-slate-600 items-center justify-center flex-shrink-0">
            <ClipboardList className="w-4 h-4" />
          </div>
        </div>

        {/* In Diagnosis */}
        <div className="bg-white p-2.5 sm:p-4 rounded-lg border border-slate-200 shadow-sm flex items-center justify-between min-w-0">
          <div className="min-w-0">
            <span className="block text-[10px] sm:text-xs font-semibold text-amber-600 uppercase tracking-tight sm:tracking-wider truncate">
              Diagnosis
            </span>
            <div className="text-lg sm:text-xl font-bold text-amber-600 mt-0.5 sm:mt-1">{metrics.in_diagnosis}</div>
          </div>
          <div className="hidden sm:flex w-9 h-9 rounded-md bg-amber-50 text-amber-600 items-center justify-center flex-shrink-0">
            <Clock className="w-4 h-4" />
          </div>
        </div>

        {/* Under Repair */}
        <div className="bg-white p-2.5 sm:p-4 rounded-lg border border-slate-200 shadow-sm flex items-center justify-between min-w-0">
          <div className="min-w-0">
            <span className="block text-[10px] sm:text-xs font-semibold text-blue-600 uppercase tracking-tight sm:tracking-wider truncate">
              Repair
            </span>
            <div className="text-lg sm:text-xl font-bold text-blue-600 mt-0.5 sm:mt-1">{metrics.under_repair}</div>
          </div>
          <div className="hidden sm:flex w-9 h-9 rounded-md bg-blue-50 text-blue-600 items-center justify-center flex-shrink-0">
            <Wrench className="w-4 h-4" />
          </div>
        </div>

        {/* Ready / Delivered */}
        <div className="bg-white p-2.5 sm:p-4 rounded-lg border border-slate-200 shadow-sm flex items-center justify-between min-w-0">
          <div className="min-w-0">
            <span className="block text-[10px] sm:text-xs font-semibold text-emerald-600 uppercase tracking-tight sm:tracking-wider truncate">
              Ready
            </span>
            <div className="text-lg sm:text-xl font-bold text-emerald-600 mt-0.5 sm:mt-1">{metrics.ready_or_delivered}</div>
          </div>
          <div className="hidden sm:flex w-9 h-9 rounded-md bg-emerald-50 text-emerald-600 items-center justify-center flex-shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* 3. Comprehensive Filter Bar (Search, Status, Payment, Urgency, Brand, Technician, Date Range) */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 space-y-3">
        {/* Row 1: Search & Primary Classification */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {/* Search Input */}
          <div className="relative md:col-span-2">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search Service ID, customer, mobile, brand, model..."
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-md text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>

          {/* Repair Status Filter */}
          <div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm text-slate-800 bg-white focus:outline-none focus:ring-1 focus:ring-blue-600 focus:border-blue-600"
            >
              <option value="all">All Repair Statuses</option>
              <option value="received">Received</option>
              <option value="diagnosing">Diagnosing</option>
              <option value="estimated">Estimated</option>
              <option value="approved">Approved</option>
              <option value="repairing">Repairing</option>
              <option value="waiting_parts">Waiting Parts</option>
              <option value="testing">Testing</option>
              <option value="ready_for_delivery">Ready for Delivery</option>
              <option value="delivered">Delivered</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          {/* Payment Status Filter */}
          <div>
            <select
              value={paymentStatusFilter}
              onChange={(e) => setPaymentStatusFilter(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm text-slate-800 bg-white focus:outline-none focus:ring-1 focus:ring-blue-600 focus:border-blue-600"
            >
              <option value="all">All Payment Statuses</option>
              <option value="pending">Pending Payment</option>
              <option value="partial">Partial Payment</option>
              <option value="paid">Fully Paid</option>
              <option value="waived">Waived</option>
            </select>
          </div>
        </div>

        {/* Row 2: Secondary Attributes (Urgency, Brand, Technician, Dates) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          {/* Urgency Filter */}
          <div>
            <select
              value={urgencyFilter}
              onChange={(e) => setUrgencyFilter(e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-300 rounded-md text-xs text-slate-800 bg-white focus:outline-none focus:ring-1 focus:ring-blue-600 focus:border-blue-600"
            >
              <option value="all">All Urgency Levels</option>
              <option value="normal">Normal Priority</option>
              <option value="high">High Priority</option>
              <option value="urgent">Urgent Priority</option>
            </select>
          </div>

          {/* Machine Brand Filter */}
          <div>
            <input
              type="text"
              value={machineBrandFilter}
              onChange={(e) => setMachineBrandFilter(e.target.value)}
              placeholder="Filter by Brand (e.g. Juki)..."
              className="w-full px-3 py-1.5 border border-slate-300 rounded-md text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>

          {/* Assigned Technician Filter */}
          <div>
            <select
              value={assignedTechnicianFilter}
              onChange={(e) => setAssignedTechnicianFilter(e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-300 rounded-md text-xs text-slate-800 bg-white focus:outline-none focus:ring-1 focus:ring-blue-600 focus:border-blue-600"
            >
              <option value="all">All Technicians</option>
              {technicians.map((tech) => (
                <option key={tech.id} value={tech.id}>
                  {tech.full_name}
                </option>
              ))}
            </select>
          </div>

          {/* Date Range Inputs */}
          <div className="flex items-center space-x-1">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              title="Intake start date"
              className="w-1/2 px-2 py-1 border border-slate-300 rounded text-slate-700 bg-white text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
            <span className="text-slate-400 text-xs">-</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              title="Intake end date"
              className="w-1/2 px-2 py-1 border border-slate-300 rounded text-slate-700 bg-white text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
          </div>
        </div>

        {/* Row 3: Active Filters Count & Reset */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
          <div className="flex items-center space-x-2 text-slate-500">
            <span>
              Database Matches: <strong className="font-semibold text-slate-900">{metrics.total}</strong>
            </span>
            <span>•</span>
            <span>
              Loaded on Screen: <strong className="font-semibold text-slate-900">{records.length}</strong>
            </span>
          </div>

          <div className="flex items-center space-x-3">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex items-center space-x-1 text-xs font-semibold text-rose-600 hover:text-rose-800 hover:bg-rose-50 px-2.5 py-1 rounded transition-colors border border-rose-200"
              >
                <X className="w-3.5 h-3.5" />
                <span>Reset All Filters</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="bg-red-50 border border-red-300 rounded-lg p-4 text-red-900 flex items-start space-x-3 shadow-sm">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="text-xs font-bold uppercase tracking-wider text-red-800">Error Loading Requests</h4>
            <p className="text-xs text-red-700">{error}</p>
            <button
              onClick={() => fetchInitialRecords()}
              className="mt-2 text-xs font-semibold text-red-800 underline hover:no-underline"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* 4. Requests List / Table */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
        {/* Table Toolbar */}
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
          <div className="flex items-center space-x-2">
            <h2 className="text-sm font-semibold text-slate-800">Service Queue Records</h2>
            <span className="text-xs bg-slate-200 text-slate-700 px-2 py-0.5 rounded-full font-mono font-medium">
              {metrics.total} total
            </span>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 border border-slate-300 rounded-md bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium shadow-sm transition-colors"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
              <span>{sortOrder === 'desc' ? 'Newest First' : 'Oldest First'}</span>
            </button>
          </div>
        </div>

        {/* Loading Initial State */}
        {isLoading ? (
          <div className="py-20 flex flex-col items-center justify-center space-y-3">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
            <p className="text-xs text-slate-500 font-medium">Querying workshop database...</p>
          </div>
        ) : sortedRecords.length === 0 ? (
          <div className="py-16 text-center px-4">
            <ClipboardList className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-slate-800">No Service Requests Found</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
              {hasActiveFilters
                ? 'No service records match your active search and filter criteria. Try adjusting or clearing your filters.'
                : 'No machines are currently registered in the database. Use New Service Request to intake a machine.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="mt-4 px-3 py-1.5 text-xs bg-blue-600 text-white rounded font-semibold hover:bg-blue-700 transition-colors"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Service ID</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Machinery</th>
                  <th className="px-4 py-3">Reported Problem</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Technician</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {sortedRecords.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                    {/* Service ID */}
                    <td className="px-4 py-3 font-mono font-semibold text-blue-600 whitespace-nowrap">
                      <Link to={`/service-requests/${item.id}`} className="hover:underline">
                        {item.service_number}
                      </Link>
                      <div className="text-[10px] text-slate-400 font-normal">
                        {new Date(item.created_at).toLocaleDateString(undefined, { 
                          year: 'numeric', 
                          month: 'short', 
                          day: 'numeric' 
                        })}
                      </div>
                    </td>

                    {/* Customer Info */}
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 leading-snug">
                        {item.customer?.full_name || 'Customer'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {item.customer?.company_name || item.customer?.mobile_number || 'Individual'}
                      </div>
                    </td>

                    {/* Machine Details */}
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">
                        {item.machine_brand} <span className="text-slate-500 font-normal">{item.machine_model}</span>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {item.machine_category}
                      </div>
                    </td>

                    {/* Problem Description */}
                    <td className="px-4 py-3 max-w-xs">
                      <p className="text-slate-700 truncate" title={item.reported_problem}>
                        {item.reported_problem}
                      </p>
                      {item.urgency === 'urgent' && (
                        <span className="inline-block mt-0.5 text-[10px] uppercase font-bold text-red-600 bg-red-50 border border-red-200 px-1.5 rounded">
                          Urgent Priority
                        </span>
                      )}
                      {item.urgency === 'high' && (
                        <span className="inline-block mt-0.5 text-[10px] uppercase font-bold text-amber-600 bg-amber-50 border border-amber-200 px-1.5 rounded">
                          High Priority
                        </span>
                      )}
                    </td>

                    {/* Status Badge */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      {getStatusBadge(item.status)}
                    </td>

                    {/* Payment Badge */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      {getPaymentBadge(item.payment_status)}
                    </td>

                    {/* Assigned Technician */}
                    <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                      {item.assigned_technician?.full_name ? (
                        <div className="flex items-center space-x-2">
                          <span className="font-medium text-slate-800 flex items-center">
                            <HardHat className="w-3.5 h-3.5 text-blue-600 mr-1.5 flex-shrink-0" />
                            {item.assigned_technician.full_name}
                          </span>
                          {isOfficeOrAdmin && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedRequestForAssign(item);
                              }}
                              className="text-[11px] font-semibold text-slate-500 hover:text-blue-600 hover:underline px-1 py-0.5 rounded transition-colors"
                              title="Reassign technician"
                            >
                              Change
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center space-x-2">
                          <span className="text-amber-700 bg-amber-50 px-2 py-0.5 rounded text-[11px] font-semibold border border-amber-200">
                            Unassigned
                          </span>
                          {isOfficeOrAdmin && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedRequestForAssign(item);
                              }}
                              className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 hover:bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200 transition-colors"
                              title="Assign technician"
                            >
                              Assign
                            </button>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Action */}
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <Link
                        to={`/service-requests/${item.id}`}
                        className="inline-flex items-center space-x-1 px-2.5 py-1 bg-slate-50 hover:bg-blue-50 text-slate-700 hover:text-blue-600 border border-slate-200 hover:border-blue-200 rounded text-xs font-semibold transition-colors"
                      >
                        <span>View</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Infinite Scroll Loader & Sentinel */}
        <div ref={sentinelRef} className="py-4 text-center border-t border-slate-100">
          {isLoadingMore && (
            <div className="flex items-center justify-center space-x-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
              <span>Loading more requests...</span>
            </div>
          )}
          {!hasMore && sortedRecords.length > 0 && !isLoading && (
            <p className="text-xs text-slate-400">
              Showing all {records.length} matching service requests.
            </p>
          )}
        </div>
      </div>

      {/* Technician Assignment Modal */}
      {selectedRequestForAssign && (
        <AssignTechnicianModal
          isOpen={Boolean(selectedRequestForAssign)}
          onClose={() => setSelectedRequestForAssign(null)}
          serviceRequest={selectedRequestForAssign}
          onAssigned={(updated) => {
            setRecords((prev) =>
              prev.map((r) =>
                r.id === updated.id
                  ? {
                      ...r,
                      assigned_technician_id: updated.assigned_technician_id,
                      assigned_technician: updated.assigned_technician,
                      updated_at: updated.updated_at,
                    }
                  : r
              )
            );
            setAssignmentToast(
              `Assigned ${updated.assigned_technician?.full_name || 'Technician'} to ${updated.service_number}`
            );
            setTimeout(() => setAssignmentToast(null), 4000);
          }}
        />
      )}
    </div>
  );
};
