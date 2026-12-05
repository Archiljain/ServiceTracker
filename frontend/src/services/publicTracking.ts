import { ApiError } from './api';
import type { TrackingLanguage } from './trackingTranslations';

const API_BASE = (
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  '/api'
).replace(/\/+$/, '');

export type TrackingStageId =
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

export interface TimelineEventItem {
  stageId: TrackingStageId;
  completedAt?: string;
  customerNoteEn?: string;
  customerNoteHi?: string;
}

export interface PublicTrackingRecord {
  serviceId: string;
  customerName: string;
  maskedPhone: string;
  machineBrand: string;
  machineModel: string;
  machineCategory: string;
  serialNumber?: string;
  dateReceived: string;
  status: TrackingStageId;
  lastUpdated: string;
  customerProgressUpdateEn: string;
  customerProgressUpdateHi: string;
  approvedExpectedCompletionDate?: string;
  timelineEvents: TimelineEventItem[];
}

export interface WorkshopOfficeContact {
  phone: string;
  formattedPhone: string;
  hoursEn: string;
  hoursHi: string;
  addressEn: string;
  addressHi: string;
  email: string;
}

export const WORKSHOP_OFFICE_CONTACT: WorkshopOfficeContact = {
  phone: '+919820012345',
  formattedPhone: '+91 98200 12345',
  hoursEn: 'Monday – Saturday: 9:00 AM – 7:00 PM IST',
  hoursHi: 'सोमवार से शनिवार: सुबह 9:00 से शाम 7:00 बजे तक',
  addressEn: 'ServiceTrack Workshop Bay #4, Industrial Machinery Hub, Phase 2, Mumbai',
  addressHi: 'सर्विसट्रैक वर्कशॉप बे #4, इंडस्ट्रियल मशीनरी हब, फ़ेज़ 2, मुंबई',
  email: 'support@servicetrack.internal',
};

interface PublicTimelineEntryApi {
  status: TrackingStageId;
  message: string;
  timestamp: string;
}

interface PublicTrackingApiResponse {
  service_number: string;
  machine_brand: string;
  machine_model: string;
  machine_category: string;
  machine_serial_number?: string | null;
  created_at: string;
  status: TrackingStageId;
  customer_progress_update?: string | null;
  customer_name: string;
  masked_mobile_number?: string | null;
  timeline: PublicTimelineEntryApi[];
}

function formatDisplayTimestamp(isoString: string): string {
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return isoString;
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function formatDisplayDate(isoString: string): string {
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return isoString;
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export async function fetchPublicTrackingRecord(
  trackingToken: string,
  lang: TrackingLanguage,
  signal?: AbortSignal
): Promise<PublicTrackingRecord> {
  const cleanToken = trackingToken.trim();
  if (!cleanToken) {
    throw new ApiError(404, 'Service tracking record not found.');
  }

  const url = `${API_BASE}/public/track/${encodeURIComponent(cleanToken)}?lang=${encodeURIComponent(lang)}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
  } catch (networkErr) {
    if (networkErr instanceof DOMException && networkErr.name === 'AbortError') {
      throw networkErr;
    }
    throw new ApiError(
      0,
      'Unable to connect to the server. Please check your network connection.',
      networkErr
    );
  }

  if (!response.ok) {
    let errorDetail = 'Service tracking record not found.';
    try {
      const data = await response.json();
      if (data?.detail && typeof data.detail === 'string') {
        errorDetail = data.detail;
      }
    } catch {
      // Keep generic error detail
    }
    throw new ApiError(response.status, errorDetail);
  }

  const data: PublicTrackingApiResponse = await response.json();
  const timelineEvents: TimelineEventItem[] = (data.timeline || []).map((entry) => ({
    stageId: entry.status,
    completedAt: formatDisplayTimestamp(entry.timestamp),
    customerNoteEn: entry.message,
    customerNoteHi: entry.message,
  }));

  const latestTimeline = data.timeline && data.timeline.length > 0
    ? data.timeline[data.timeline.length - 1]
    : null;

  const progressMessage =
    data.customer_progress_update?.trim() ||
    latestTimeline?.message ||
    (lang === 'hi'
      ? 'आपका सर्विस अनुरोध प्रगति पर है।'
      : 'Your service request is currently in progress.');

  return {
    serviceId: data.service_number,
    customerName: data.customer_name,
    maskedPhone: data.masked_mobile_number || (lang === 'hi' ? 'उपलब्ध नहीं' : 'Not available'),
    machineBrand: data.machine_brand,
    machineModel: data.machine_model,
    machineCategory: data.machine_category,
    serialNumber: data.machine_serial_number || undefined,
    dateReceived: formatDisplayDate(data.created_at),
    status: data.status,
    lastUpdated: latestTimeline
      ? formatDisplayTimestamp(latestTimeline.timestamp)
      : formatDisplayTimestamp(data.created_at),
    customerProgressUpdateEn: progressMessage,
    customerProgressUpdateHi: progressMessage,
    timelineEvents,
  };
}
