import { LocationDetail, InquiryTypeOption } from './types';

export const INITIAL_LOCATIONS: LocationDetail[] = [
  {
    id: 'urmi-estate',
    name: 'Urmi Estate – Lower Parel',
    address: 'Urmi Estate, Lower Parel West, Mumbai, Maharashtra',
    category: 'Corporate',
    services: ['Salads', 'Bowls', 'Wraps', 'Corporate Orders', 'Catering'],
    mapsUrl: 'https://maps.google.com/?q=Urmi+Estate+Lower+Parel+West+Mumbai',
    phone: '+919820012345',
    whatsapp: 'https://wa.me/919820012345?text=Hi%20Just%20My%20Salad%20Urmi%20Estate'
  },
  {
    id: 'airport-t1',
    name: 'Chhatrapati Shivaji Maharaj Airport – Terminal 1',
    address: 'Terminal 1, Chhatrapati Shivaji Maharaj International Airport, Mumbai, Maharashtra',
    category: 'Airport',
    services: ['Salads', 'Wraps', 'Grab & Go Meals', 'Airport Travelers'],
    mapsUrl: 'https://maps.google.com/?q=Terminal+1+Chhatrapati+Shivaji+Maharaj+Airport+Mumbai',
    phone: '+919930044556',
    whatsapp: 'https://wa.me/919930044556?text=Hi%20Just%20My%20Salad%20Terminal%201'
  },
  {
    id: 'airport-t2-g42',
    name: 'Chhatrapati Shivaji Maharaj Airport – T2 Gate 42',
    address: 'Terminal 2, Gate 42, Mumbai International Airport, Mumbai, Maharashtra',
    category: 'Airport',
    services: ['Salads', 'Bowls', 'Wraps', 'Healthy Snacks', 'Grab & Go'],
    mapsUrl: 'https://maps.google.com/?q=Terminal+2+Gate+42+Mumbai+International+Airport',
    phone: '+919930044556',
    whatsapp: 'https://wa.me/919930044556?text=Hi%20Just%20My%20Salad%20Gate%2042'
  },
  {
    id: 'airport-t2-g52',
    name: 'Chhatrapati Shivaji Maharaj Airport – T2 Gate 52',
    address: 'Terminal 2, Gate 52, Mumbai International Airport, Mumbai, Maharashtra',
    category: 'Airport',
    services: ['Salads', 'Bowls', 'Wraps', 'Healthy Snacks', 'Quick Dine'],
    mapsUrl: 'https://maps.google.com/?q=Terminal+2+Gate+52+Mumbai+International+Airport',
    phone: '+919930044556',
    whatsapp: 'https://wa.me/919930044556?text=Hi%20Just%20My%20Salad%20Gate%2052'
  }
];

export const INQUIRY_TYPES: InquiryTypeOption[] = [
  { value: 'Franchise', label: 'Franchise Opportunities' },
  { value: 'Corporate Orders', label: 'Corporate Orders (Daily/Meal Plans)' },
  { value: 'Catering', label: 'Catering (Events & Celebrations)' },
  { value: 'Vending Machines', label: 'Smart Salad Vending Machines' },
  { value: 'Bulk Orders', label: 'Bulk Meal Prep Orders' },
  { value: 'General Inquiry', label: 'General / Feedback' }
];

export interface CMSConfig {
  logoUrl: string;
  orderNowUrl: string;
  whatsappUrl: string;
  phoneUrl: string;
  instagramUrl: string;
  youtubeUrl: string;
  pinterestUrl: string;
  linkedinUrl: string;
  emailUrl: string;
  locationUrl: string;
}

export const INITIAL_CMS_CONFIG: CMSConfig = {
  logoUrl: '🥗', // Default Premium Emoji or Vector representation
  orderNowUrl: 'https://docs.google.com/forms/d/e/1FAIpQLSdBdzPVz29OSftr2ImugI30miSp9HSV1VoMQNcHcyrBfdHSwA/viewform?usp=header',
  whatsappUrl: 'https://wa.me/919820012345?text=Hi%20Just%20My%20Salad!%20I%20would%20like%20to%20order%20some%20fresh%20salads.',
  phoneUrl: 'tel:+919820012345',
  instagramUrl: 'https://instagram.com/justmysalad',
  youtubeUrl: 'https://youtube.com/c/justmysalad',
  pinterestUrl: 'https://pinterest.com/justmysalad',
  linkedinUrl: 'https://linkedin.com/company/justmysalad',
  emailUrl: 'mailto:contact@justmysalad.co',
  locationUrl: 'https://maps.google.com/?q=Mumbai+India'
};
