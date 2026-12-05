export type Language = 'hi' | 'en';

export interface Translations {
  // Navigation & Greetings
  greeting: string;
  subtitle: string;
  switchLanguage: string;
  currentLangLabel: string;
  backButton: string;
  switchOfficeView: string;
  technicianView: string;

  // Tabs & Counts
  todayJobs: string;
  completedJobs: string;
  assignedCount: string;
  completedCount: string;
  noJobsToday: string;
  noCompletedJobs: string;

  // Card fields
  serviceId: string;
  customerName: string;
  phone: string;
  machineName: string;
  problem: string;
  priority: string;
  status: string;
  viewJobButton: string;

  // Priority labels
  priorityHigh: string;
  priorityNormal: string;
  priorityLow: string;

  // Status labels
  statusReceived: string;
  statusDiagnosing: string;
  statusEstimated: string;
  statusApproved: string;
  statusRepairing: string;
  statusWaitingParts: string;
  statusTesting: string;
  statusReadyForDelivery: string;
  statusDelivered: string;
  statusCancelled: string;

  // Job Details Sections
  sectionA: string; // Customer info
  sectionB: string; // Machine info
  sectionC: string; // Problem
  sectionD: string; // What to do
  sectionE: string; // Work details

  customerCompany: string;
  serialNumber: string;
  category: string;
  intakeDate: string;
  callCustomer: string;
  callHelpText: string;

  instructionsTitle: string;
  defaultInstructions: string;
  previousNotesTitle: string;
  noPreviousNotes: string;

  // Workflow steps
  workflowTitle: string;
  step1Title: string;
  step1Desc: string;
  step2Title: string;
  step2OptionProblemFound: string;
  step2OptionInProgress: string;
  step2OptionNeedParts: string;
  step3Title: string;
  step3Placeholder: string;
  speechListening: string;
  speechStart: string;
  speechStop: string;
  speechNotSupported: string;
  step3PartsLabel: string;
  step3PartsPlaceholder: string;
  step4Title: string;
  submitButton: string;

  // Confirmation modal
  confirmTitle: string;
  confirmMessage: string;
  confirmSubmit: string;
  confirmCancel: string;

  // Toast / feedback messages
  submitSuccessTitle: string;
  submitSuccessDesc: string;
  mockModeBanner: string;

  // Informational office workflow notice
  officeWorkflowNotice: string;
}

