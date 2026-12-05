export interface DashboardStats {
  totalActiveRequests: number;
  awaitingDiagnosis: number;
  underRepair: number;
  readyForDelivery: number;
}

export type MachineServiceStatus =
  | 'received'
  | 'diagnosing'
  | 'estimated'
  | 'approved'
  | 'repairing'
  | 'waiting_parts'
  | 'testing'
  | 'ready_for_delivery'
  | 'delivered'
  | 'cancelled';

export interface RecentServiceRequest {
  id: string;
  serviceNumber: string;
  customerName: string;
  customerCompany?: string;
  machineBrand: string;
  machineModel: string;
  machineCategory: string;
  dateReceived: string;
  assignedTechnician: string;
  status: MachineServiceStatus;
  priority: 'normal' | 'high' | 'critical';
}

export interface ActivityItem {
  id: string;
  timestamp: string;
  action: string;
  serviceNumber: string;
  actor: string;
  type: 'status_change' | 'intake' | 'assignment' | 'completion';
}

export interface StatusBreakdown {
  status: string;
  count: number;
  colorClass: string;
  percentage: number;
}

/**
 * UNIFIED MOCK DATASET (Total Active = 68)
 *
 * Explicit definitions:
 * - Total Active Requests: All 68 machines currently in the workshop lifecycle (not yet delivered or cancelled).
 * - Under Repair: 28 machines actively on technician workbenches.
 * - Awaiting Diagnosis: 16 machines awaiting initial technician triage / quotation.
 * - Ready for Delivery: 12 machines repaired, tested, and waiting for customer pickup.
 * - Waiting for Parts: 8 machines paused pending spare parts arrival.
 * - New Intake / Received: 4 newly dropped-off machines in the reception queue.
 *
 * Sum Check: 28 + 16 + 12 + 8 + 4 = 68 (Exactly 100%)
 */
export const MOCK_DASHBOARD_STATS: DashboardStats = {
  totalActiveRequests: 68,
  awaitingDiagnosis: 16,
  underRepair: 28,
  readyForDelivery: 12,
};

export const MOCK_STATUS_BREAKDOWN: StatusBreakdown[] = [
  { status: 'Under Repair', count: 28, colorClass: 'bg-blue-600', percentage: 41 },
  { status: 'Awaiting Diagnosis', count: 16, colorClass: 'bg-amber-500', percentage: 24 },
  { status: 'Ready for Delivery', count: 12, colorClass: 'bg-emerald-600', percentage: 18 },
  { status: 'Waiting for Parts', count: 8, colorClass: 'bg-rose-500', percentage: 12 },
  { status: 'New Intake / Received', count: 4, colorClass: 'bg-slate-400', percentage: 6 },
];

export const MOCK_RECENT_SERVICE_REQUESTS: RecentServiceRequest[] = [
  {
    id: 'sr-1001',
    serviceNumber: 'SR-2026-0891',
    customerName: 'Rajesh Verma',
    customerCompany: 'Apex Precision Engineering',
    machineBrand: 'Atlas Copco',
    machineModel: 'GA 37 VSD+',
    machineCategory: 'Rotary Screw Compressor',
    dateReceived: '2026-11-28 09:15',
    assignedTechnician: 'Vikram Sharma',
    status: 'repairing',
    priority: 'high',
  },
  {
    id: 'sr-1002',
    serviceNumber: 'SR-2026-0890',
    customerName: 'Anand Kulkarni',
    customerCompany: 'Kirloskar Ferrous Works',
    machineBrand: 'Kirloskar',
    machineModel: 'KC-6 reciprocating',
    machineCategory: 'Industrial Chiller',
    dateReceived: '2026-11-28 11:30',
    assignedTechnician: 'Dinesh Patel',
    status: 'diagnosing',
    priority: 'critical',
  },
  {
    id: 'sr-1003',
    serviceNumber: 'SR-2026-0889',
    customerName: 'Sunil Mehta',
    customerCompany: 'Mehta CNC Tooling Ltd',
    machineBrand: 'Makino',
    machineModel: 'Slim3n VMC',
    machineCategory: 'CNC Spindle Unit',
    dateReceived: '2026-11-27 16:45',
    assignedTechnician: 'Vikram Sharma',
    status: 'waiting_parts',
    priority: 'normal',
  },
  {
    id: 'sr-1004',
    serviceNumber: 'SR-2026-0888',
    customerName: 'Pooja Hegde',
    customerCompany: 'Southern Heavy Fabricators',
    machineBrand: 'Ingersoll Rand',
    machineModel: 'R4-11i',
    machineCategory: 'Air Compressor',
    dateReceived: '2026-11-27 14:10',
    assignedTechnician: 'Ramesh Rao',
    status: 'ready_for_delivery',
    priority: 'normal',
  },
  {
    id: 'sr-1005',
    serviceNumber: 'SR-2026-0887',
    customerName: 'Manoj Pillai',
    customerCompany: 'Pillai Agro Processing',
    machineBrand: 'Cummins',
    machineModel: 'QSL9-G5',
    machineCategory: 'Generator Set',
    dateReceived: '2026-11-26 10:20',
    assignedTechnician: 'Unassigned',
    status: 'received',
    priority: 'normal',
  },
  {
    id: 'sr-1006',
    serviceNumber: 'SR-2026-0886',
    customerName: 'Harish Nair',
    customerCompany: 'Coastal Marine Hydraulics',
    machineBrand: 'Bosch Rexroth',
    machineModel: 'A10VSO Series 31',
    machineCategory: 'Axial Piston Pump',
    dateReceived: '2026-11-26 08:50',
    assignedTechnician: 'Dinesh Patel',
    status: 'testing',
    priority: 'high',
  },
];

export const MOCK_RECENT_ACTIVITIES: ActivityItem[] = [
  {
    id: 'act-1',
    timestamp: '12 mins ago',
    action: 'Status updated to Ready for Delivery',
    serviceNumber: 'SR-2026-0888',
    actor: 'Ramesh Rao (Tech)',
    type: 'completion',
  },
  {
    id: 'act-2',
    timestamp: '35 mins ago',
    action: 'Assigned to Dinesh Patel for diagnostic inspection',
    serviceNumber: 'SR-2026-0890',
    actor: 'Office Desk',
    type: 'assignment',
  },
  {
    id: 'act-3',
    timestamp: '1 hour ago',
    action: 'Flagged awaiting replacement rotor seal kit',
    serviceNumber: 'SR-2026-0889',
    actor: 'Vikram Sharma (Tech)',
    type: 'status_change',
  },
  {
    id: 'act-4',
    timestamp: '2 hours ago',
    action: 'Machine check-in registered (Atlas Copco GA 37)',
    serviceNumber: 'SR-2026-0891',
    actor: 'Front Desk',
    type: 'intake',
  },
];
