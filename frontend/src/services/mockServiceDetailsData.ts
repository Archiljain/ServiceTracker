import { 
  MOCK_SERVICE_REQUESTS_DATABASE, 
  type ServiceRequestRecord, 
  type ServiceRequestStatus 
} from './mockServiceRequestsData';

export interface TimelineEvent {
  id: string;
  status: ServiceRequestStatus;
  label: string;
  timestamp: string;
  actor: string;
  notes?: string;
}

export interface DetailedServiceRequest extends ServiceRequestRecord {
  email?: string;
  customerType: 'individual' | 'business';
  previousRequestsCount: number;
  accessoriesReceived: string[];
  conditionNotes?: string;
  additionalNotes?: string;
  urgency: 'normal' | 'high' | 'critical';
  timeReceived: string;
  lastUpdated: string;
  
  // Section D: Diagnosis & Repair
  diagnosis?: {
    faultIdentified: string;
    technicianRecommendation: string;
    partsRequired: string[];
    repairNotes: string;
  };

  // Operational panel financial estimates (INR format)
  estimatedCost?: string;
  finalCharges?: string;

  // Timeline events relevant to current status
  timeline: TimelineEvent[];
}

/**
 * Builds realistic timeline events based on the request's current status lifecycle
 */
function generateTimelineForStatus(status: ServiceRequestStatus, date: string, tech: string): TimelineEvent[] {
  const events: TimelineEvent[] = [
    {
      id: 't-1',
      status: 'received',
      label: 'Service Request Received & Logged',
      timestamp: `${date} 09:30 AM`,
      actor: 'Front Desk Intake',
      notes: 'Machine intake inspection and accessories verified.',
    },
  ];

  if (status === 'received') return events;

  if (tech !== 'Unassigned') {
    events.push({
      id: 't-2',
      status: 'diagnosing',
      label: `Technician Assigned: ${tech}`,
      timestamp: `${date} 11:15 AM`,
      actor: 'Workshop Supervisor',
      notes: 'Assigned to diagnostic bay for electrical and mechanical inspection.',
    });
  }

  if (status === 'diagnosing') return events;

  if (status === 'estimated' || status === 'approved' || status === 'repairing' || status === 'waiting_parts' || status === 'testing' || status === 'ready_for_delivery' || status === 'delivered') {
    events.push({
      id: 't-3',
      status: 'estimated',
      label: 'Diagnostic Inspection & Estimate Prepared',
      timestamp: `${date} 02:45 PM`,
      actor: tech,
      notes: 'Fault diagnosis complete; spare parts quotation submitted.',
    });
  }

  if (status === 'estimated') return events;

  if (status === 'approved' || status === 'repairing' || status === 'waiting_parts' || status === 'testing' || status === 'ready_for_delivery' || status === 'delivered') {
    events.push({
      id: 't-4',
      status: 'approved',
      label: 'Quotation Approved by Customer',
      timestamp: `${date} 04:30 PM`,
      actor: 'Office Desk',
      notes: 'Customer approved work order via phone call authorization.',
    });
  }

  if (status === 'approved') return events;

  if (status === 'waiting_parts') {
    events.push({
      id: 't-5',
      status: 'waiting_parts',
      label: 'Parts Requisition Awaiting Delivery',
      timestamp: `${date} 05:15 PM`,
      actor: tech,
      notes: 'Spares ordered from authorized distributor; work paused.',
    });
    return events;
  }

  events.push({
    id: 't-6',
    status: 'repairing',
    label: 'Disassembly and Component Repair Started',
    timestamp: `${date} 05:00 PM`,
    actor: tech,
    notes: 'Technician bench repair underway.',
  });

  if (status === 'repairing') return events;

  if (status === 'testing' || status === 'ready_for_delivery' || status === 'delivered') {
    events.push({
      id: 't-7',
      status: 'testing',
      label: 'Bench Testing & Quality Control Passed',
      timestamp: `${date} 06:45 PM`,
      actor: `${tech} (QA Verified)`,
      notes: 'Hydro-tested / electrical load tests compliant with operating thresholds.',
    });
  }

  if (status === 'testing') return events;

  if (status === 'ready_for_delivery' || status === 'delivered') {
    events.push({
      id: 't-8',
      status: 'ready_for_delivery',
      label: 'Ready for Customer Delivery / Dispatch',
      timestamp: `${date} 07:30 PM`,
      actor: 'Workshop Dispatch',
      notes: 'Service slip finalized; customer notified for collection.',
    });
  }

  if (status === 'ready_for_delivery') return events;

  if (status === 'delivered') {
    events.push({
      id: 't-9',
      status: 'delivered',
      label: 'Machine Delivered to Customer',
      timestamp: `${date} 08:00 PM`,
      actor: 'Dispatch Gate',
      notes: 'Gate pass issued; payment received in full.',
    });
    return events;
  }

  if (status === 'cancelled') {
    events.push({
      id: 't-10',
      status: 'cancelled',
      label: 'Service Request Cancelled',
      timestamp: `${date} 12:00 PM`,
      actor: 'Customer Request',
      notes: 'Customer opted out of overhaul before parts requisition.',
    });
  }

  return events;
}

