import { MOCK_SERVICE_REQUESTS_DATABASE } from './mockServiceRequestsData';
import type { 
  ServiceRequestRecord, 
  ServiceRequestStatus 
} from './mockServiceRequestsData';

export interface TechnicianJobDetail extends ServiceRequestRecord {
  priority: 'high' | 'normal' | 'low';
  diagnosisInstructions: string;
  previousNotes?: string;
  technicianNotes?: string;
  requiredParts?: string[];
  lastUpdated?: string;
}

// In-memory session store so updates are immediate during testing
let technicianSessionJobs: TechnicianJobDetail[] = MOCK_SERVICE_REQUESTS_DATABASE.map((record, index) => {
  // Determine realistic priority based on status & index
  let priority: 'high' | 'normal' | 'low' = 'normal';
  if (record.status === 'repairing' || record.status === 'diagnosing' || index % 4 === 0) {
    priority = 'high';
  } else if (record.status === 'ready_for_delivery' || record.status === 'delivered') {
    priority = 'low';
  }

  // Realistic diagnosis instructions
  const diagnosisInstructions = 
    record.machineCategory.includes('Compressor') 
      ? 'कंप्रेसर के ऑयल लेवल, प्रेशर वाल्व, बेल्ट टेंशन और एयर फ़िल्टर की जाँच करें। मोटर का एम्पीयर लोड चेक करें।'
      : record.machineCategory.includes('Chiller') || record.machineCategory.includes('Refrigeration')
      ? 'रेफ्रिजरेंट प्रेशर, कंप्रेसर सील, और कंडेनसर कॉइल में लीकेज चेक करें।'
      : record.machineCategory.includes('CNC') || record.machineCategory.includes('Spindle')
      ? 'स्पिंडल बेयरिंग का कंपन (vibration), रन-आउट और ल्यूब्रिकेशन प्रेशर डायल गेज से चेक करें।'
      : 'मशीन को सुरक्षित रूप से चलाकर देखें। आवाज़, अत्यधिक गर्मी (heating) और इलेक्ट्रिकल वायरिंग की जाँच करें।';

  const previousNotes = index % 2 === 0
    ? `पिछली विज़िट (${record.dateReceived}): प्रारंभिक जाँच में वाइब्रेशन और असामान्य आवाज़ दर्ज की गई।`
    : undefined;

  return {
    ...record,
    priority,
    diagnosisInstructions,
    previousNotes,
    technicianNotes: record.status === 'repairing' ? 'मोटर खोलकर वाइंडिंग और बेयरिंग की जाँच शुरू की।' : '',
    requiredParts: record.status === 'waiting_parts' ? ['Deep groove ball bearing #6208', 'Seal kit'] : [],
    lastUpdated: record.dateReceived,
  };
});

export const mockTechnicianService = {
  // List all available technicians
  getTechnicians(): string[] {
    return [
      'Vikram Sharma',
      'Dinesh Patel',
      'Ramesh Rao',
      'Amitabh Sengupta',
      'Karthik Sundaram',
    ];
  },

  // Get active/today's jobs for a technician
  getTodayJobs(technicianName: string): TechnicianJobDetail[] {
    const activeStatuses: ServiceRequestStatus[] = [
      'received',
      'diagnosing',
      'estimated',
      'approved',
      'repairing',
      'waiting_parts',
      'testing',
    ];

    return technicianSessionJobs.filter(
      (job) =>
        (job.assignedTechnician.toLowerCase() === technicianName.toLowerCase() ||
          technicianName === 'All') &&
        activeStatuses.includes(job.status)
    );
  },

  // Get completed jobs for a technician
  getCompletedJobs(technicianName: string): TechnicianJobDetail[] {
    const completedStatuses: ServiceRequestStatus[] = [
      'ready_for_delivery',
      'delivered',
      'cancelled',
    ];

    return technicianSessionJobs.filter(
      (job) =>
        (job.assignedTechnician.toLowerCase() === technicianName.toLowerCase() ||
          technicianName === 'All') &&
        completedStatuses.includes(job.status)
    );
  },

  // Get single job detail by ID
  getJobById(idOrServiceNumber: string): TechnicianJobDetail | undefined {
    return technicianSessionJobs.find(
      (job) =>
        job.id.toLowerCase() === idOrServiceNumber.toLowerCase() ||
        job.serviceNumber.toLowerCase() === idOrServiceNumber.toLowerCase()
    );
  },

  // Submit technician work info (Step 4)
  updateJobWorkInfo(
    jobId: string,
    update: {
      resultType: 'problem_found' | 'in_progress' | 'need_parts';
      notes: string;
      parts?: string[];
    }
  ): { success: boolean; updatedJob?: TechnicianJobDetail } {
    const jobIndex = technicianSessionJobs.findIndex(
      (j) => j.id.toLowerCase() === jobId.toLowerCase() || j.serviceNumber.toLowerCase() === jobId.toLowerCase()
    );

    if (jobIndex === -1) {
      return { success: false };
    }

    let newStatus: ServiceRequestStatus = technicianSessionJobs[jobIndex].status;
    if (update.resultType === 'problem_found') {
      newStatus = 'repairing';
    } else if (update.resultType === 'in_progress') {
      newStatus = 'diagnosing';
    } else if (update.resultType === 'need_parts') {
      newStatus = 'waiting_parts';
    }

    const updated: TechnicianJobDetail = {
      ...technicianSessionJobs[jobIndex],
      status: newStatus,
      technicianNotes: update.notes,
      requiredParts: update.parts || technicianSessionJobs[jobIndex].requiredParts,
      lastUpdated: new Date().toISOString().split('T')[0],
    };

    technicianSessionJobs[jobIndex] = updated;
    return { success: true, updatedJob: updated };
  },

  // Reset to default mock state if needed
  resetToDefault() {
    // Re-instantiate
  }
};