export const TRANSLATIONS: Record<Language, Translations> = {
  hi: {
    // Navigation & Greetings
    greeting: 'नमस्ते',
    subtitle: 'वर्कशॉप सर्विस पोर्टल • आसान और सुरक्षित',
    switchLanguage: 'English में देखें',
    currentLangLabel: 'हिंदी',
    backButton: 'वापस जाएँ',
    switchOfficeView: 'ऑफ़िस पोर्टल',
    technicianView: 'मैकेनिक / तकनीशियन पोर्टल',

    // Tabs & Counts
    todayJobs: 'आज के काम',
    completedJobs: 'पूरे किए गए काम',
    assignedCount: 'काम बाकी हैं',
    completedCount: 'काम पूरे हुए',
    noJobsToday: 'आपके पास आज कोई नया काम नहीं है। बढ़िया काम!',
    noCompletedJobs: 'अभी तक कोई काम पूरा नहीं हुआ है।',

    // Card fields
    serviceId: 'सर्विस नंबर',
    customerName: 'ग्राहक का नाम',
    phone: 'फ़ोन नंबर',
    machineName: 'मशीन',
    problem: 'ग्राहक की शिकायत',
    priority: 'प्राथमिकता',
    status: 'स्थिति',
    viewJobButton: 'काम देखें',

    // Priority labels
    priorityHigh: 'ज़रूरी (High)',
    priorityNormal: 'सामान्य (Normal)',
    priorityLow: 'धीमा (Low)',

    // Status labels
    statusReceived: 'मशीन जमा हुई',
    statusDiagnosing: 'जाँच चल रही है',
    statusEstimated: 'अनुमानित लागत तैयार',
    statusApproved: 'ग्राहक से मंज़ूर',
    statusRepairing: 'मरम्मत चल रही है',
    statusWaitingParts: 'सामान (Parts) का इंतज़ार',
    statusTesting: 'टेस्टिंग हो रही है',
    statusReadyForDelivery: 'डिलीवरी के लिए तैयार',
    statusDelivered: 'ग्राहक को दी गई',
    statusCancelled: 'रद्द किया गया',

    // Job Details Sections
    sectionA: 'ग्राहक की जानकारी',
    sectionB: 'मशीन की जानकारी',
    sectionC: 'ग्राहक की समस्या',
    sectionD: 'आपको क्या करना है?',
    sectionE: 'काम की जानकारी दर्ज करें',

    customerCompany: 'कंपनी / वर्कशॉप',
    serialNumber: 'सीरियल नंबर',
    category: 'मशीन का प्रकार',
    intakeDate: 'जमा करने की तारीख',
    callCustomer: 'ग्राहक को कॉल करें',
    callHelpText: '(ज़रूरत पड़ने पर संपर्क करें)',

    instructionsTitle: 'जाँच के निर्देश',
    defaultInstructions: 'मशीन की बारीकी से जाँच करें। मोटर, बेयरिंग, केबल और तेल की स्थिति देखें।',
    previousNotesTitle: 'पहले लिखे गए नोट्स',
    noPreviousNotes: 'पहले का कोई नोट मौजूद नहीं है।',

    // Workflow steps
    workflowTitle: 'जाँच और मरम्मत का काम',
    step1Title: 'चरण 1: मशीन की जाँच करें',
    step1Desc: 'मशीन चलाकर देखें और खराबी का पता लगाएँ।',
    step2Title: 'चरण 2: जाँच का परिणाम चुनें',
    step2OptionProblemFound: 'समस्या मिल गई (खराबी पता चल गई)',
    step2OptionInProgress: 'अभी जाँच जारी है (समय चाहिए)',
    step2OptionNeedParts: 'नया सामान (Parts) चाहिए',
    step3Title: 'चरण 3: काम की जानकारी लिखें या बोलें',
    step3Placeholder: 'यहाँ लिखें कि आपने क्या चेक किया और क्या ठीक किया...',
    speechListening: 'सुन रहे हैं... कृपया बोलें',
    speechStart: 'माइक से बोलकर लिखें',
    speechStop: 'माइक बंद करें',
    speechNotSupported: 'माइक इस ब्राउज़र में उपलब्ध नहीं है, कृपया टाइप करें।',
    step3PartsLabel: 'ज़रूरी सामान की लिस्ट (यदि कोई हो):',
    step3PartsPlaceholder: 'उदा. ऑइल फ़िल्टर, नया बेयरिंग, 2 मीटर केबल...',
    step4Title: 'चरण 4: जानकारी ऑफ़िस को भेजें',
    submitButton: 'जानकारी जमा करें',

    // Confirmation modal
    confirmTitle: 'क्या जानकारी ऑफ़िस को भेजनी है?',
    confirmMessage: 'आपके द्वारा लिखे गए नोट्स और स्थिति ऑफ़िस सुपरवाइज़र के पास सुरक्षित हो जाएगी।',
    confirmSubmit: 'हाँ, जानकारी भेजें',
    confirmCancel: 'नहीं, वापस जाँचें',

    // Toast / feedback messages
    submitSuccessTitle: 'काम की जानकारी सफलतापूर्वक जमा हो गई!',
    submitSuccessDesc: 'सुपरवाइज़र को आपकी अपडेट मिल गई है।',
    mockModeBanner: 'यह डेमो मोड है: जानकारी सिर्फ स्क्रीन पर अपडेट हुई है, असली डेटाबेस में नहीं।',

    // Informational office workflow notice
    officeWorkflowNotice: 'डिलीवरी और भुगतान का काम ऑफिस टीम संभालती है। मशीन की मरम्मत पूरी होने पर अपनी जानकारी अपडेट करें।',
  },
  en: {
    // Navigation & Greetings
    greeting: 'Namaste',
    subtitle: 'Workshop Service Portal • Simple & Secure',
    switchLanguage: 'हिंदी में देखें',
    currentLangLabel: 'English',
    backButton: 'Go Back',
    switchOfficeView: 'Office Portal',
    technicianView: 'Technician Portal',

    // Tabs & Counts
    todayJobs: "Today's Jobs",
    completedJobs: 'Completed Jobs',
    assignedCount: 'Jobs Pending',
    completedCount: 'Jobs Completed',
    noJobsToday: 'No jobs assigned right now. Great job!',
    noCompletedJobs: 'No completed jobs yet.',

    // Card fields
    serviceId: 'Service ID',
    customerName: 'Customer Name',
    phone: 'Phone Number',
    machineName: 'Machine',
    problem: 'Reported Problem',
    priority: 'Priority',
    status: 'Status',
    viewJobButton: 'View Job',

    // Priority labels
    priorityHigh: 'High Priority',
    priorityNormal: 'Normal Priority',
    priorityLow: 'Low Priority',

    // Status labels
    statusReceived: 'Received',
    statusDiagnosing: 'Diagnosing',
    statusEstimated: 'Estimated',
    statusApproved: 'Approved',
    statusRepairing: 'Repairing',
    statusWaitingParts: 'Waiting for Parts',
    statusTesting: 'Testing',
    statusReadyForDelivery: 'Ready for Delivery',
    statusDelivered: 'Delivered',
    statusCancelled: 'Cancelled',

    // Job Details Sections
    sectionA: 'Customer Information',
    sectionB: 'Machine Information',
    sectionC: 'Reported Problem',
    sectionD: 'What You Need To Do',
    sectionE: 'Record Work Information',

    customerCompany: 'Company / Business',
    serialNumber: 'Serial Number',
    category: 'Category',
    intakeDate: 'Intake Date',
    callCustomer: 'Call Customer',
    callHelpText: '(Call only if required for clarification)',

    instructionsTitle: 'Diagnosis Guide',
    defaultInstructions: 'Inspect motor, electrical connections, bearings, and oil/coolant levels thoroughly.',
    previousNotesTitle: 'Previous Technician Notes',
    noPreviousNotes: 'No previous notes logged.',

    // Workflow steps
    workflowTitle: 'Guided Repair Workflow',
    step1Title: 'Step 1: Inspect Machine',
    step1Desc: 'Run tests and identify the root cause of the fault.',
    step2Title: 'Step 2: Choose Inspection Result',
    step2OptionProblemFound: 'Problem Found (Fault identified)',
    step2OptionInProgress: 'Diagnosis In Progress (Need more time)',
    step2OptionNeedParts: 'Spare Parts Required',
    step3Title: 'Step 3: Write or Speak Work Notes',
    step3Placeholder: 'Write what you inspected and what was repaired...',
    speechListening: 'Listening... Please speak now',
    speechStart: 'Speak to Type (Mic)',
    speechStop: 'Stop Voice Input',
    speechNotSupported: 'Speech recognition is not supported in this browser. Please type.',
    step3PartsLabel: 'Required Spare Parts (if any):',
    step3PartsPlaceholder: 'e.g. Oil filter cartridge, deep groove bearing, 2m power cord...',
    step4Title: 'Step 4: Submit for Office Review',
    submitButton: 'Submit Work Details',

    // Confirmation modal
    confirmTitle: 'Submit work information to office?',
    confirmMessage: 'Your diagnosis notes and status update will be sent to the workshop supervisor.',
    confirmSubmit: 'Yes, Submit Info',
    confirmCancel: 'Cancel, Review Notes',

    // Toast / feedback messages
    submitSuccessTitle: 'Work information submitted successfully!',
    submitSuccessDesc: 'Supervisor has received your update.',
    mockModeBanner: 'Demo Mode: Information updated in preview session only, not saved to live database.',

    // Informational office workflow notice
    officeWorkflowNotice: 'The office team handles customer payments and machine delivery. Once the repair work is complete, update your repair progress here.',
  }
};
