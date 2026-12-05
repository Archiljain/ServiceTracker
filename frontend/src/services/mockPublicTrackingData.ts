export type TrackingStageId =
  | 'received'
  | 'diagnosing'
  | 'estimated'
  | 'approved'
  | 'repairing'
  | 'testing'
  | 'ready_for_delivery'
  | 'delivered'
  | 'cancelled';

export interface TimelineEventItem {
  stageId: TrackingStageId;
  completedAt?: string; // e.g. "27 Nov 2026, 11:30 AM"
  customerNoteEn?: string;
  customerNoteHi?: string;
}

export interface PublicTrackingRecord {
  trackingToken: string;
  serviceId: string;
  customerName: string; // Will be masked on display
  maskedPhone: string;
  machineBrand: string;
  machineModel: string;
  machineCategory: string;
  serialNumber?: string;
  dateReceived: string; // e.g. "2026-11-26"
  status: TrackingStageId;
  lastUpdated: string; // e.g. "28 Nov 2026, 05:15 PM"
  customerProgressUpdateEn: string;
  customerProgressUpdateHi: string;
  approvedExpectedCompletionDate?: string; // Optional, only shown when approved
  timelineEvents: TimelineEventItem[];
}

export interface WorkshopOfficeContact {
  isMockConfig: true;
  phone: string;
  formattedPhone: string;
  hoursEn: string;
  hoursHi: string;
  addressEn: string;
  addressHi: string;
  email: string;
}

// Dedicated mock office contact information
export const MOCK_WORKSHOP_OFFICE_CONFIG: WorkshopOfficeContact = {
  isMockConfig: true,
  phone: '+919820012345',
  formattedPhone: '+91 98200 12345 (Mock)',
  hoursEn: 'Monday – Saturday: 9:00 AM – 7:00 PM IST',
  hoursHi: 'सोमवार से शनिवार: सुबह 9:00 से शाम 7:00 बजे तक',
  addressEn: 'ServiceTrack Workshop Bay #4, Industrial Machinery Hub, Phase 2, Mumbai',
  addressHi: 'सर्विसट्रैक वर्कशॉप बे #4, इंडस्ट्रियल मशीनरी हब, फ़ेज़ 2, मुंबई',
  email: 'support@servicetrack.internal (Mock)',
};

