import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { 
  ClipboardList, 
  Clock, 
  Wrench, 
  CheckCircle2, 
  PlusCircle, 
  ArrowUpRight, 
  Activity, 
  ChevronRight,
  AlertCircle
} from 'lucide-react';
import { serviceRequestService } from '../services/serviceRequest';
import { useLanguage } from '../hooks/useLanguage';
import type { ServiceRequest, ServiceRequestStatus } from '../types';

export const DashboardPage: React.FC = () => {
  const { isHi } = useLanguage();
  const [stats, setStats] = useState({
    totalActiveRequests: 0,
    awaitingDiagnosis: 0,
    underRepair: 0,
    readyForDelivery: 0,
  });
  const [recentRequests, setRecentRequests] = useState<ServiceRequest[]>([]);
  const [pendingEstimates, setPendingEstimates] = useState<ServiceRequest[]>([]);

  useEffect(() => {
    let isMounted = true;
    Promise.all([
      serviceRequestService.getMetrics(),
      serviceRequestService.getOfficeQueue({ limit: 5, sort_by: 'newest' }),
      serviceRequestService.listServiceRequests({ status: 'estimated', limit: 10 }),
    ])
      .then(([metrics, recent, estimatedList]) => {
        if (isMounted) {
          setStats({
            totalActiveRequests: metrics.total_active,
            awaitingDiagnosis: metrics.in_diagnosis,
            underRepair: metrics.under_repair,
            readyForDelivery: metrics.ready_for_delivery,
          });
          setRecentRequests(recent);
          setPendingEstimates(estimatedList);
        }
      })
      .catch((err) => {
        console.error('Failed to load dashboard data:', err);
      });

    return () => {
      isMounted = false;
    };
  }, []);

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
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mr-1.5"></span>
            Awaiting Diagnosis
          </span>
        );
      case 'repairing':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-600 mr-1.5"></span>
            Under Repair
          </span>
        );
      case 'waiting_parts':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 mr-1.5"></span>
            Waiting for Parts
          </span>
        );
      case 'testing':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-purple-50 text-purple-700 border border-purple-200">
            <span className="w-1.5 h-1.5 rounded-full bg-purple-600 mr-1.5"></span>
            Testing / QA
          </span>
        );
      case 'ready_for_delivery':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 mr-1.5"></span>
            Ready for Delivery
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
            {status}
          </span>
        );
    }
  };

  const totalActive = stats.totalActiveRequests;
  const otherActive = Math.max(
    0,
    totalActive - stats.underRepair - stats.awaitingDiagnosis - stats.readyForDelivery
  );
  const pct = (count: number) => (totalActive > 0 ? Math.round((count / totalActive) * 100) : 0);
  const liveStatusBreakdown = [
    { status: 'Under Repair', count: stats.underRepair, percentage: pct(stats.underRepair), colorClass: 'bg-blue-600' },
    { status: 'Awaiting Diagnosis', count: stats.awaitingDiagnosis, percentage: pct(stats.awaitingDiagnosis), colorClass: 'bg-amber-500' },
    { status: 'Ready for Delivery', count: stats.readyForDelivery, percentage: pct(stats.readyForDelivery), colorClass: 'bg-emerald-600' },
    { status: 'Intake / Parts / Testing', count: otherActive, percentage: pct(otherActive), colorClass: 'bg-slate-400' },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* 1. Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {isHi ? 'ऑफ़िस सर्विस संचालन' : 'Office Service Operations'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {isHi
              ? 'सर्विस अनुरोध, वर्कशॉप कतार और तकनीशियन असाइनमेंट का सारांश।'
              : 'Overview of service requests, workshop queue, and technician assignments.'}
          </p>
        </div>
        <div className="flex items-center space-x-3">
          <Link
            to="/service-requests/new"
            className="inline-flex items-center justify-center space-x-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-md shadow-sm transition-colors"
          >
            <PlusCircle className="w-4 h-4" />
            <span>{isHi ? 'नया मशीन इंटेक' : 'New Machine Intake'}</span>
          </Link>
        </div>
      </div>

      {/* 1b. Pending Estimate Notifications */}
      {pendingEstimates.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-lg p-4 shadow-sm space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2 text-amber-900 font-bold text-sm">
              <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <span>
                {isHi
                  ? `${pendingEstimates.length} एस्टीमेट की पुष्टि और WhatsApp भेजना बाकी है`
                  : `${pendingEstimates.length} Estimate(s) Awaiting Office Confirmation & WhatsApp`}
              </span>
            </div>
          </div>
          <div className="space-y-1.5">
            {pendingEstimates.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 bg-white border border-amber-200 rounded-md px-3 py-2 text-xs"
              >
                <div className="flex items-center flex-wrap gap-2">
                  <span className="font-mono font-bold text-slate-900">{item.service_number}</span>
                  <span className="text-slate-700 font-semibold">
                    {item.machine_brand} {item.machine_model}
                  </span>
                  {item.estimated_cost != null && (
                    <span className="font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                      ₹{Number(item.estimated_cost).toFixed(2)}
                    </span>
                  )}
                </div>
                <Link
                  to={`/service-requests/${item.id}`}
                  className="inline-flex items-center space-x-1 text-blue-600 hover:text-blue-800 font-bold"
                >
                  <span>{isHi ? 'पुष्टि करें / WhatsApp भेजें' : 'Confirm & Send WhatsApp'}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. Key Metrics Cards */}
      <div className="grid grid-cols-4 gap-2 sm:gap-4">
        {/* Total Active Requests */}
        <div className="bg-white p-2.5 sm:p-5 rounded-lg border border-slate-200 shadow-sm flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-tight sm:tracking-wider leading-tight truncate">
              {isHi ? 'कुल सक्रिय' : 'Total Active'}
            </span>
            <div className="hidden sm:flex w-8 h-8 rounded-md bg-slate-100 text-slate-600 items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-1.5 sm:mt-4">
            <div className="text-lg sm:text-2xl font-bold text-slate-900">{stats.totalActiveRequests}</div>
            <div className="hidden sm:block text-xs text-slate-500 mt-1">
              Currently in service pipeline
            </div>
          </div>
        </div>

        {/* Awaiting Diagnosis */}
        <div className="bg-white p-2.5 sm:p-5 rounded-lg border border-slate-200 shadow-sm flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-tight sm:tracking-wider leading-tight truncate">
              {isHi ? 'जांच' : 'Diagnosis'}
            </span>
            <div className="hidden sm:flex w-8 h-8 rounded-md bg-amber-50 text-amber-600 items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-1.5 sm:mt-4">
            <div className="text-lg sm:text-2xl font-bold text-amber-600">{stats.awaitingDiagnosis}</div>
            <div className="hidden sm:flex text-xs text-amber-700 mt-1 items-center">
              <AlertCircle className="w-3.5 h-3.5 mr-1 flex-shrink-0" />
              <span>Pending initial inspection</span>
            </div>
          </div>
        </div>

        {/* Under Repair */}
        <div className="bg-white p-2.5 sm:p-5 rounded-lg border border-slate-200 shadow-sm flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-tight sm:tracking-wider leading-tight truncate">
              {isHi ? 'मरम्मत' : 'Repairing'}
            </span>
            <div className="hidden sm:flex w-8 h-8 rounded-md bg-blue-50 text-blue-600 items-center justify-center shrink-0">
              <Wrench className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-1.5 sm:mt-4">
            <div className="text-lg sm:text-2xl font-bold text-blue-600">{stats.underRepair}</div>
            <div className="hidden sm:block text-xs text-slate-500 mt-1">
              Active technician work
            </div>
          </div>
        </div>

        {/* Ready for Delivery */}
        <div className="bg-white p-2.5 sm:p-5 rounded-lg border border-slate-200 shadow-sm flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-tight sm:tracking-wider leading-tight truncate">
              {isHi ? 'तैयार' : 'Ready'}
            </span>
            <div className="hidden sm:flex w-8 h-8 rounded-md bg-emerald-50 text-emerald-600 items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-1.5 sm:mt-4">
            <div className="text-lg sm:text-2xl font-bold text-emerald-600">{stats.readyForDelivery}</div>
            <div className="hidden sm:flex text-xs text-emerald-700 mt-1 items-center">
              <CheckCircle2 className="w-3.5 h-3.5 mr-1 flex-shrink-0" />
              <span>Completed and tested</span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Main Content Grid: Table + Side Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Recent Service Requests Table */}
        <div className="lg:col-span-2 bg-white rounded-lg border border-slate-200 shadow-sm flex flex-col overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
            <div className="flex items-center space-x-2">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-800">
                Recent Service Requests
              </h2>
              <span className="text-xs bg-slate-200 text-slate-700 px-2 py-0.5 rounded font-mono font-medium">
                {recentRequests.length} entries
              </span>
            </div>
            <Link
              to="/service-requests"
              className="text-xs font-semibold text-blue-600 hover:text-blue-800 inline-flex items-center"
            >
              <span>View All</span>
              <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
            </Link>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-slate-500 font-semibold text-xs uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3">Service ID</th>
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-5 py-3">Machine</th>
                  <th className="px-5 py-3">Date Received</th>
                  <th className="px-5 py-3">Assigned Tech</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentRequests.map((request) => (
                  <tr key={request.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-5 py-3.5 font-mono font-medium text-xs text-blue-600 whitespace-nowrap">
                      {request.service_number}
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-900 leading-snug">{request.customer?.full_name || 'Customer'}</div>
                      <div className="text-xs text-slate-500 truncate max-w-[150px]">{request.customer?.company_name || request.customer?.mobile_number}</div>
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-800 text-xs">
                        {request.machine_brand} <span className="text-slate-500 font-normal">{request.machine_model}</span>
                      </div>
                      <div className="text-[11px] text-slate-400">{request.machine_category}</div>
                    </td>

                    <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                      {new Date(request.created_at).toLocaleDateString(undefined, {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric'
                      })}
                    </td>

                    <td className="px-5 py-3.5 text-xs text-slate-700 whitespace-nowrap">
                      <span className={!request.assigned_technician?.full_name ? 'text-amber-600 font-medium' : 'text-slate-700'}>
                        {request.assigned_technician?.full_name || 'Unassigned'}
                      </span>
                    </td>

                    <td className="px-5 py-3.5 whitespace-nowrap">
                      {getStatusBadge(request.status)}
                    </td>

                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <Link
                        to={`/service-requests/${request.id}`}
                        className="inline-flex items-center text-xs font-semibold text-slate-600 hover:text-blue-600 hover:bg-slate-100 px-2 py-1 rounded transition-colors"
                      >
                        <span>Details</span>
                        <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right 1 Column: Quick Action, Status Breakdown & Recent Activity */}
        <div className="space-y-6">
          {/* Quick Action Card */}
          <div className="bg-slate-900 text-white rounded-lg p-5 shadow-sm border border-slate-800">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-100">
              Machinery Intake
            </h3>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Register a customer machine for diagnostic check-in, record accessories, and create a service record.
            </p>
            <Link
              to="/service-requests/new"
              className="mt-4 w-full inline-flex justify-center items-center space-x-2 py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded transition-colors shadow-sm"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Register New Intake</span>
            </Link>
          </div>

          {/* Workshop Status Breakdown */}
          <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                Workshop Status Breakdown
              </h3>
              <span className="text-[11px] text-slate-500 font-mono font-medium">
                {stats.totalActiveRequests} Total Active
              </span>
            </div>
            <div className="space-y-3">
              {liveStatusBreakdown.map((item) => (
                <div key={item.status} className="space-y-1.5">
                  <div className="flex justify-between items-center text-xs text-slate-700 font-medium">
                    <span className="truncate pr-2">{item.status}</span>
                    <span className="font-semibold text-slate-900 font-mono text-xs flex-shrink-0">
                      {item.count} <span className="text-[11px] text-slate-400 font-normal">({item.percentage}%)</span>
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                    <div
                      className={`h-2 rounded-full ${item.colorClass}`}
                      style={{ width: `${item.percentage}%` }}
                    ></div>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <span>Live active workshop pipeline</span>
              <span className="font-mono font-medium text-slate-700">{totalActive > 0 ? '100%' : '0%'}</span>
            </div>
          </div>

          {/* Recent Workshop Activity */}
          <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                Recent Workshop Activity
              </h3>
              <Activity className="w-4 h-4 text-slate-400" />
            </div>
            {recentRequests.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">No recent workshop activity yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentRequests.map((req) => (
                  <div key={req.id} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="text-xs text-slate-800 font-medium leading-snug">
                      {req.machine_brand} {req.machine_model} — {req.status.replace(/_/g, ' ')}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1">
                      <Link to={`/service-requests/${req.id}`} className="font-mono text-blue-600 hover:underline font-medium">
                        {req.service_number}
                      </Link>
                      <span>{new Date(req.updated_at || req.created_at).toLocaleDateString()}</span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      Technician: {req.assigned_technician?.full_name || 'Unassigned'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
