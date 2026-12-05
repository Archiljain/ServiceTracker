export type TrackingLanguage = 'en' | 'hi';

export interface TrackingTranslations {
  // Brand & Header
  brandTitle: string;
  brandSubtitle: string;
  langToggle: string;

  // Welcome section
  welcomeTitle: string;
  welcomeDesc: string;

  // Summary Card
  summaryTitle: string;
  serviceIdLabel: string;
  machineLabel: string;
  dateReceivedLabel: string;
  currentStatusLabel: string;
  lastUpdatedLabel: string;
  customerNameLabel: string;
  phoneLabel: string;

  // Timeline
  timelineTitle: string;
  stageReceived: string;
  stageDiagnosing: string;
  stageEstimated: string;
  stageApproved: string;
  stageRepairing: string;
  stageTesting: string;
  stageReadyForDelivery: string;
  stageDelivered: string;
  stageCancelled: string;
  currentStageBadge: string;
  completedBadge: string;
  pendingBadge: string;

  // Current Update Card
  currentUpdateTitle: string;

  // Machine Information Card
  machineInfoTitle: string;
  categoryLabel: string;
  brandLabel: string;
  modelLabel: string;
  serialNumberLabel: string;
  notAvailable: string;

  // Collection Card
  collectionTitle: string;
  readyForCollectionHeading: string;
  collectionNotice: string;
  workshopAddressLabel: string;
  collectionHoursLabel: string;
  expectedDateLabel: string;
  approvedNotice: string;

  // Help & Contact Card
  helpTitle: string;
  helpSubtitle: string;
  callButtonLabel: string;
  officeHoursLabel: string;
  officeEmailLabel: string;
  needAssistance: string;

  // Error & Cancelled States
  notFoundTitle: string;
  notFoundDesc: string;
  cancelledTitle: string;
  cancelledDesc: string;
  backHome: string;
  quickTestTokensTitle: string;
  clickToTest: string;

  // Footer
  footerNotice: string;
  poweredBy: string;
}

