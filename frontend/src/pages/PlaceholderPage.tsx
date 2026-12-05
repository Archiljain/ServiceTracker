import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { 
  Users, 
  BarChart3, 
  Settings, 
  ChevronRight, 
  ArrowLeft, 
  Clock, 
  ShieldCheck, 
  Layers 
} from 'lucide-react';

interface ModuleConfig {
  title: string;
  subtitle: string;
  breadcrumb: string;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
  plannedFeatures: string[];
}

const MODULE_CONFIGS: Record<string, ModuleConfig> = {
  customers: {
    title: 'Customer Directory & Machinery History',
    subtitle: 'Manage client enterprise profiles, machine fleets, and service histories.',
    breadcrumb: 'Customers',
    icon: Users,
    description:
      'The unified Customer Management module connects workshop records directly to client manufacturing units, plant managers, and equipment maintenance schedules.',
    plannedFeatures: [
      'Customer enterprise profiles with GSTIN, billing addresses, and contact persons',
      'Machine fleet directory with brand, model, and serial number history',
      'One-click service intake pre-fill from client machinery records',
      'Direct WhatsApp and SMS status notification preferences',
    ],
  },
  reports: {
    title: 'Service & Workshop Reports',
    subtitle: 'Operational throughput, technician load analysis, and repair analytics.',
    breadcrumb: 'Reports',
    icon: BarChart3,
    description:
      'Comprehensive reporting engine for workshop managers to track repair turnaround times, parts consumption, technician productivity, and revenue.',
    plannedFeatures: [
      'Average turnaround time (TAT) per machine category and failure type',
      'Technician efficiency and active job distribution analysis',
      'Monthly repair revenue, quotation conversion rates, and invoice aging',
      'Exportable CSV and PDF audit logs for machinery compliance',
    ],
  },
  settings: {
    title: 'Workshop & Platform Settings',
    subtitle: 'Workshop bay configuration, operational hours, and system rules.',
    breadcrumb: 'Settings',
    icon: Settings,
    description:
      'Centralized administration panel for workshop operating parameters, technician permissions, service rate cards, and public tracking configurations.',
    plannedFeatures: [
      'Workshop bay layout and active intake capacity thresholds',
      'Service category and failure taxonomy master lists',
      'Standard labor rate cards and parts mark-up policies',
      'Public customer tracking token expiration and privacy masking rules',
    ],
  },
};

export const PlaceholderPage: React.FC = () => {
  const location = useLocation();
  const pathKey = location.pathname.replace(/^\//, '').toLowerCase();
  const config = MODULE_CONFIGS[pathKey] || {
    title: 'Module Under Development',
    subtitle: 'This service capability is scheduled for the upcoming development sprint.',
    breadcrumb: 'Overview',
    icon: Layers,
    description: 'This operational view is currently being integrated with the ServiceTrack engine.',
    plannedFeatures: ['FastAPI backend synchronization', 'Supabase database persistence'],
  };

  const IconComponent = config.icon;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Breadcrumb Navigation */}
      <nav className="flex items-center space-x-2 text-xs text-slate-500 font-medium">
        <Link to="/" className="hover:text-blue-600 transition-colors">
          Dashboard
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        <span className="text-slate-800 font-semibold">{config.breadcrumb}</span>
      </nav>

      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start space-x-3.5">
          <div className="w-11 h-11 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center flex-shrink-0 border border-blue-100">
            <IconComponent className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              {config.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              {config.subtitle}
            </p>
          </div>
        </div>

        <span className="self-start sm:self-auto inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
          <Clock className="w-3.5 h-3.5 text-amber-600" />
          <span>Sprint 3 Roadmap</span>
        </span>
      </div>

      {/* Roadmap Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400 mb-2">
            Module Architecture & Scope
          </h2>
          <p className="text-sm text-slate-700 leading-relaxed max-w-3xl">
            {config.description}
          </p>
        </div>

        <div className="pt-4 border-t border-slate-100">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
            Planned Sprint Capabilities
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {config.plannedFeatures.map((feat, idx) => (
              <div
                key={idx}
                className="flex items-start space-x-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200/80 text-xs text-slate-800 font-medium"
              >
                <ShieldCheck className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
                <span>{feat}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Back Button */}
        <div className="pt-4 border-t border-slate-100 flex items-center space-x-3">
          <Link
            to="/"
            className="inline-flex items-center space-x-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-xs font-bold rounded-lg shadow-xs transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Dashboard</span>
          </Link>
          <Link
            to="/service-requests"
            className="inline-flex items-center space-x-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors"
          >
            <span>View Service Requests</span>
          </Link>
        </div>
      </div>
    </div>
  );
};
