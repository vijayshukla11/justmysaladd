/**
 * Types shared between client and server for Just My Salad
 */

export interface ContactLead {
  id: string;
  created_at: string;
  name: string;
  phone: string;
  email: string;
  company: string;
  location: string;
  inquiry_type: string;
  message: string;
  status: 'new' | 'contacted' | 'qualified' | 'archived' | string;
  source: string;
  image_url?: string;
}

export interface DashboardStats {
  totalLeads: number;
  todayLeads: number;
  corporateLeads: number;
  franchiseLeads: number;
}

export interface InquiryTypeOption {
  value: string;
  label: string;
}

export interface LocationDetail {
  id: string;
  name: string;
  address: string;
  category: 'Airport' | 'Corporate' | 'Restaurant' | string;
  services: string[];
  mapsUrl: string;
  phone: string;
  whatsapp: string;
}

export interface NotificationSubscription {
  id: string;
  created_at: string;
  name: string;
  email: string;
  token: string;
  preferences: {
    promotions: boolean;
    newMenuItems: boolean;
    orderUpdates: boolean;
  };
  deviceInfo: string;
}

