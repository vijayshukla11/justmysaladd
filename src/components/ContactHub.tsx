import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Phone, MessageSquare, MapPin, Instagram, Mail, 
  ArrowRight, CheckCircle2, ChevronRight, Clock, 
  Settings, Send, FileText, Globe, Utensils, Award, ShieldCheck, X, Upload
} from 'lucide-react';
import { db, storage } from '../lib/firebase';
import { collection, doc, setDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { CMSConfig } from '../data';

// Firestore error handler conforming to strict intermediate requirements
enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
  };
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {},
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

interface ContactHubProps {
  cmsConfig: CMSConfig;
  onOpenAdmin: () => void;
}

// 4 explicit premium locations requested
interface SaladLocation {
  id: string;
  name: string;
  subLocation: string;
  availability: string;
  freshBadge: string;
  lat: number;
  lng: number;
}

const SPECIFIED_LOCATIONS: SaladLocation[] = [
  {
    id: 'urmi-estate',
    name: 'Urmi Estate – Lower Parel',
    subLocation: 'Lower Parel West, Corporate Hub, Mumbai',
    availability: 'Open 8:00 AM - 10:00 PM',
    freshBadge: 'Fresh Daily Deliveries',
    lat: 18.9954,
    lng: 72.8282
  },
  {
    id: 'airport-t1',
    name: 'Mumbai Airport Terminal 1',
    subLocation: 'Domestic Departures, Santacruz, Mumbai',
    availability: 'Open 24/7',
    freshBadge: 'Fresh Airside Prep',
    lat: 19.0984,
    lng: 72.8554
  },
  {
    id: 'airport-t2-g42',
    name: 'Mumbai Airport Terminal 2 – Gate 42',
    subLocation: 'International Departures Security Area, Sahar',
    availability: 'Open 24/7',
    freshBadge: 'Gourmet Grab & Go',
    lat: 19.0886,
    lng: 72.8682
  },
  {
    id: 'airport-t2-g52',
    name: 'Mumbai Airport Terminal 2 – Gate 52',
    subLocation: 'Departures Level, Airside, Sahar',
    availability: 'Open 24/7',
    freshBadge: 'Artisanal Salad Assembly',
    lat: 19.0898,
    lng: 72.8695
  }
];