/**
 * Retrieves a detailed mock service request record by its ID or serviceNumber
 */
export function getDetailedServiceRequestById(idOrServiceNumber: string): DetailedServiceRequest | null {
  const base = MOCK_SERVICE_REQUESTS_DATABASE.find(
    (r) => r.id.toLowerCase() === idOrServiceNumber.toLowerCase() || 
           r.serviceNumber.toLowerCase() === idOrServiceNumber.toLowerCase()
  );

  if (!base) return null;

  // Add rich mock domain fields
  return {
    ...base,
    email: `${base.customerName.toLowerCase().replace(/\s+/g, '.')}@${base.customerCompany.toLowerCase().replace(/[^a-z0-9]/g, '')}.in`,
    customerType: base.customerCompany.includes('Pvt') || base.customerCompany.includes('Ltd') || base.customerCompany.includes('Works') ? 'business' : 'individual',
    previousRequestsCount: (parseInt(base.id.replace(/\D/g, ''), 10) % 5) + 1,
    accessoriesReceived: [
      'Power Cable / Wiring Harness',
      'Mounting Brackets & Hardware',
      ...(base.id.endsWith('1') || base.id.endsWith('3') ? ['Pressure Sensor Probe'] : ['Operation Manual']),
    ],
    conditionNotes: 'Minor scratches on protective shroud; no evidence of structural impact or cracked housing.',
    additionalNotes: 'Customer requested written report of worn seal measurements upon job completion.',
    urgency: base.status === 'diagnosing' ? 'critical' : base.status === 'repairing' ? 'high' : 'normal',
    timeReceived: '09:30 AM',
    lastUpdated: 'Today at 04:15 PM',

    // Section D: Diagnosis
    diagnosis: base.status !== 'received' ? {
      faultIdentified: `Degradation in ${base.machineCategory.toLowerCase()} primary internal clearances and thermal sensor drift.`,
      technicianRecommendation: 'Complete mechanical overhaul with dynamic balancing and replacement of OEM seal kit.',
      partsRequired: [
        'OEM Fluorocarbon Gasket & Seal Kit',
        'High-Temperature Deep Groove Bearings (x2)',
        'Synthetic Lubricant Charge (5L ISO VG 46)',
      ],
      repairNotes: 'Electrical insulation test (megger) showed > 100MΩ. Rotor shaft runout within 0.02mm tolerance.',
    } : undefined,

    estimatedCost: '₹ 24,500.00',
    finalCharges: base.paymentStatus === 'paid' ? '₹ 24,500.00' : base.paymentStatus === 'partial' ? '₹ 12,000.00 (Bal: ₹ 12,500)' : 'Pending Final Invoice',

    timeline: generateTimelineForStatus(base.status, base.dateReceived, base.assignedTechnician),
  };
}