// 4+ realistic mock tracking records covering different progress stages
export const MOCK_PUBLIC_TRACKING_DATABASE: PublicTrackingRecord[] = [
  // 1. Stage: Diagnosis in Progress
  {
    trackingToken: 'trk_diag_48a9c2',
    serviceId: 'SR-2026-0895',
    customerName: 'Rajesh V.',
    maskedPhone: '+91 98*** **421',
    machineBrand: 'Juki',
    machineModel: 'DDL-8700 High-Speed Lockstitch',
    machineCategory: 'Industrial Sewing Machine',
    serialNumber: 'JK-2022-9981',
    dateReceived: '2026-11-28',
    status: 'diagnosing',
    lastUpdated: '28 Nov 2026, 02:45 PM',
    customerProgressUpdateEn:
      'Your machine is on the technician test bay. Our service engineer is inspecting the hook timing and needle bar mechanism.',
    customerProgressUpdateHi:
      'आपकी मशीन वर्कशॉप टेस्ट बे में है। हमारे सर्विस इंजीनियर सुई और हुक टाइमिंग की गहनता से जाँच कर रहे हैं।',
    timelineEvents: [
      {
        stageId: 'received',
        completedAt: '28 Nov 2026, 10:15 AM',
        customerNoteEn: 'Machine received at workshop intake counter.',
        customerNoteHi: 'मशीन वर्कशॉप रिसेप्शन पर जमा की गई।',
      },
      {
        stageId: 'diagnosing',
        completedAt: undefined, // Currently in progress
        customerNoteEn: 'Inspection of thread tension and needle bar in progress.',
        customerNoteHi: 'थ्रेड टेंशन और नीडल बार की जाँच चल रही है।',
      },
    ],
  },

  // 2. Stage: Repair in Progress
  {
    trackingToken: 'trk_rep_71d3e8',
    serviceId: 'SR-2026-0891',
    customerName: 'Anand K.',
    maskedPhone: '+91 94*** **712',
    machineBrand: 'Brother',
    machineModel: 'S-7200C Direct Drive Lockstitch',
    machineCategory: 'Garment Sewing Machine',
    serialNumber: 'BR-IND-55210',
    dateReceived: '2026-11-26',
    status: 'repairing',
    lastUpdated: '28 Nov 2026, 04:30 PM',
    customerProgressUpdateEn:
      'Replacement parts have been installed. The technician is currently calibrating the auto thread trimming system and tension disc assembly.',
    customerProgressUpdateHi:
      'नये स्पेयर पार्ट्स लगा दिए गए हैं। तकनीशियन ऑटो थ्रेड ट्रिमर और टेंशन डिस्क की मरम्मत और फिटिंग कर रहे हैं।',
    approvedExpectedCompletionDate: '30 Nov 2026',
    timelineEvents: [
      {
        stageId: 'received',
        completedAt: '26 Nov 2026, 09:30 AM',
        customerNoteEn: 'Machine logged into service inventory.',
        customerNoteHi: 'मशीन सर्विस इन्वेंट्री में दर्ज की गई।',
      },
      {
        stageId: 'diagnosing',
        completedAt: '26 Nov 2026, 03:00 PM',
        customerNoteEn: 'Worn trimming solenoid and feed dog timing identified.',
        customerNoteHi: 'ट्रिमिंग सोलेनोइड और फीड डॉग में खराबी चिन्हित की गई।',
      },
      {
        stageId: 'estimated',
        completedAt: '27 Nov 2026, 11:00 AM',
        customerNoteEn: 'Service and parts estimate prepared and shared.',
        customerNoteHi: 'मरम्मत खर्च का अनुमान तैयार कर साझा किया गया।',
      },
      {
        stageId: 'approved',
        completedAt: '27 Nov 2026, 01:15 PM',
        customerNoteEn: 'Estimate approved by customer.',
        customerNoteHi: 'ग्राहक द्वारा अनुमान को मंज़ूरी दी गई।',
      },
      {
        stageId: 'repairing',
        completedAt: undefined, // Currently in progress
        customerNoteEn: 'Active repair and calibration underway.',
        customerNoteHi: 'मरम्मत और कैलिब्रेशन का काम जारी है।',
      },
    ],
  },

  // 3. Stage: Testing
  {
    trackingToken: 'trk_test_15b6f0',
    serviceId: 'SR-2026-0886',
    customerName: 'Sunil M.',
    maskedPhone: '+91 98*** **451',
    machineBrand: 'Pegasus',
    machineModel: 'M952 4-Thread Super High Speed Overlock',
    machineCategory: 'Industrial Overlock Machine',
    serialNumber: 'PEG-OL-33190',
    dateReceived: '2026-11-25',
    status: 'testing',
    lastUpdated: '28 Nov 2026, 05:10 PM',
    customerProgressUpdateEn:
      'Repairs are complete. Your machine is undergoing continuous high-speed fabric test runs and seam quality verification.',
    customerProgressUpdateHi:
      'मरम्मत पूरी हो चुकी है। अब मशीन को कपड़े पर लगातार चलाकर सिलाई क्वालिटी और स्पीड की जाँच (Testing) की जा रही है।',
    approvedExpectedCompletionDate: '29 Nov 2026',
    timelineEvents: [
      {
        stageId: 'received',
        completedAt: '25 Nov 2026, 10:00 AM',
        customerNoteEn: 'Machine received.',
        customerNoteHi: 'मशीन वर्कशॉप में प्राप्त हुई।',
      },
      {
        stageId: 'diagnosing',
        completedAt: '25 Nov 2026, 02:45 PM',
        customerNoteEn: 'Looper timing misalignment identified.',
        customerNoteHi: 'लूपर टाइमिंग मिसअलाइनमेंट पाया गया।',
      },
      {
        stageId: 'estimated',
        completedAt: '26 Nov 2026, 10:30 AM',
        customerNoteEn: 'Estimate prepared.',
        customerNoteHi: 'अनुमान तैयार किया गया।',
      },
      {
        stageId: 'approved',
        completedAt: '26 Nov 2026, 12:00 PM',
        customerNoteEn: 'Customer approved estimate.',
        customerNoteHi: 'ग्राहक द्वारा मंज़ूरी मिली।',
      },
      {
        stageId: 'repairing',
        completedAt: '28 Nov 2026, 02:00 PM',
        customerNoteEn: 'Looper replacement and oil pump flush completed.',
        customerNoteHi: 'लूपर रिप्लेसमेंट और ऑइल पंप फ्लश पूर्ण।',
      },
      {
        stageId: 'testing',
        completedAt: undefined, // Currently in progress
        customerNoteEn: 'High-speed seam test running on synthetic and cotton textiles.',
        customerNoteHi: 'अलग-अलग कपड़ों पर सिलाई का ट्रायल टेस्ट चल रहा है।',
      },
    ],
  },

  // 4. Stage: Ready for Collection
  {
    trackingToken: 'trk_rdy_92c4a7',
    serviceId: 'SR-2026-0888',
    customerName: 'Pooja H.',
    maskedPhone: '+91 97*** **890',
    machineBrand: 'Siruba',
    machineModel: '747K 4-Thread Overlock High Speed',
    machineCategory: 'Industrial Overlock Machine',
    serialNumber: 'SRB-2020-4411',
    dateReceived: '2026-11-24',
    status: 'ready_for_delivery',
    lastUpdated: '28 Nov 2026, 03:00 PM',
    customerProgressUpdateEn:
      'Your machine has successfully passed all quality checks and is ready for collection at our workshop intake bay.',
    customerProgressUpdateHi:
      'आपकी मशीन सभी क्वालिटी टेस्ट पास कर चुकी है और वर्कशॉप से प्राप्त करने (कलेक्शन) के लिए पूरी तरह तैयार है।',
    timelineEvents: [
      {
        stageId: 'received',
        completedAt: '24 Nov 2026, 11:30 AM',
        customerNoteEn: 'Machine received.',
        customerNoteHi: 'मशीन प्राप्त हुई।',
      },
      {
        stageId: 'diagnosing',
        completedAt: '24 Nov 2026, 04:00 PM',
        customerNoteEn: 'Diagnosis finished.',
        customerNoteHi: 'जाँच पूरी हुई।',
      },
      {
        stageId: 'estimated',
        completedAt: '25 Nov 2026, 10:00 AM',
        customerNoteEn: 'Estimate approved by client.',
        customerNoteHi: 'अनुमान स्वीकृत।',
      },
      {
        stageId: 'approved',
        completedAt: '25 Nov 2026, 11:15 AM',
        customerNoteEn: 'Work initiated.',
        customerNoteHi: 'काम शुरू किया गया।',
      },
      {
        stageId: 'repairing',
        completedAt: '27 Nov 2026, 05:00 PM',
        customerNoteEn: 'Motor overhaul and drive belt replaced.',
        customerNoteHi: 'मोटर ओवरहॉल और बेल्ट रिप्लेस किया गया।',
      },
      {
        stageId: 'testing',
        completedAt: '28 Nov 2026, 11:30 AM',
        customerNoteEn: 'Quality and safety checks passed.',
        customerNoteHi: 'क्वालिटी और सेफ्टी चेक पास।',
      },
      {
        stageId: 'ready_for_delivery',
        completedAt: '28 Nov 2026, 01:00 PM',
        customerNoteEn: 'Cleaned, packed and staged in Collection Bay #4.',
        customerNoteHi: 'मशीन साफ करके कलेक्शन बे #4 में रख दी गई है।',
      },
    ],
  },

  // 5. Stage: Cancelled (Edge case testing)
  {
    trackingToken: 'trk_can_38e1b5',
    serviceId: 'SR-2026-0870',
    customerName: 'Manoj P.',
    maskedPhone: '+91 98*** **192',
    machineBrand: 'Jack',
    machineModel: 'A4 Direct Drive Computerized Lockstitch',
    machineCategory: 'Computerized Garment Machine',
    // serialNumber omitted intentionally to test missing serial number
    dateReceived: '2026-11-20',
    status: 'cancelled',
    lastUpdated: '22 Nov 2026, 02:00 PM',
    customerProgressUpdateEn:
      'Service request was closed on customer request. The machine is ready for return in its original state.',
    customerProgressUpdateHi:
      'ग्राहक के अनुरोध पर सर्विस रिक्वेस्ट बंद कर दी गई है। मशीन अपनी मूल स्थिति में वापस लेने के लिए तैयार है।',
    timelineEvents: [
      {
        stageId: 'received',
        completedAt: '20 Nov 2026, 09:15 AM',
        customerNoteEn: 'Machine received.',
        customerNoteHi: 'मशीन प्राप्त हुई।',
      },
      {
        stageId: 'cancelled',
        completedAt: '22 Nov 2026, 02:00 PM',
        customerNoteEn: 'Request cancelled upon customer request.',
        customerNoteHi: 'ग्राहक के कहने पर काम बंद किया गया।',
      },
    ],
  },
];