export const TRACKING_TRANSLATIONS: Record<TrackingLanguage, TrackingTranslations> = {
  en: {
    brandTitle: 'ServiceTrack',
    brandSubtitle: 'Machine Service Tracking',
    langToggle: 'हिंदी',

    welcomeTitle: 'Track Your Machine Service',
    welcomeDesc: 'Check the real-time repair progress of your machinery using the secure link provided by our service team.',

    summaryTitle: 'Service Summary',
    serviceIdLabel: 'Service ID',
    machineLabel: 'Machine',
    dateReceivedLabel: 'Date Received',
    currentStatusLabel: 'Current Status',
    lastUpdatedLabel: 'Last Updated',
    customerNameLabel: 'Customer',
    phoneLabel: 'Registered Phone',

    timelineTitle: 'Repair Progress Journey',
    stageReceived: 'Machine Received',
    stageDiagnosing: 'Diagnosis in Progress',
    stageEstimated: 'Estimate Prepared',
    stageApproved: 'Estimate Approved',
    stageRepairing: 'Repair in Progress',
    stageTesting: 'Quality Testing',
    stageReadyForDelivery: 'Ready for Collection',
    stageDelivered: 'Delivered to Customer',
    stageCancelled: 'Service Cancelled',
    currentStageBadge: 'Current Stage',
    completedBadge: 'Completed',
    pendingBadge: 'Upcoming',

    currentUpdateTitle: 'Latest Service Update',

    machineInfoTitle: 'Machinery Details',
    categoryLabel: 'Machine Category',
    brandLabel: 'Brand / Manufacturer',
    modelLabel: 'Model Number',
    serialNumberLabel: 'Serial Number',
    notAvailable: 'Not Available on Record',

    collectionTitle: 'Collection Information',
    readyForCollectionHeading: 'Your machine is ready for collection!',
    collectionNotice: 'The repair and quality checks have been completed. Please bring your original service intake receipt when visiting the workshop.',
    workshopAddressLabel: 'Workshop Bay Location',
    collectionHoursLabel: 'Collection Working Hours',
    expectedDateLabel: 'Approved Estimated Completion',
    approvedNotice: 'Verified by Service Supervisor',

    helpTitle: 'Need help with your service request?',
    helpSubtitle: 'Our technical support team is available during workshop operating hours.',
    callButtonLabel: 'Call Workshop Office',
    officeHoursLabel: 'Working Hours',
    officeEmailLabel: 'Support Email',
    needAssistance: 'For urgent updates, please quote your Service ID when calling.',

    notFoundTitle: 'Service Request Not Found',
    notFoundDesc: "We couldn't find this service request. Please check your tracking link or contact our office.",
    cancelledTitle: 'Service Request Cancelled',
    cancelledDesc: 'This service request was closed or cancelled. Please contact the workshop office for details.',
    backHome: 'Contact Service Desk',
    quickTestTokensTitle: 'Try Sample Tracking Links (Demo):',
    clickToTest: 'View Demo Record',

    footerNotice: 'Secure customer tracking portal. No login or app installation required.',
    poweredBy: 'ServiceTrack Machinery Management',
  },
  hi: {
    brandTitle: 'ServiceTrack',
    brandSubtitle: 'मशीन सर्विस ट्रैकिंग',
    langToggle: 'English',

    welcomeTitle: 'अपनी मशीन की सर्विस स्थिति देखें',
    welcomeDesc: 'हमारी सर्विस टीम द्वारा दिए गए सुरक्षित लिंक के माध्यम से अपनी मशीन की मरम्मत का ताज़ा स्टेटस जानें।',

    summaryTitle: 'सर्विस का विवरण',
    serviceIdLabel: 'सर्विस नंबर (ID)',
    machineLabel: 'मशीन',
    dateReceivedLabel: 'मशीन जमा करने की तारीख',
    currentStatusLabel: 'वर्तमान स्थिति',
    lastUpdatedLabel: 'अंतिम अपडेट',
    customerNameLabel: 'ग्राहक का नाम',
    phoneLabel: 'पंजीकृत फ़ोन नंबर',

    timelineTitle: 'मरम्मत की प्रगति (टाइमलाइन)',
    stageReceived: 'मशीन वर्कशॉप में जमा हुई',
    stageDiagnosing: 'खराबी की जाँच चल रही है',
    stageEstimated: 'खर्च का अनुमान (Estimate) तैयार',
    stageApproved: 'खर्च मंज़ूर हुआ',
    stageRepairing: 'मरम्मत का काम जारी है',
    stageTesting: 'क्वालिटी टेस्टिंग चल रही है',
    stageReadyForDelivery: 'मशीन ले जाने के लिए तैयार',
    stageDelivered: 'मशीन डिलीवर कर दी गई',
    stageCancelled: 'सर्विस रद्द की गई',
    currentStageBadge: 'वर्तमान चरण',
    completedBadge: 'पूर्ण',
    pendingBadge: 'आगामी',

    currentUpdateTitle: 'ताज़ा सर्विस अपडेट',

    machineInfoTitle: 'मशीन की जानकारी',
    categoryLabel: 'मशीन का प्रकार',
    brandLabel: 'कंपनी / ब्रांड',
    modelLabel: 'मॉडल नंबर',
    serialNumberLabel: 'सीरियल नंबर',
    notAvailable: 'उपलब्ध नहीं',

    collectionTitle: 'मशीन उठाने (कलेक्शन) की जानकारी',
    readyForCollectionHeading: 'आपकी मशीन ले जाने के लिए बिल्कुल तैयार है!',
    collectionNotice: 'मरम्मत और टेस्टिंग पूरी हो चुकी है। कृपया वर्कशॉप आते समय अपनी सर्विस रसीद साथ लाएँ।',
    workshopAddressLabel: 'वर्कशॉप का पता',
    collectionHoursLabel: 'मशीन लेने का समय',
    expectedDateLabel: 'तय की गई संभावित तारीख',
    approvedNotice: 'सर्विस सुपरवाइज़र द्वारा सत्यापित',

    helpTitle: 'क्या आपको कोई सहायता चाहिए?',
    helpSubtitle: 'हमारी सपोर्ट टीम वर्कशॉप के समय में आपकी सहायता के लिए तैयार है।',
    callButtonLabel: 'वर्कशॉप ऑफ़िस को कॉल करें',
    officeHoursLabel: 'कार्य समय',
    officeEmailLabel: 'सपोर्ट ईमेल',
    needAssistance: 'कॉल करते समय कृपया अपना सर्विस नंबर साथ रखें ताकि तुरंत सहायता मिल सके।',

    notFoundTitle: 'सर्विस रिकॉर्ड नहीं मिला',
    notFoundDesc: 'हम इस सर्विस रिक्वेस्ट को नहीं ढूंढ पाए। कृपया अपना ट्रैकिंग लिंक दोबारा जाँचें या हमारे ऑफ़िस से संपर्क करें।',
    cancelledTitle: 'सर्विस रद्द कर दी गई',
    cancelledDesc: 'यह सर्विस रिक्वेस्ट रद्द कर दी गई है। अधिक जानकारी के लिए कृपया वर्कशॉप से संपर्क करें।',
    backHome: 'सर्विस डेस्क से संपर्क करें',
    quickTestTokensTitle: 'डेमो ट्रैकिंग लिंक आज़माएँ:',
    clickToTest: 'डेमो रिकॉर्ड देखें',

    footerNotice: 'सुरक्षित कस्टमर ट्रैकिंग पोर्टल। किसी ऐप या लॉगिन की आवश्यकता नहीं है।',
    poweredBy: 'ServiceTrack मशीनरी मैनेजमेंट',
  },
};
