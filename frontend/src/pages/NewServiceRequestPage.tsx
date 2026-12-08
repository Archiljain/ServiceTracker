import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { 
  ChevronRight, 
  User, 
  Wrench, 
  AlertTriangle, 
  CheckSquare, 
  Plus, 
  Trash2, 
  Search, 
  CheckCircle2, 
  FileText, 
  ShieldAlert, 
  ArrowLeft,
  Copy,
  Check,
  Loader2,
  MessageCircle
} from 'lucide-react';
import { 
  STANDARD_ACCESSORIES, 
} from '../services/mockIntakeData';
import { customerService } from '../services/customer';
import { serviceRequestService } from '../services/serviceRequest';
import type { Customer, CustomerType, ServiceRequestUrgency, User as StaffUser } from '../types';
import { ApiError } from '../services/api';

interface RegistrationSuccessData {
  id: string;
  service_number: string;
  tracking_token: string;
  customer_name: string;
  customer_mobile: string;
  machine_brand: string;
  machine_model: string;
  created_at: string;
}

interface ExtraMachineDraft {
  uid: string;
  machineName: string;
  machineType: string;
  serialNumber: string;
  conditionNotes: string;
  reportedProblem: string;
}

export const NewServiceRequestPage: React.FC = () => {
  const { user } = useAuth();
  const { isHi } = useLanguage();

  // Mode: 'new' vs 'existing'
  const [customerMode, setCustomerMode] = useState<'new' | 'existing'>('new');
  const [customerSearch, setCustomerSearch] = useState('');
  const [searchResults, setSearchResults] = useState<Customer[]>([]);
  const [isSearchingCustomers, setIsSearchingCustomers] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);

  // Section A: Customer Fields
  const [fullName, setFullName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [email, setEmail] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [customerType, setCustomerType] = useState<CustomerType>('business');

  // Section B: Machine Fields (Primary Machine + optional Extra Machines for same customer)
  const [machineName, setMachineName] = useState('');
  const [machineType, setMachineType] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [conditionNotes, setConditionNotes] = useState('');
  const [extraMachines, setExtraMachines] = useState<ExtraMachineDraft[]>([]);

  // Section C: Problem Description
  const [reportedProblem, setReportedProblem] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [urgency, setUrgency] = useState<'normal' | 'high' | 'critical'>('normal');

  // Section D: Accessories Received
  const [selectedAccessories, setSelectedAccessories] = useState<string[]>([]);
  const [customAccessoryInput, setCustomAccessoryInput] = useState('');
  const [customAccessoriesList, setCustomAccessoriesList] = useState<string[]>([]);

  // Section E: Intake Confirmation & Optional Technician Assignment
  const [technicians, setTechnicians] = useState<StaffUser[]>([]);
  const [assignedTechnicianId, setAssignedTechnicianId] = useState<string>('');
  const [confirmationChecked, setConfirmationChecked] = useState(false);
  const [currentTimestamp] = useState(() => {
    const now = new Date();
    return now.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  });

  // Validation & Submission States
  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [registeredSuccess, setRegisteredSuccess] = useState<RegistrationSuccessData | null>(null);
  const [registeredSuccessList, setRegisteredSuccessList] = useState<RegistrationSuccessData[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Search debounce ref
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load active technicians for optional immediate assignment during intake
  useEffect(() => {
    let mounted = true;
    serviceRequestService
      .getActiveTechnicians()
      .then((list) => {
        if (mounted) {
          setTechnicians(list.filter((t) => t.is_active));
        }
      })
      .catch(() => {
        // Non-blocking: office staff can still assign later from the Service Requests list
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Debounced Customer Search
  useEffect(() => {
    if (customerMode !== 'existing') {
      setSearchResults([]);
      return;
    }

    const trimmed = customerSearch.trim();
    if (!trimmed) {
      setSearchResults([]);
      setIsSearchingCustomers(false);
      return;
    }

    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    setIsSearchingCustomers(true);
    searchTimeoutRef.current = setTimeout(async () => {
      try {
        const results = await customerService.searchCustomers(trimmed);
        setSearchResults(results);
      } catch (err) {
        console.error('Customer search error:', err);
        setSearchResults([]);
      } finally {
        setIsSearchingCustomers(false);
      }
    }, 300);

    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, [customerSearch, customerMode]);

  // Handle selecting an existing customer
  const handleSelectCustomer = (customer: Customer) => {
    setSelectedCustomerId(customer.id);
    setFullName(customer.full_name);
    setMobileNumber(customer.mobile_number);
    setEmail(customer.email || '');
    setCompanyName(customer.company_name || '');
    setCustomerType(customer.customer_type);
    setCustomerSearch('');
    setSearchResults([]);
    setErrors((prev) => {
      const updated = { ...prev };
      delete updated.fullName;
      delete updated.mobileNumber;
      delete updated.companyName;
      return updated;
    });
  };

  // Toggle standard accessory
  const handleToggleAccessory = (acc: string) => {
    setSelectedAccessories((prev) =>
      prev.includes(acc) ? prev.filter((a) => a !== acc) : [...prev, acc]
    );
  };

  // Add custom accessory
  const handleAddCustomAccessory = (e: React.FormEvent) => {
    e.preventDefault();
    const item = customAccessoryInput.trim();
    if (item && !customAccessoriesList.includes(item)) {
      setCustomAccessoriesList((prev) => [...prev, item]);
      setSelectedAccessories((prev) => [...prev, item]);
      setCustomAccessoryInput('');
    }
  };

  // Remove custom accessory
  const handleRemoveCustomAccessory = (item: string) => {
    setCustomAccessoriesList((prev) => prev.filter((a) => a !== item));
    setSelectedAccessories((prev) => prev.filter((a) => a !== item));
  };

  // Client-side field validation
  const validateForm = () => {
    const errs: { [key: string]: string } = {};

    if (!fullName.trim()) {
      errs.fullName = 'Customer full name is required.';
    }

    const cleanMobile = mobileNumber.replace(/[\s-]/g, '');
    const mobileDigits = cleanMobile.replace(/\D/g, '');
    if (!cleanMobile) {
      errs.mobileNumber = 'Mobile number is required.';
    } else if (mobileDigits.length < 10 || mobileDigits.length > 15) {
      errs.mobileNumber = 'Enter a valid mobile number with 10 to 15 digits.';
    }

    if (customerType === 'business' && !companyName.trim()) {
      errs.companyName = 'Company name is required for business customers.';
    }

    if (!machineName.trim()) {
      errs.machineName = 'Machine name is required.';
    }

    if (!machineType.trim()) {
      errs.machineType = 'Machine type is required.';
    }

    if (!reportedProblem.trim()) {
      errs.reportedProblem = 'Reported problem description is required.';
    }

    extraMachines.forEach((em, idx) => {
      if (!em.machineName.trim()) {
        errs[`extra_${idx}_machineName`] = 'Machine name is required.';
      }
      if (!em.machineType.trim()) {
        errs[`extra_${idx}_machineType`] = 'Machine type is required.';
      }
      if (!em.reportedProblem.trim()) {
        errs[`extra_${idx}_reportedProblem`] = 'Reported problem description is required.';
      }
    });

    if (!confirmationChecked) {
      errs.confirmation = 'You must confirm physical receipt of the machine and listed accessories.';
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  // Form submission with real backend APIs
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!validateForm()) {
      return;
    }

    setIsSubmitting(true);

    try {
      let customerId = selectedCustomerId;

      // Step 1: If in 'new' customer mode (or no customer selected), create the customer first
      if (customerMode === 'new' || !customerId) {
        try {
          const newCust = await customerService.createCustomer({
            full_name: fullName.trim(),
            mobile_number: mobileNumber.trim(),
            email: email.trim() || null,
            company_name: customerType === 'business' ? companyName.trim() : null,
            customer_type: customerType,
          });
          customerId = newCust.id;
          setSelectedCustomerId(newCust.id);
        } catch (custErr: any) {
          if (custErr instanceof ApiError && custErr.status === 409) {
            setErrors((prev) => ({
              ...prev,
              mobileNumber: 'A customer with this name and mobile number is already registered. Please switch to "Search Existing".',
            }));
            setSubmitError('Customer already exists in the system. Use "Search Existing" to select them.');
            setIsSubmitting(false);
            return;
          }
          throw custErr;
        }
      }

      // Step 2: Combine accessories
      const accessoriesString = selectedAccessories.length > 0 ? selectedAccessories.join(', ') : undefined;
      const combinedNotes = [conditionNotes.trim(), additionalNotes.trim()].filter(Boolean).join('\n') || undefined;

      // Map UI urgency to backend enum ('critical' -> 'urgent')
      const backendUrgency: ServiceRequestUrgency = urgency === 'critical' ? 'urgent' : urgency;

      // Step 3: Register Primary + any Extra Machines for the same customer
      const createdList: RegistrationSuccessData[] = [];
      const machinesToSubmit = [
        {
          machineName: machineName.trim(),
          machineType: machineType.trim(),
          serialNumber: serialNumber.trim(),
          conditionNotes: combinedNotes,
          reportedProblem: reportedProblem.trim(),
          accessories: accessoriesString,
        },
        ...extraMachines.map((em) => ({
          machineName: em.machineName.trim(),
          machineType: em.machineType.trim(),
          serialNumber: em.serialNumber.trim(),
          conditionNotes: em.conditionNotes.trim() || undefined,
          reportedProblem: em.reportedProblem.trim(),
          accessories: undefined,
        })),
      ];

      for (const m of machinesToSubmit) {
        const result = await serviceRequestService.createServiceRequest({
          customer_id: customerId,
          machine_brand: m.machineName,
          machine_model: m.machineType,
          machine_category: m.machineType,
          machine_serial_number: m.serialNumber || undefined,
          reported_problem: m.reportedProblem,
          accessories_received: m.accessories,
          condition_notes: m.conditionNotes,
          urgency: backendUrgency,
          assigned_technician_id: assignedTechnicianId || undefined,
        });
        createdList.push({
          id: result.id,
          service_number: result.service_number,
          tracking_token: result.tracking_token,
          customer_name: fullName.trim(),
          customer_mobile: mobileNumber.trim(),
          machine_brand: m.machineName,
          machine_model: m.machineType,
          created_at: result.created_at,
        });
      }

      // Step 4: Show success view with backend-generated Service ID(s) & tracking link(s)
      setRegisteredSuccessList(createdList);
      setRegisteredSuccess(createdList[0]);
    } catch (err: any) {
      console.error('Service request submission error:', err);
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setSubmitError(err.message || 'A conflicting record already exists.');
        } else if (err.status === 422) {
          setSubmitError('Validation error: please verify all highlighted fields.');
        } else {
          setSubmitError(err.message || 'Failed to register service request. Please check your network and try again.');
        }
      } else {
        setSubmitError(err.message || 'An unexpected error occurred during submission.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyTrackingLink = (item: RegistrationSuccessData) => {
    const trackingUrl = `${window.location.origin}/track/${item.tracking_token}`;
    navigator.clipboard.writeText(trackingUrl).then(() => {
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 2500);
    });
  };

  const getWhatsAppUrl = (data: RegistrationSuccessData) => {
    const trackingUrl = `${window.location.origin}/track/${data.tracking_token}`;
    const digits = data.customer_mobile.replace(/\D/g, '');
    const waPhone = digits.length === 10 ? `91${digits}` : digits;
    const text = encodeURIComponent(
      `Hello ${data.customer_name}, your ${data.machine_brand} ${data.machine_model} has been registered at ServiceTrack (Service ID: ${data.service_number}). Track live repair updates here: ${trackingUrl}`
    );
    return waPhone.length >= 10
      ? `https://wa.me/${waPhone}?text=${text}`
      : `https://wa.me/?text=${text}`;
  };

  const handleResetForm = () => {
    setRegisteredSuccess(null);
    setRegisteredSuccessList([]);
    setSelectedCustomerId(null);
    setCustomerMode('new');
    setFullName('');
    setMobileNumber('');
    setEmail('');
    setCompanyName('');
    setCustomerType('business');
    setMachineName('');
    setMachineType('');
    setSerialNumber('');
    setConditionNotes('');
    setExtraMachines([]);
    setReportedProblem('');
    setAdditionalNotes('');
    setUrgency('normal');
    setSelectedAccessories([]);
    setCustomAccessoriesList([]);
    setAssignedTechnicianId('');
    setConfirmationChecked(false);
    setErrors({});
    setSubmitError(null);
  };

  const handleAddAnotherForSameCustomer = () => {
    setRegisteredSuccess(null);
    setRegisteredSuccessList([]);
    setCustomerMode('existing');
    setMachineName('');
    setMachineType('');
    setSerialNumber('');
    setConditionNotes('');
    setExtraMachines([]);
    setReportedProblem('');
    setAdditionalNotes('');
    setUrgency('normal');
    setSelectedAccessories([]);
    setCustomAccessoriesList([]);
    setAssignedTechnicianId('');
    setConfirmationChecked(false);
    setErrors({});
    setSubmitError(null);
  };

  const handleAddExtraMachine = () => {
    setExtraMachines((prev) => [
      ...prev,
      {
        uid: `${Date.now()}_${prev.length}`,
        machineName: '',
        machineType: '',
        serialNumber: '',
        conditionNotes: '',
        reportedProblem: '',
      },
    ]);
  };

  const handleUpdateExtraMachine = (uid: string, field: keyof ExtraMachineDraft, value: string) => {
    setExtraMachines((prev) => prev.map((m) => (m.uid === uid ? { ...m, [field]: value } : m)));
  };

  const handleRemoveExtraMachine = (uid: string) => {
    setExtraMachines((prev) => prev.filter((m) => m.uid !== uid));
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Breadcrumb Navigation */}
      <nav className="flex items-center space-x-2 text-xs text-slate-500 font-medium">
        <Link to="/" className="hover:text-slate-800 transition-colors">
          Dashboard
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        <Link to="/service-requests" className="hover:text-slate-800 transition-colors">
          Service Requests
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        <span className="text-slate-800 font-semibold">New Request</span>
      </nav>

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            New Service Request
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Register a customer machine and create an official service intake record.
          </p>
        </div>
        <Link
          to="/service-requests"
          className="inline-flex items-center space-x-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white border border-slate-300 px-3 py-2 rounded-md shadow-sm transition-colors self-start sm:self-auto"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Requests</span>
        </Link>
      </div>

      {/* Submission Success View */}
      {registeredSuccess && (
        <div className="bg-emerald-50 border border-emerald-300 rounded-lg p-6 text-emerald-950 shadow-sm space-y-4">
          <div className="flex items-start space-x-3">
            <CheckCircle2 className="w-7 h-7 text-emerald-600 flex-shrink-0 mt-0.5" />
            <div className="space-y-1 flex-1">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h3 className="text-lg font-bold text-emerald-900">
                  {isHi
                    ? `${registeredSuccessList.length > 1 ? `${registeredSuccessList.length} मशीनें` : 'मशीन'} सफलतापूर्वक पंजीकृत`
                    : `${registeredSuccessList.length > 1 ? `${registeredSuccessList.length} Machines` : 'Service Request'} Registered Successfully`}
                </h3>
                <span className="inline-flex items-center px-3 py-1 bg-emerald-700 text-white font-mono font-bold text-sm rounded shadow-xs">
                  {registeredSuccessList.map((r) => r.service_number).join(', ')}
                </span>
              </div>
              <p className="text-xs text-emerald-800">
                Official intake recorded at {new Date(registeredSuccess.created_at).toLocaleString('en-IN')}.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {registeredSuccessList.map((item, idx) => (
              <div key={item.id} className="bg-white border border-emerald-200 p-4 rounded-md space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500 block">
                      {registeredSuccessList.length > 1 ? `Machine #${idx + 1} Service ID:` : 'Service ID:'}
                    </span>
                    <span className="font-bold text-slate-900 font-mono text-sm">{item.service_number}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Customer:</span>
                    <span className="font-semibold text-slate-900">{item.customer_name}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Machine:</span>
                    <span className="font-semibold text-slate-900">{item.machine_brand} ({item.machine_model})</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-emerald-100">
                  <input
                    type="text"
                    readOnly
                    value={`${window.location.origin}/track/${item.tracking_token}`}
                    className="flex-1 min-w-[200px] bg-slate-50 border border-slate-300 rounded px-3 py-1.5 text-xs font-mono text-slate-700 select-all"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopyTrackingLink(item)}
                    className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                  >
                    {copiedId === item.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-200" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>
                  <a
                    href={getWhatsAppUrl(item)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-semibold shadow-xs transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Send via WhatsApp</span>
                  </a>
                  <Link
                    to={`/service-requests/${item.id}`}
                    className="inline-flex items-center space-x-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded text-xs font-semibold transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Details</span>
                  </Link>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleAddAnotherForSameCustomer}
              className="inline-flex items-center space-x-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isHi ? `${registeredSuccess.customer_name} के लिए एक और मशीन जोड़ें` : `Add Another Machine for ${registeredSuccess.customer_name}`}</span>
            </button>
            <button
              type="button"
              onClick={handleResetForm}
              className="inline-flex items-center space-x-1.5 px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isHi ? 'नया ग्राहक पंजीकृत करें' : 'Register New Customer'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Global Error Banner */}
      {submitError && (
        <div className="bg-red-50 border border-red-300 rounded-lg p-4 text-red-900 flex items-start space-x-3 shadow-sm">
          <ShieldAlert className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="text-xs font-bold uppercase tracking-wider text-red-800">Registration Failed</h4>
            <p className="text-xs text-red-700">{submitError}</p>
          </div>
        </div>
      )}

      {/* 2-Column Grid: Form (2/3) + Live Summary Panel (1/3) */}
      {!registeredSuccess && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Left 2 Columns: Intake Form */}
          <form onSubmit={handleSubmit} className="lg:col-span-2 space-y-6">
            {/* ========================================================
                SECTION A: Customer Information
               ======================================================== */}
            <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-2">
                <div className="flex items-center space-x-2 text-slate-800 font-semibold">
                  <User className="w-4 h-4 text-blue-600" />
                  <h2 className="text-sm uppercase tracking-wider">Section A — Customer Information</h2>
                </div>

                {/* Toggle Customer Mode */}
                <div className="flex items-center space-x-1 bg-slate-100 p-0.5 rounded-md text-xs self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setCustomerMode('new');
                      setSelectedCustomerId(null);
                    }}
                    className={`px-2.5 py-1 rounded font-medium transition-colors ${
                      customerMode === 'new' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    New Customer
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomerMode('existing')}
                    className={`px-2.5 py-1 rounded font-medium transition-colors ${
                      customerMode === 'existing' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Search Existing
                  </button>
                </div>
              </div>

              {/* Existing Customer Search Dropdown */}
              {customerMode === 'existing' && (
                <div className="p-3 bg-blue-50/60 border border-blue-200 rounded-md space-y-2">
                  <label className="block text-xs font-semibold text-blue-900">
                    Lookup Saved Customer (By Name, Mobile, or Company)
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-blue-400">
                      {isSearchingCustomers ? (
                        <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                      ) : (
                        <Search className="w-4 h-4" />
                      )}
                    </div>
                    <input
                      type="text"
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      placeholder="Type to search (e.g. Verma, 98201, Apex)..."
                      className="w-full pl-9 pr-3 py-1.5 bg-white border border-blue-300 rounded text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                  </div>

                  {/* Search Results Preview */}
                  {searchResults.length > 0 && (
                    <div className="bg-white border border-blue-200 rounded divide-y divide-slate-100 max-h-40 overflow-y-auto mt-1 shadow-sm">
                      {searchResults.map((cust) => (
                        <button
                          type="button"
                          key={cust.id}
                          onClick={() => handleSelectCustomer(cust)}
                          className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50/50 flex items-center justify-between transition-colors"
                        >
                          <div>
                            <div className="font-semibold text-slate-900">{cust.full_name}</div>
                            <div className="text-[11px] text-slate-500">
                              {cust.company_name || 'Individual'} • {cust.mobile_number}
                            </div>
                          </div>
                          <span className="text-[10px] text-blue-600 font-medium">Select</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {!isSearchingCustomers && customerSearch.trim().length >= 2 && searchResults.length === 0 && (
                    <p className="text-[11px] text-slate-500 italic pt-1">
                      No matching customer found in database.
                    </p>
                  )}

                  {selectedCustomerId && (
                    <div className="text-[11px] text-blue-800 flex items-center pt-1 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-blue-600" />
                      Customer profile linked from database records.
                    </div>
                  )}
                </div>
              )}

              {/* Customer Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Full Name */}
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-700 tracking-wider">
                    Customer Full Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Rajesh Verma"
                    className={`mt-1.5 block w-full px-3 py-2 border rounded-md text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 ${
                      errors.fullName ? 'border-red-500 focus:ring-red-500' : 'border-slate-300 focus:ring-blue-600'
                    }`}
                  />
                  {errors.fullName && <p className="text-xs text-red-600 mt-1">{errors.fullName}</p>}
                </div>

                {/* Mobile Number */}
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-700 tracking-wider">
                    Mobile Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value)}
                    placeholder="e.g. +91 98201 44521"
                    className={`mt-1.5 block w-full px-3 py-2 border rounded-md text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 ${
                      errors.mobileNumber ? 'border-red-500 focus:ring-red-500' : 'border-slate-300 focus:ring-blue-600'
                    }`}
                  />
                  {errors.mobileNumber && <p className="text-xs text-red-600 mt-1">{errors.mobileNumber}</p>}
                </div>

                {/* Customer Type Toggle */}
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-700 tracking-wider">
                    Account Classification
                  </label>
                  <div className="mt-1.5 flex items-center space-x-3">
                    <label className="inline-flex items-center text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="radio"
                        name="customerType"
                        value="business"
                        checked={customerType === 'business'}
                        onChange={() => setCustomerType('business')}
                        className="text-blue-600 focus:ring-blue-500 h-4 w-4"
                      />
                      <span className="ml-2">Business Customer</span>
                    </label>
                    <label className="inline-flex items-center text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="radio"
                        name="customerType"
                        value="individual"
                        checked={customerType === 'individual'}
                        onChange={() => setCustomerType('individual')}
                        className="text-blue-600 focus:ring-blue-500 h-4 w-4"
                      />
                      <span className="ml-2">Individual</span>
                    </label>
                  </div>
                </div>

                {/* Company Name (Mandatory for Business) */}
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-700 tracking-wider">
                    Company Name {customerType === 'business' && <span className="text-red-500">*</span>}
                  </label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="e.g. Apex Precision Engineering Ltd"
                    className={`mt-1.5 block w-full px-3 py-2 border rounded-md text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 ${
                      errors.companyName ? 'border-red-500 focus:ring-red-500' : 'border-slate-300 focus:ring-blue-600'
                    }`}
                  />
                  {errors.companyName && <p className="text-xs text-red-600 mt-1">{errors.companyName}</p>}
                </div>

                {/* Email Address */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase text-slate-700 tracking-wider">
                    Email Address (Optional)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="e.g. contact@apexprecision.in"
                    className="mt-1.5 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>
              </div>
            </div>

            {/* ========================================================
                SECTION B: Machine Information
               ======================================================== */}
            <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-5">
              <div className="flex items-center space-x-2 text-slate-800 font-semibold pb-3 border-b border-slate-100">
                <Wrench className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm uppercase tracking-wider">Section B — Machine Identification</h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Machine Name (free text) */}
                <div>
                  <label htmlFor="machine-name" className="block text-xs font-semibold uppercase text-slate-700 tracking-wider">
                    Machine Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="machine-name"
                    type="text"
                    value={machineName}
                    onChange={(e) => setMachineName(e.target.value)}
                    placeholder="e.g. Juki DDL-8700-7"
                    className={`mt-1.5 block w-full px-3 py-2 border rounded-md text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 ${
                      errors.machineName ? 'border-red-500 focus:ring-red-500' : 'border-slate-300 focus:ring-blue-600'
                    }`}
                  />
                  {errors.machineName && (
                    <p className="text-xs text-red-600 mt-1">{errors.machineName}</p>
                  )}
                </div>

                {/* Machine Type (free text) */}
                <div>
                  <label htmlFor="machine-type" className="block text-xs font-semibold uppercase text-slate-700 tracking-wider">
                    Machine Type <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="machine-type"
                    type="text"
                    value={machineType}
                    onChange={(e) => setMachineType(e.target.value)}
                    placeholder="e.g. Lockstitch / Overlock / Buttonhole"
                    className={`mt-1.5 block w-full px-3 py-2 border rounded-md text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 ${
                      errors.machineType ? 'border-red-500 focus:ring-red-500' : 'border-slate-300 focus:ring-blue-600'
                    }`}
                  />
                  {errors.machineType && (
                    <p className="text-xs text-red-600 mt-1">{errors.machineType}</p>
                  )}
                </div>

                {/* Serial Number */}
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-700 tracking-wider">
                    Serial Number (Optional)
                  </label>
                  <input
                    type="text"
                    value={serialNumber}
                    onChange={(e) => setSerialNumber(e.target.value)}
                    placeholder="e.g. APX-2024-8841"
                    className="mt-1.5 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono"
                  />
                </div>

                {/* Physical Condition Notes */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase text-slate-700 tracking-wider">
                    Physical Condition on Arrival
                  </label>
                  <input
                    type="text"
                    value={conditionNotes}
                    onChange={(e) => setConditionNotes(e.target.value)}
                    placeholder="e.g. Heavy oil deposition around drive housing; front gauge glass cracked"
                    className="mt-1.5 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>
              </div>
            </div>

            {/* ========================================================
                SECTION C: Problem Description & Urgency
               ======================================================== */}
            <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-5">
              <div className="flex items-center space-x-2 text-slate-800 font-semibold pb-3 border-b border-slate-100">
                <AlertTriangle className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm uppercase tracking-wider">Section C — Problem Description</h2>
              </div>

              <div className="space-y-4">
                {/* Reported Problem */}
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-700 tracking-wider">
                    Customer Reported Problem <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    value={reportedProblem}
                    onChange={(e) => setReportedProblem(e.target.value)}
                    placeholder="Detailed symptoms as reported by customer (e.g. Temperature alarm E-404 tripping within 10 minutes of load; metallic grinding noise)..."
                    className={`mt-1.5 block w-full px-3 py-2 border rounded-md text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 ${
                      errors.reportedProblem ? 'border-red-500 focus:ring-red-500' : 'border-slate-300 focus:ring-blue-600'
                    }`}
                  />
                  {errors.reportedProblem && (
                    <p className="text-xs text-red-600 mt-1">{errors.reportedProblem}</p>
                  )}
                </div>

                {/* Additional Intake Notes */}
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-700 tracking-wider">
                    Internal Service Notes (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={additionalNotes}
                    onChange={(e) => setAdditionalNotes(e.target.value)}
                    placeholder="Customer requests completion estimate before Thursday for shift planning..."
                    className="mt-1.5 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>

                {/* Urgency Selection */}
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-700 tracking-wider mb-2">
                    Priority / Urgency Level
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className={`flex items-center p-3 border rounded-md cursor-pointer transition-colors ${
                      urgency === 'normal' ? 'border-blue-600 bg-blue-50/50' : 'border-slate-200 hover:bg-slate-50'
                    }`}>
                      <input
                        type="radio"
                        name="urgency"
                        value="normal"
                        checked={urgency === 'normal'}
                        onChange={() => setUrgency('normal')}
                        className="text-blue-600 focus:ring-blue-500 h-4 w-4"
                      />
                      <div className="ml-3">
                        <span className="block text-xs font-bold text-slate-900">Normal</span>
                        <span className="block text-[11px] text-slate-500">Standard FIFO triage queue</span>
                      </div>
                    </label>

                    <label className={`flex items-center p-3 border rounded-md cursor-pointer transition-colors ${
                      urgency === 'high' ? 'border-amber-500 bg-amber-50/50' : 'border-slate-200 hover:bg-slate-50'
                    }`}>
                      <input
                        type="radio"
                        name="urgency"
                        value="high"
                        checked={urgency === 'high'}
                        onChange={() => setUrgency('high')}
                        className="text-amber-600 focus:ring-amber-500 h-4 w-4"
                      />
                      <div className="ml-3">
                        <span className="block text-xs font-bold text-slate-900">High</span>
                        <span className="block text-[11px] text-slate-500">Production line at risk</span>
                      </div>
                    </label>

                    <label className={`flex items-center p-3 border rounded-md cursor-pointer transition-colors ${
                      urgency === 'critical' ? 'border-red-600 bg-red-50/50' : 'border-slate-200 hover:bg-slate-50'
                    }`}>
                      <input
                        type="radio"
                        name="urgency"
                        value="critical"
                        checked={urgency === 'critical'}
                        onChange={() => setUrgency('critical')}
                        className="text-red-600 focus:ring-red-500 h-4 w-4"
                      />
                      <div className="ml-3">
                        <span className="block text-xs font-bold text-slate-900">Urgent</span>
                        <span className="block text-[11px] text-slate-500">Immediate line-down stoppage</span>
                      </div>
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {/* ========================================================
                SECTION D: Accessories Received
               ======================================================== */}
            <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-4">
              <div className="flex items-center space-x-2 text-slate-800 font-semibold pb-3 border-b border-slate-100">
                <CheckSquare className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm uppercase tracking-wider">Section D — Accessories Deposited with Machine</h2>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {STANDARD_ACCESSORIES.map((acc) => {
                  const isChecked = selectedAccessories.includes(acc);
                  return (
                    <label
                      key={acc}
                      className={`flex items-center px-3 py-2 border rounded-md text-xs cursor-pointer transition-colors ${
                        isChecked ? 'border-blue-600 bg-blue-50/40 text-blue-900 font-medium' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleToggleAccessory(acc)}
                        className="h-3.5 w-3.5 text-blue-600 rounded border-slate-300 focus:ring-blue-500"
                      />
                      <span className="ml-2 truncate">{acc}</span>
                    </label>
                  );
                })}
              </div>

              {/* Custom Accessory Input */}
              <div className="pt-2 border-t border-slate-100">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customAccessoryInput}
                    onChange={(e) => setCustomAccessoryInput(e.target.value)}
                    placeholder="Other specific accessory (e.g. 5m High-pressure Teflon braided hose)..."
                    className="flex-1 px-3 py-1.5 border border-slate-300 rounded text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomAccessory}
                    className="inline-flex items-center space-x-1 px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded text-xs font-semibold shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>

                {customAccessoriesList.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {customAccessoriesList.map((item) => (
                      <span
                        key={item}
                        className="inline-flex items-center text-xs bg-slate-100 text-slate-800 px-2 py-1 rounded border border-slate-300"
                      >
                        <span>{item}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomAccessory(item)}
                          className="ml-1.5 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Extra Machines (if customer brought 2+ machines, same or different) */}
            {extraMachines.map((em, idx) => (
              <div key={em.uid} className="bg-white rounded-lg border border-blue-200 shadow-sm p-6 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center space-x-2 text-slate-800 font-semibold">
                    <Wrench className="w-4 h-4 text-blue-600" />
                    <h2 className="text-sm uppercase tracking-wider">
                      {isHi ? `अतिरिक्त मशीन #${idx + 2}` : `Additional Machine #${idx + 2} (Same Customer)`}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveExtraMachine(em.uid)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isHi ? 'हटाएं' : 'Remove'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-700 tracking-wider">
                      {isHi ? 'मशीन का नाम' : 'Machine Name'} <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={em.machineName}
                      onChange={(e) => handleUpdateExtraMachine(em.uid, 'machineName', e.target.value)}
                      placeholder="e.g. Brother S-7200C or Juki DDL-8700-7"
                      className="mt-1.5 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                    {errors[`extra_${idx}_machineName`] && (
                      <p className="text-xs text-red-600 mt-1">{errors[`extra_${idx}_machineName`]}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-700 tracking-wider">
                      {isHi ? 'मशीन का प्रकार' : 'Machine Type'} <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={em.machineType}
                      onChange={(e) => handleUpdateExtraMachine(em.uid, 'machineType', e.target.value)}
                      placeholder="e.g. Lockstitch / Overlock"
                      className="mt-1.5 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                    {errors[`extra_${idx}_machineType`] && (
                      <p className="text-xs text-red-600 mt-1">{errors[`extra_${idx}_machineType`]}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-700 tracking-wider">
                      Serial Number (Optional)
                    </label>
                    <input
                      type="text"
                      value={em.serialNumber}
                      onChange={(e) => handleUpdateExtraMachine(em.uid, 'serialNumber', e.target.value)}
                      placeholder="e.g. SR-002"
                      className="mt-1.5 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm text-slate-900 font-mono placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-700 tracking-wider">
                      Physical Condition on Arrival
                    </label>
                    <input
                      type="text"
                      value={em.conditionNotes}
                      onChange={(e) => handleUpdateExtraMachine(em.uid, 'conditionNotes', e.target.value)}
                      placeholder="Optional arrival condition"
                      className="mt-1.5 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold uppercase text-slate-700 tracking-wider">
                      {isHi ? 'मशीन की समस्या' : 'Reported Problem'} <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      rows={2}
                      value={em.reportedProblem}
                      onChange={(e) => handleUpdateExtraMachine(em.uid, 'reportedProblem', e.target.value)}
                      placeholder="Describe the problem for this machine..."
                      className="mt-1.5 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                    {errors[`extra_${idx}_reportedProblem`] && (
                      <p className="text-xs text-red-600 mt-1">{errors[`extra_${idx}_reportedProblem`]}</p>
                    )}
                  </div>
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={handleAddExtraMachine}
              className="w-full py-2.5 px-4 border-2 border-dashed border-blue-300 hover:border-blue-500 bg-blue-50/40 hover:bg-blue-50 text-blue-700 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isHi ? 'इसी ग्राहक के लिए एक और मशीन जोड़ें' : 'Add Another Machine for This Customer'}</span>
            </button>

            {/* ========================================================
                SECTION E: Intake Confirmation & Submit
               ======================================================== */}
            <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-5">
              <div className="flex items-center space-x-2 text-slate-800 font-semibold pb-3 border-b border-slate-100">
                <ShieldAlert className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm uppercase tracking-wider">Section E — Verification & Intake Sign-off</h2>
              </div>

              <div className="space-y-3">
                <div>
                  <label htmlFor="intake-technician" className="block text-xs font-semibold uppercase text-slate-700 tracking-wider">
                    {isHi ? 'तकनीशियन असाइन करें (वैकल्पिक)' : 'Assign Technician (Optional)'}
                  </label>
                  <select
                    id="intake-technician"
                    value={assignedTechnicianId}
                    onChange={(e) => setAssignedTechnicianId(e.target.value)}
                    className="mt-1.5 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm text-slate-900 bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
                  >
                    <option value="">
                      {isHi ? '-- अभी असाइन नहीं करें (बाद में करें) --' : '-- Unassigned (Assign later) --'}
                    </option>
                    {technicians.map((tech) => (
                      <option key={tech.id} value={tech.id}>
                        {tech.full_name} ({tech.email})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-md text-xs text-amber-900 leading-relaxed">
                  <strong>Intake Audit Policy:</strong> Registering this machine commits an immutable service entry. A unique official Service ID (SR-YYYY-NNNN) and a customer tracking token will be generated by the server.
                </div>

                <label className="flex items-start space-x-2.5 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmationChecked}
                    onChange={(e) => setConfirmationChecked(e.target.checked)}
                    className="h-4 w-4 mt-0.5 text-blue-600 rounded border-slate-300 focus:ring-blue-500"
                  />
                  <span className="text-xs text-slate-700 leading-snug">
                    I confirm physical receipt of this machine and the listed accessories at our service center. All recorded customer and machine information is verified accurate.
                  </span>
                </label>
                {errors.confirmation && (
                  <p className="text-xs text-red-600 mt-1">{errors.confirmation}</p>
                )}
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end space-x-3">
                <Link
                  to="/service-requests"
                  className="px-4 py-2 border border-slate-300 rounded-md text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </Link>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center space-x-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-xs font-semibold shadow-sm transition-colors disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Creating Service Record...</span>
                    </>
                  ) : (
                    <>
                      <FileText className="w-4 h-4" />
                      <span>Complete Machine Intake</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>

          {/* Right Column: Live Summary Slip */}
          <aside className="space-y-6">
            <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-5 space-y-4 sticky top-6">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  Intake Slip Preview
                </span>
                <span className="text-[10px] bg-blue-50 text-blue-700 font-mono font-semibold px-2 py-0.5 rounded border border-blue-200">
                  Live Preview
                </span>
              </div>

              <div className="space-y-3 text-xs">
                {/* Time & User */}
                <div className="flex justify-between text-slate-500 text-[11px]">
                  <span>Intake Officer:</span>
                  <span className="font-medium text-slate-800">{user?.full_name || 'Staff User'}</span>
                </div>
                <div className="flex justify-between text-slate-500 text-[11px]">
                  <span>Timestamp:</span>
                  <span className="font-mono text-slate-800">{currentTimestamp}</span>
                </div>

                {/* Customer Snapshot */}
                <div className="pt-2 border-t border-slate-100">
                  <span className="text-slate-400 font-medium">Customer:</span>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {fullName || <span className="text-slate-400 font-normal italic">Name pending</span>}
                  </div>
                  {companyName && (
                    <div className="text-[11px] text-slate-500">{companyName}</div>
                  )}
                  {mobileNumber && (
                    <div className="text-[11px] text-slate-600 font-mono">{mobileNumber}</div>
                  )}
                </div>

                {/* Machine Snapshot */}
                <div className="pt-2 border-t border-slate-100">
                  <span className="text-slate-400 font-medium">Equipment:</span>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {machineName.trim() ? (
                      machineName.trim()
                    ) : (
                      <span className="text-slate-400 font-normal italic">Equipment details pending</span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {machineType.trim() || 'Type not entered'}
                  </div>
                  {serialNumber ? (
                    <div className="text-[11px] text-slate-600 font-mono mt-0.5">
                      S/N: {serialNumber}
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-400 italic mt-0.5">
                      S/N: Not recorded
                    </div>
                  )}
                </div>

                {/* Urgency */}
                <div className="pt-2 flex items-center justify-between">
                  <span className="text-slate-400 font-medium">Priority:</span>
                  <span className={`text-[11px] font-semibold uppercase px-2 py-0.5 rounded ${
                    urgency === 'critical'
                      ? 'bg-red-50 text-red-700 border border-red-200'
                      : urgency === 'high'
                      ? 'bg-amber-50 text-amber-700 border border-amber-200'
                      : 'bg-slate-100 text-slate-700'
                  }`}>
                    {urgency}
                  </span>
                </div>

                {/* Reported Problem */}
                <div className="pt-2">
                  <span className="text-slate-400 font-medium">Reported Problem:</span>
                  <p className="text-slate-700 mt-1 text-[11px] leading-relaxed line-clamp-3">
                    {reportedProblem || <span className="text-slate-400 italic">No description entered yet.</span>}
                  </p>
                </div>

                {/* Accessories Count */}
                <div className="pt-2">
                  <span className="text-slate-400 font-medium">Accessories Attached:</span>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {selectedAccessories.length > 0 ? (
                      selectedAccessories.map((acc) => (
                        <span
                          key={acc}
                          className="text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded border border-slate-200"
                        >
                          {acc}
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-slate-400 italic">No accessories recorded</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-400 leading-normal">
                Intake slip preview updates live. Official printable duplicate slips with QR tracking unlock upon submission.
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