export const publicTrackingService = {
  // Retrieve public record by secure token
  getTrackingRecord(token: string): PublicTrackingRecord | undefined {
    if (!token) return undefined;
    return MOCK_PUBLIC_TRACKING_DATABASE.find(
      (record) => record.trackingToken.toLowerCase() === token.trim().toLowerCase()
    );
  },

  // Helper for demo testing list
  getAvailableSampleTokens(): { token: string; label: string; stage: string }[] {
    return [
      { token: 'trk_diag_48a9c2', label: 'SR-2026-0895 (Juki Lockstitch)', stage: 'Diagnosis in Progress' },
      { token: 'trk_rep_71d3e8', label: 'SR-2026-0891 (Brother S-7200C)', stage: 'Repair in Progress' },
      { token: 'trk_test_15b6f0', label: 'SR-2026-0886 (Pegasus Overlock)', stage: 'Testing' },
      { token: 'trk_rdy_92c4a7', label: 'SR-2026-0888 (Siruba 747K)', stage: 'Ready for Collection' },
      { token: 'trk_can_38e1b5', label: 'SR-2026-0870 (Jack A4)', stage: 'Cancelled Request' },
    ];
  },

  // Lookup token by Service ID for office preview
  getTrackingTokenForServiceNumber(serviceNumber: string): string {
    const match = MOCK_PUBLIC_TRACKING_DATABASE.find(
      (r) => r.serviceId.toLowerCase() === serviceNumber.trim().toLowerCase()
    );
    return match ? match.trackingToken : 'trk_rep_71d3e8';
  },
};