export default function ContactHub({ cmsConfig, onOpenAdmin }: ContactHubProps) {
  // Navigation scrolling helpers
  const contactFormRef = useRef<HTMLDivElement>(null);
  const locationsRef = useRef<HTMLDivElement>(null);

  // States
  const [selectedInquiryType, setSelectedInquiryType] = useState('General Inquiry');
  const [formData, setFormData] = useState({
    name: '',
    mobile: '',
    email: '',
    message: ''
  });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState('');
  
  // Submit state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Active Map coordinate tracking
  const [activeLocCoords, setActiveLocCoords] = useState<SaladLocation>(SPECIFIED_LOCATIONS[0]);

  const handleScrollTo = (ref: React.RefObject<HTMLDivElement | null>) => {
    if (ref.current) {
      ref.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError('');
    const files = e.target.files;
    if (files && files.length > 0) {
      const file = files[0];
      const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
      const maxSizeBytes = 10 * 1024 * 1024; // 10MB

      if (!allowedTypes.includes(file.type)) {
        setFileError('Invalid file format. Only JPG, PNG, WEBP, and PDF files are allowed.');
        return;
      }

      if (file.size > maxSizeBytes) {
        setFileError('File size exceeds the 10 MB limit.');
        return;
      }

      setSelectedFile(file);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    
    // Strict validations
    if (!formData.name.trim()) {
      setErrorMessage('Full Name is required.');
      return;
    }
    if (!formData.mobile.trim()) {
      setErrorMessage('Mobile Number is required.');
      return;
    }
    if (!/^\+?[0-9\s-]{10,14}$/.test(formData.mobile.trim())) {
      setErrorMessage('Please enter a valid 10-14 digit mobile number.');
      return;
    }
    if (!formData.message.trim()) {
      setErrorMessage('Please write your message.');
      return;
    }

    setIsSubmitting(true);

    try {
      let uploadedImageUrl = '';

      // Upload image/doc to Firebase Storage if supplied
      if (selectedFile) {
        try {
          const fileRef = ref(storage, `submissions/${Date.now()}_${selectedFile.name}`);
          const snapshot = await uploadBytes(fileRef, selectedFile);
          uploadedImageUrl = await getDownloadURL(snapshot.ref);
        } catch (storageErr) {
          console.warn('Storage upload failed, saving form data anyways:', storageErr);
          // Allow fallback message or save local preview reference if needed
        }
      }

      const submissionId = `sub_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      
      // Strict Firestore collection schema requirements mapping
      const finalDoc = {
        submission_id: submissionId,
        created_at: new Date().toISOString(),
        name: formData.name.trim(),
        mobile: formData.mobile.trim(),
        email: formData.email.trim() || '',
        message: `${selectedInquiryType}: ${formData.message.trim()}`,
        image_url: uploadedImageUrl,
        status: 'Pending',
        source: 'Website Contact Hub'
      };

      // Direct write to custom Firestore collection 'contact_submissions'
      await setDoc(doc(db, 'contact_submissions', submissionId), finalDoc);

      // Back-sync with the developer server's local SQL leads router to populate the default dashboard stats seamlessly
      try {
        await fetch('/api/leads', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: finalDoc.name,
            phone: finalDoc.mobile,
            email: finalDoc.email || 'no-email@justmysalad.com',
            company: 'Offline Store Visitor',
            location: 'Mumbai Hub',
            inquiry_type: selectedInquiryType,
            message: finalDoc.message,
            source: finalDoc.source
          })
        });
      } catch (errSync) {
        console.warn('Silent local sql synchronized fallback bypassed. Direct Firebase writes validated successfully!');
      }

      setSubmitSuccess(true);
      // Reset form variables
      setFormData({ name: '', mobile: '', email: '', message: '' });
      setSelectedFile(null);
    } catch (dbErr) {
      handleFirestoreError(dbErr, OperationType.WRITE, 'contact_submissions');
      setErrorMessage('Database synchronization failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const mapIframeUrl = `https://www.google.com/maps/embed/v1/place?key=${
    // Pull active map platform key or use secure demo coordinates map iframe dynamically
    (import.meta as any).env.VITE_MAPS_API_KEY || 'AIzaSyBjEdZ-z3mRk_xEnC60icj82blmpMSJqHs'
  }&q=${encodeURIComponent(activeLocCoords.name + ' Mumbai')}`;

  // Brand static links
  const brandDetails = {
    website: 'https://www.justmysalad.com',
    email: 'mailto:Contact@justmysalad.com',
    instagram: 'https://www.instagram.com/justmysalad.co/?hl=en',
    zomato: 'https://www.zomato.com/mumbai/just-my-salad-malad-west',
    whatsapp: 'https://wa.me/919820012345?text=Hi%20Just%20My%20Salad!%2520Interested%2520in%2520ordering%2520nutritious%2520meals.',
    phone: 'tel:+919820012345'
  };

  return (
    <div className="relative min-h-screen bg-white pb-12 overflow-hidden select-none font-sans">
      
      {/* Dynamic Background Organic Gradients */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden select-none z-0">
        <div className="absolute top-[5%] left-[-10%] w-[350px] h-[350px] rounded-full bg-emerald-50/70 blur-[100px]" />
        <div className="absolute top-[40%] right-[-5%] w-[400px] h-[400px] rounded-full bg-green-50/60 blur-[110px]" />
      </div>

      {/* FIXED FLOATING ACTION BUTTONS */}
      {/* Bottom Right - WhatsApp button */}
      <motion.a
        href={brandDetails.whatsapp}
        target="_blank"
        rel="noopener noreferrer"
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.95 }}
        className="fixed bottom-6 right-6 z-40 cursor-pointer"
        title="WhatsApp Us"
      >
        <img 
          src="https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSdq6MUiUVT30d01cGJ-kWp-92pZCsU0Q3y9w&s"
          alt="WhatsApp Us"
          referrerPolicy="no-referrer"
          className="w-14 h-14 rounded-full object-cover shadow-[0_8px_30px_rgba(0,0,0,0.15)] border border-slate-100"
        />
      </motion.a>

      {/* NAVIGATION HEADER BAR */}
      <header className="relative z-30 w-full max-w-5xl mx-auto px-4 pt-5">
        <div className="flex items-center justify-between bg-white/85 backdrop-blur-md border border-slate-100 px-6 py-3.5 rounded-2xl shadow-[0_2px_15px_rgba(0,0,0,0.02)]">
          <a href="http://justmysalad.com/#" className="flex items-center gap-2 cursor-pointer group">
            <img 
              src="https://justmysalad.com/logo.png" 
              alt="Just My Salad Logo" 
              onError={(e) => {
                // Return emoji if source fails temporarily in localhost/sandboxes
                e.currentTarget.style.display = 'none';
                if(e.currentTarget.parentElement) {
                  const fallbackSpan = document.createElement('span');
                  fallbackSpan.className = 'text-2xl';
                  fallbackSpan.innerText = '🥗';
                  e.currentTarget.parentElement.prepend(fallbackSpan);
                }
              }}
              className="h-9 w-auto object-contain" 
            />
            <span className="text-lg font-bold tracking-tight text-slate-800 font-poppins group-hover:text-[#138A3D] transition-colors">
              Just My Salad
            </span>
          </a>

          {/* Setup core system admin access gateway */}
          <button 
            onClick={onOpenAdmin}
            className="flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-[#138A3D] transition-colors cursor-pointer bg-slate-50 hover:bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-100"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Admin Gateway</span>
          </button>
        </div>
      </header>

      {/* MAIN CONTAINER */}
      <main className="relative z-10 w-full max-w-5xl mx-auto px-4 mt-6 leading-relaxed">
        
        {/* HERO SECTION */}
        <section className="text-center py-10 md:py-16 flex flex-col items-center">
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-4 inline-flex items-center gap-1.5 px-3 py-1 text-[10px] uppercase font-bold tracking-widest text-[#138A3D] bg-emerald-50 rounded-full border border-emerald-100"
          >
            <span>✨</span>
            <span>Mumbai's Finest Healthy Meals</span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-4xl md:text-5xl font-extrabold font-playfair tracking-tight text-slate-900 leading-[1.12] whitespace-pre-line"
          >
            Fresh Food.
            Healthy Living.
            Just My Salad.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="text-slate-500 text-sm md:text-base mt-4 max-w-xl font-medium"
          >
            Healthy meals, fresh ingredients, and convenient access across Mumbai's premium locations.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="flex flex-wrap items-center justify-center gap-3 mt-8 w-full"
          >
            <button
              onClick={() => handleScrollTo(contactFormRef)}
              className="px-6 py-3 bg-[#138A3D] hover:bg-emerald-700 text-white font-semibold text-xs uppercase tracking-wider rounded-xl transition-all shadow-[0_4px_14px_rgba(19,138,61,0.2)] hover:shadow-[0_6px_20px_rgba(19,138,61,0.25)] hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
            >
              Contact Us
            </button>
            <a
              href={brandDetails.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="px-6 py-3 bg-[#0A3D91] hover:bg-blue-800 text-white font-semibold text-xs uppercase tracking-wider rounded-xl transition-all shadow-[0_4px_14px_rgba(10,61,145,0.15)] hover:shadow-[0_6px_20px_rgba(10,61,145,0.25)] hover:-translate-y-0.5 active:translate-y-0 cursor-pointer flex items-center gap-1.5"
            >
              <MessageSquare className="w-3.5 h-3.5 fill-current" />
              <span>WhatsApp Us</span>
            </a>
            <button
              onClick={() => handleScrollTo(locationsRef)}
              className="px-6 py-3 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-xs uppercase tracking-wider rounded-xl transition-all hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
            >
              Find Locations
            </button>
          </motion.div>

          {/* Subtle salad imagery and premium visual vector details */}
          <div className="mt-12 w-full max-w-2xl rounded-2xl overflow-hidden border border-slate-100 shadow-[0_15px_35px_rgba(0,0,0,0.03)] relative">
            <img 
              src="https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&q=80&w=1200" 
              alt="Premium Salad Greens" 
              className="w-full h-48 md:h-64 object-cover object-center filter saturate-[1.1] brightness-[0.98]"
            />
            {/* Visual overlay tag */}
            <div className="absolute bottom-4 left-4 bg-white/95 backdrop-blur-sm border border-emerald-100 px-3 py-1.5 rounded-xl flex items-center gap-1.5">
              <span className="text-emerald-700 font-bold text-xs uppercase tracking-wider font-poppins">Local Produce Deliveries Daily</span>
            </div>
          </div>
        </section>

        {/* QUICK ACTION SECTION */}
        <section className="py-10 border-t border-slate-50">
          <div className="text-center mb-8">
            <h2 className="text-xl font-bold text-slate-800 tracking-tight uppercase tracking-wider">Quick Actions</h2>
            <p className="text-xs text-slate-400 mt-1">Tap a card to instantly connect or find healthy salads near you</p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {/* WhatsApp */}
            <motion.a 
              href={brandDetails.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="p-4 bg-emerald-50/50 hover:bg-emerald-50 border border-emerald-100/50 rounded-2xl flex flex-col items-center justify-center text-center transition-all cursor-pointer group"
            >
              <span className="text-2xl mb-2 group-hover:scale-110 transition-transform">📱</span>
              <span className="text-xs font-bold text-[#138A3D]">WhatsApp Us</span>
            </motion.a>

            {/* Call */}
            <motion.a 
              href={brandDetails.phone}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="p-4 bg-slate-50 hover:bg-slate-100 border border-slate-200/50 rounded-2xl flex flex-col items-center justify-center text-center transition-all cursor-pointer group"
            >
              <span className="text-2xl mb-2 group-hover:scale-110 transition-transform">📞</span>
              <span className="text-xs font-bold text-slate-700">Call Us</span>
            </motion.a>

            {/* Locations */}
            <motion.button 
              onClick={() => handleScrollTo(locationsRef)}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="p-4 bg-emerald-50/30 hover:bg-emerald-50 border border-emerald-100/40 rounded-2xl flex flex-col items-center justify-center text-center transition-all cursor-pointer group"
            >
              <span className="text-2xl mb-2 group-hover:scale-110 transition-transform">📍</span>
              <span className="text-xs font-bold text-emerald-800">Our Locations</span>
            </motion.button>

            {/* Instagram */}
            <motion.a 
              href={brandDetails.instagram}
              target="_blank"
              rel="noopener noreferrer"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="p-4 bg-rose-50/20 hover:bg-rose-50/60 border border-rose-100/30 rounded-2xl flex flex-col items-center justify-center text-center transition-all cursor-pointer group"
            >
              <span className="text-2xl mb-2 group-hover:scale-110 transition-transform">📸</span>
              <span className="text-xs font-bold text-rose-700">Instagram</span>
            </motion.a>

            {/* Zomato */}
            <motion.a 
              href={brandDetails.zomato}
              target="_blank"
              rel="noopener noreferrer"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="p-4 bg-red-50/20 hover:bg-red-50/60 border border-red-100/30 rounded-2xl flex flex-col items-center justify-center text-center transition-all cursor-pointer group"
            >
              <span className="text-2xl mb-2 group-hover:scale-110 transition-transform">🍴</span>
              <span className="text-xs font-bold text-red-700">Order on Zomato</span>
            </motion.a>

            {/* Visit Website */}
            <motion.a 
              href={brandDetails.website}
              target="_blank"
              rel="noopener noreferrer"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="p-4 bg-blue-50/20 hover:bg-blue-50 border border-blue-100/30 rounded-2xl flex flex-col items-center justify-center text-center transition-all cursor-pointer group"
            >
              <span className="text-2xl mb-2 group-hover:scale-110 transition-transform">🌐</span>
              <span className="text-xs font-bold text-blue-700">Visit Website</span>
            </motion.a>

            {/* Franchise Inquiry */}
            <motion.button 
              onClick={() => {
                setSelectedInquiryType('Franchise Opportunities');
                handleScrollTo(contactFormRef);
              }}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="p-4 bg-[#0A3D91]/5 hover:bg-[#0A3D91]/10 border border-[#0A3D91]/10 rounded-2xl flex flex-col items-center justify-center text-center transition-all cursor-pointer group"
            >
              <span className="text-2xl mb-2 group-hover:scale-110 transition-transform">💼</span>
              <span className="text-xs font-bold text-[#0A3D91]">Franchise Inquiry</span>
            </motion.button>

            {/* Contact Us */}
            <motion.button 
              onClick={() => handleScrollTo(contactFormRef)}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="p-4 bg-slate-50 hover:bg-slate-100 border border-slate-200/50 rounded-2xl flex flex-col items-center justify-center text-center transition-all cursor-pointer group"
            >
              <span className="text-2xl mb-2 group-hover:scale-110 transition-transform">✉</span>
              <span className="text-xs font-bold text-slate-600">Contact Us</span>
            </motion.button>
          </div>
        </section>

        {/* ABOUT JUST MY SALAD */}
        <section className="py-10 border-t border-slate-100 flex justify-center">
          <div className="bg-emerald-50/40 p-6 rounded-3xl border border-emerald-100/50 max-w-xl text-center md:px-8">
            <span className="text-xl mb-2 block">🌿</span>
            <p className="text-slate-700 text-sm italic font-medium leading-relaxed font-playfair">
              "Just My Salad is focused on making healthy eating simple, accessible, and enjoyable through fresh ingredients, nutritious meals, and convenient locations across Mumbai."
            </p>
          </div>
        </section>

        {/* OUR LOCATIONS */}
        <section ref={locationsRef} className="py-12 border-t border-slate-100 scroll-mt-6">
          <div className="text-center mb-8">
            <h2 className="text-2xl font-bold text-slate-950 font-playfair tracking-tight">Our Locations</h2>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              Nutritious salad bowls ready for busy airport flyers and Lower Parel corporate professionals.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {SPECIFIED_LOCATIONS.map((loc) => (
              <div 
                key={loc.id}
                onClick={() => setActiveLocCoords(loc)}
                className={`p-5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between ${
                  activeLocCoords.id === loc.id
                    ? 'border-[#138A3D] bg-emerald-50/10 shadow-[0_4px_15px_rgba(19,138,61,0.04)]'
                    : 'border-slate-100 hover:border-slate-300 bg-white'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-bold text-[#138A3D] bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-100 select-none">
                      {loc.freshBadge}
                    </span>
                    <span className="text-[10px] uppercase font-bold text-slate-400 select-none tracking-wider">
                      {loc.availability}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-800 font-poppins">{loc.name}</h3>
                  <p className="text-slate-500 text-xs mt-1.5">{loc.subLocation}</p>
                </div>
                
                <div className="mt-4 pt-3 border-t border-slate-50 flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[#138A3D] flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> Open Daily For Delivery & Dine
                  </span>
                  <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                    {activeLocCoords.id === loc.id ? '★ Selected' : 'Select Outlet'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* SOCIAL MEDIA SECTION */}
        <section className="py-10 border-t border-slate-100">
          <div className="text-center mb-8">
            <h2 className="text-xl font-bold text-slate-900 font-playfair tracking-tight">
              Connect With Just My Salad
            </h2>
            <p className="text-xs text-slate-500 mt-1">Join our thriving gourmet salad wellness movement across Mumbai</p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4">
            {/* Instagram Link card */}
            <a 
              href={brandDetails.instagram} 
              target="_blank" 
              rel="noopener noreferrer" 
              className="flex items-center gap-2 bg-pink-50/40 hover:bg-pink-50 border border-pink-100/30 px-5 py-3 rounded-xl transition-all hover:scale-105"
            >
              <Instagram className="w-4 h-4 text-rose-600" />
              <span className="text-xs font-semibold text-rose-800">Instagram Feed</span>
            </a>

            {/* Zomato Link Card */}
            <a 
              href={brandDetails.zomato} 
              target="_blank" 
              rel="noopener noreferrer" 
              className="flex items-center gap-2 bg-red-50/40 hover:bg-red-50 border border-red-100/30 px-5 py-3 rounded-xl transition-all hover:scale-105"
            >
              <Utensils className="w-4 h-4 text-red-600" />
              <span className="text-xs font-semibold text-red-800">Order Zomato</span>
            </a>

            {/* Phone */}
            <a 
              href={brandDetails.phone} 
              className="flex items-center gap-2 bg-blue-50/40 hover:bg-blue-50 border border-blue-100/30 px-5 py-3 rounded-xl transition-all hover:scale-105"
            >
              <Phone className="w-4 h-4 text-blue-600" />
              <span className="text-xs font-semibold text-blue-800">Hotline Desk</span>
            </a>

            {/* Email */}
            <a 
              href={brandDetails.email} 
              className="flex items-center gap-2 bg-purple-50/40 hover:bg-purple-50 border border-purple-100/30 px-5 py-3 rounded-xl transition-all hover:scale-105"
            >
              <Mail className="w-4 h-4 text-purple-600" />
              <span className="text-xs font-semibold text-purple-800">Contact Email</span>
            </a>

            {/* Web */}
            <a 
              href={brandDetails.website} 
              target="_blank" 
              rel="noopener noreferrer" 
              className="flex items-center gap-2 bg-emerald-50/40 hover:bg-emerald-50 border border-emerald-100/30 px-5 py-3 rounded-xl transition-all hover:scale-105"
            >
              <Globe className="w-4 h-4 text-emerald-600" />
              <span className="text-xs font-semibold text-emerald-800">Main Website</span>
            </a>
          </div>
        </section>

        {/* CONTACT US SECTION */}
        <section ref={contactFormRef} className="py-12 border-t border-slate-100 scroll-mt-6">
          <div className="bg-slate-50 p-6 md:p-10 rounded-[2.5rem] border border-slate-200/50 shadow-sm">
            <div className="max-w-xl mx-auto text-center mb-8">
              <span className="text-2xl">📬</span>
              <h2 className="text-2xl md:text-3xl font-bold font-playfair text-slate-900 mt-2">Get In Touch</h2>
              <p className="text-slate-500 text-xs sm:text-sm mt-1.5 leading-relaxed">
                Questions, feedback, complaints, partnership opportunities, or franchise inquiries — we'd love to hear from you.
              </p>
            </div>

            {submitSuccess ? (
              <motion.div 
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                className="max-w-md mx-auto p-8 rounded-2xl bg-white border border-emerald-100 text-center shadow-md select-none"
              >
                <div className="inline-flex items-center justify-center w-12 h-12 bg-emerald-100 text-emerald-850 rounded-full font-bold text-xl mb-4">
                  ✓
                </div>
                <h3 className="text-lg font-bold text-slate-800 font-poppins">Message Sent Successfully!</h3>
                <p className="text-slate-500 text-xs mt-3 leading-relaxed">
                  Thank you for writing. Our customer happiness associates will review your submissions and respond in 1-4 business hours.
                </p>
                <button
                  onClick={() => setSubmitSuccess(false)}
                  className="mt-6 text-xs text-[#138A3D] font-bold underline cursor-pointer hover:text-emerald-700 font-mono"
                >
                  Submit Another Inquiry
                </button>
              </motion.div>
            ) : (
              <form onSubmit={handleSendMessage} className="max-w-lg mx-auto space-y-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 select-none">
                    Select Submission Department *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {['General Inquiry', 'Feedback/Complaints', 'Business Request', 'Franchise Opportunities'].map((typeOption) => (
                      <button
                        key={typeOption}
                        type="button"
                        onClick={() => setSelectedInquiryType(typeOption)}
                        className={`text-left p-3 rounded-xl border text-xs font-semibold transition-all ${
                          selectedInquiryType === typeOption
                            ? 'border-[#138A3D] bg-emerald-50/40 text-emerald-800'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {typeOption}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Anjali Desai"
                      value={formData.name}
                      onChange={e => setFormData({ ...formData, name: e.target.value })}
                      className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5">
                      Mobile Number *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. +91 98200 12345"
                      value={formData.mobile}
                      onChange={e => setFormData({ ...formData, mobile: e.target.value })}
                      className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5">
                    Email Address (Optional)
                  </label>
                  <input
                    type="email"
                    placeholder="e.g. anjali.desai@gmail.com"
                    value={formData.email}
                    onChange={e => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5">
                    Write To Us *
                  </label>
                  <textarea
                    required
                    rows={4}
                    placeholder="Type your feedback, question, or franchise business proposal details here..."
                    value={formData.message}
                    onChange={e => setFormData({ ...formData, message: e.target.value })}
                    className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                {/* UPLOAD screenshot, feedback image or documents card matching guidelines */}
                <div className="p-4 bg-white rounded-xl border border-slate-200/60 shadow-sm relative">
                  <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">
                    Upload Screenshot/Feedback Image (Optional)
                  </span>
                  
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 cursor-pointer bg-slate-50 hover:bg-slate-100 border border-slate-200 px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 transition-colors">
                      <Upload className="w-4 h-4 text-slate-400" />
                      <span>Select Document</span>
                      <input 
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,.pdf"
                        onChange={handleFileChange}
                        className="hidden" 
                      />
                    </label>

                    <div className="flex-1 truncate">
                      {selectedFile ? (
                        <div className="text-xs text-slate-600 font-semibold truncate flex items-center justify-between border border-slate-100 p-1.5 rounded bg-slate-50">
                          <span className="truncate">{selectedFile.name} ({(selectedFile.size / (1024 * 1024)).toFixed(2)} MB)</span>
                          <button 
                            type="button" 
                            onClick={() => setSelectedFile(null)}
                            className="text-stone-400 hover:text-stone-600 ml-2"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-400 font-medium">No file selected. Supports JPG, PNG, WEBP, PDF (max 10MB)</span>
                      )}
                    </div>
                  </div>

                  {fileError && (
                    <p className="text-[11px] text-rose-600 font-semibold mt-1.5">{fileError}</p>
                  )}
                </div>

                {errorMessage && (
                  <div className="p-3 bg-rose-50 text-rose-600 rounded-xl text-xs font-semibold border border-rose-100 flex items-center gap-2">
                    <X className="w-4 h-4 shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full bg-[#138A3D] hover:bg-emerald-700 text-white py-3 px-4 rounded-xl font-bold text-xs uppercase tracking-wider transition-all shadow-[0_4px_14px_rgba(19,138,61,0.2)] hover:shadow-[0_6px_20px_rgba(19,138,61,0.25)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75"
                  >
                    {isSubmitting ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        <span>Sending Document...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        <span>Send Message</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>

      </main>

      {/* FOOTER */}
      <footer className="relative z-30 border-t border-slate-100 mt-16 pt-10 pb-6 bg-slate-50/50">
        <div className="max-w-5xl mx-auto px-4 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div>
            <div className="flex items-center gap-2 group mb-3">
              <img 
                src="https://justmysalad.com/logo.png" 
                alt="Just My Salad Logo" 
                className="h-7 w-auto" 
              />
              <span className="font-bold text-base text-slate-800 font-poppins">Just My Salad</span>
            </div>
            <p className="text-xs text-slate-450 leading-relaxed font-medium">
              Authentic healthy ingredients, salads, wraps and custom dressings, prepared daily with absolute hygiene.
            </p>
          </div>

          <div>
            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">Quick Navigation</h4>
            <div className="flex flex-col gap-2">
              <a href="https://www.justmysalad.com" target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-slate-600 hover:text-[#138A3D] transition-colors">
                Website
              </a>
              <a href={brandDetails.instagram} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-slate-600 hover:text-[#138A3D] transition-colors">
                Instagram
              </a>
              <a href={brandDetails.zomato} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-slate-600 hover:text-[#138A3D] transition-colors">
                Zomato Order Link
              </a>
              <a href={brandDetails.email} className="text-xs font-semibold text-slate-600 hover:text-[#138A3D] transition-colors">
                Support Email Address
              </a>
            </div>
          </div>

          <div>
            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">Corporate Headquarters</h4>
            <p className="text-xs text-slate-500 font-medium">
              Urmi Estate, Lower Parel West,<br />
              Lower Parel, Mumbai, Maharashtra 400013<br />
              India
            </p>
          </div>
        </div>

        <div className="max-w-5xl mx-auto px-4 mt-8 pt-6 border-t border-slate-100/60 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-[11px] text-slate-400 font-semibold">
            © 2026 Just My Salad. All rights reserved.
          </p>
          <p className="text-[11px] text-slate-400 font-mono">
            Powered by <span className="text-[#138A3D] font-bold">JMS One Root</span>
          </p>
        </div>
      </footer>

    </div>
  );
}
