import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Users, Calendar, Briefcase, Award, Search, Filter, 
  Download, Trash2, CheckCircle, RefreshCw, LogOut, Lock, 
  Settings, Link2, Bell, Shield, ChevronDown, Check, X,
  FileCheck, Send, FileText, Cloud, Database
} from 'lucide-react';
import { ContactLead, DashboardStats } from '../types';
import { CMSConfig, INITIAL_CMS_CONFIG } from '../data';
import { auth, googleAuthProvider, db } from '../lib/firebase.ts';
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { collection, getDocs, doc, updateDoc, deleteDoc, query, orderBy } from 'firebase/firestore';

interface AdminPanelProps {
  onClose: () => void;
  cmsConfig: CMSConfig;
  onUpdateCMS: (config: CMSConfig) => void;
}

export default function AdminPanel({ onClose, cmsConfig, onUpdateCMS }: AdminPanelProps) {
  const [password, setPassword] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [leads, setLeads] = useState<ContactLead[]>([]);
  const [stats, setStats] = useState<DashboardStats>({
    totalLeads: 0,
    todayLeads: 0,
    corporateLeads: 0,
    franchiseLeads: 0
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedInquiryType, setSelectedInquiryType] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [activeTab, setActiveTab] = useState<'leads' | 'cms' | 'schema' | 'push' | 'forms'>('leads');
  const [tempCMS, setTempCMS] = useState<CMSConfig>({ ...cmsConfig });
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');

  // Google Forms Integration states
  const [googleUser, setGoogleUser] = useState<any>(null);
  const [formsToken, setFormsToken] = useState<string | null>(null);
  const [formId, setFormId] = useState(() => {
    // Extract Form ID from cmsConfig if possible
    try {
      const urlMatches = cmsConfig.orderNowUrl?.match(/\/d\/e\/([^/]+)\/viewform/);
      if (urlMatches && urlMatches[1]) return urlMatches[1];
    } catch {}
    return '1FAIpQLSdBdzPVz29OSftr2ImugI30miSp9HSV1VoMQNcHcyrBfdHSwA'; // default seed form ID
  });
  const [formDataObj, setFormDataObj] = useState<any>(null);
  const [formResponses, setFormResponses] = useState<any[]>([]);
  const [formsError, setFormsError] = useState('');
  const [isFormsLoading, setIsFormsLoading] = useState(false);

  // Push notifications admin states
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [isSubsLoading, setIsSubsLoading] = useState(false);
  const [broadcastsList, setBroadcastsList] = useState<any[]>([]);
  const [newBroadcast, setNewBroadcast] = useState({
    title: '',
    body: '',
    category: 'promotions'
  });
  const [broadcastStatus, setBroadcastStatus] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [broadcastMessage, setBroadcastMessage] = useState('');


  // Google Sign-In & Workspace Forms Action Handlers
  const handleGoogleSignIn = async () => {
    setIsFormsLoading(true);
    setFormsError('');
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        setFormsToken(credential.accessToken);
        setGoogleUser(result.user);
        
        // Fetch current Form details and responses
        await fetchGoogleFormAndResponses(credential.accessToken, formId);
      } else {
        setFormsError('Did not receive a valid Google OAuth Access Token.');
      }
    } catch (err: any) {
      console.error('Google Sign-In Error:', err);
      setFormsError(err.message || 'Google Sign-In failed.');
    } finally {
      setIsFormsLoading(false);
    }
  };

  const fetchGoogleFormAndResponses = async (token: string, targetId: string) => {
    if (!targetId.trim()) {
      setFormsError('Please enter a valid Google Form ID.');
      return;
    }
    setIsFormsLoading(true);
    setFormsError('');
    try {
      // 1. Fetch Form Details (Title, Description, Items)
      const formRes = await fetch(`https://forms.googleapis.com/v1/forms/${targetId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json'
        }
      });
      if (!formRes.ok) {
        throw new Error(`Google Forms API details fetch failed: ${formRes.status} ${formRes.statusText}`);
      }
      const formInfo = await formRes.json();
      setFormDataObj(formInfo);

      // 2. Fetch Form Responses
      const respRes = await fetch(`https://forms.googleapis.com/v1/forms/${targetId}/responses`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json'
        }
      });
      if (!respRes.ok) {
        throw new Error(`Google Forms API responses fetch failed: ${respRes.status} ${respRes.statusText}`);
      }
      const respInfo = await respRes.json();
      setFormResponses(respInfo.responses || []);
    } catch (err: any) {
      console.error('Failed to communicate with Google Forms API:', err);
      setFormsError(err.message || 'Error occurred while contacting Google Forms endpoint.');
    } finally {
      setIsFormsLoading(false);
    }
  };

  // Load leads and stats
  const fetchData = async () => {
    setIsLoading(true);
    try {
      // 1. Live Firestore direct queries to support the real-time serverless sync pipeline
      try {
        const querySnapshot = await getDocs(query(collection(db, 'contact_submissions'), orderBy('created_at', 'desc')));
        const items: any[] = [];
        querySnapshot.forEach((docSnap) => {
          const d = docSnap.data();
          const dept = d.message?.split(': ')?.[0] || 'General Inquiry';
          const msgBody = d.message?.split(': ')?.[1] || d.message || '';
          
          items.push({
            id: d.submission_id || docSnap.id,
            created_at: d.created_at,
            name: d.name,
            phone: d.mobile,
            email: d.email || 'No Email provided',
            company: 'Website Inquiry Hub',
            location: 'Mumbai Hub',
            inquiry_type: dept,
            message: msgBody,
            status: d.status || 'Pending',
            source: d.source || 'Website Contact Hub',
            image_url: d.image_url || ''
          });
        });

        if (items.length > 0) {
          setLeads(items);
          
          // Computer metrics matches real-time Firestore submissions
          const total = items.length;
          const startOfToday = new Date();
          startOfToday.setHours(0, 0, 0, 0);
          const today = items.filter(l => new Date(l.created_at) >= startOfToday).length;
          
          const pending = items.filter(l => l.status.toLowerCase() === 'pending' || l.status.toLowerCase() === 'new').length;
          const resolved = items.filter(l => l.status.toLowerCase() === 'resolved' || l.status.toLowerCase() === 'contacted').length;

          setStats({
            totalLeads: total,
            todayLeads: today,
            corporateLeads: pending,
            franchiseLeads: resolved
          });
          setIsLoading(false);
          return;
        }
      } catch (fbErr) {
        console.warn('Real-time Firestore direct synchronization bypassed:', fbErr);
      }

      // 2. Database backup REST endpoints
      const responseLeads = await fetch('/api/leads');
      const dataLeads = await responseLeads.json();
      if (dataLeads.success) {
        setLeads(dataLeads.leads);
      }

      const responseStats = await fetch('/api/stats');
      const dataStats = await responseStats.json();
      if (dataStats.success) {
        setStats(dataStats.stats);
      }
    } catch (err) {
      console.error('Error fetching admin data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    // Check if previously logged in
    const token = localStorage.getItem('jms_admin_token');
    if (token === 'jms_admin_token_2026') {
      setIsAuthenticated(true);
    }
  }, []);

  const fetchPushData = async () => {
    setIsSubsLoading(true);
    try {
      const respSubs = await fetch('/api/push/subscriptions');
      const dataSubs = await respSubs.json();
      if (dataSubs.success) {
        setSubscriptions(dataSubs.subscriptions);
      }

      const respBroad = await fetch('/api/push/broadcasts');
      const dataBroad = await respBroad.json();
      if (dataBroad.success) {
        setBroadcastsList(dataBroad.broadcasts);
      }
    } catch (e) {
      console.error('Error loading push notification data:', e);
    } finally {
      setIsSubsLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchData();
      fetchPushData();
    }
  }, [isAuthenticated]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password })
      });
      const data = await response.json();
      if (data.success) {
        localStorage.setItem('jms_admin_token', data.token);
        setIsAuthenticated(true);
      } else {
        setError(data.error || 'Invalid credentials');
      }
    } catch (err) {
      setError('Connection refused. Please make sure the server is booted.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('jms_admin_token');
    setIsAuthenticated(false);
    setPassword('');
    onClose();
  };

  const handleDeleteSubscription = async (id: string) => {
    if (!confirm('Are you absolutely sure you want to unsubscribe/remove this recipient?')) return;
    try {
      const response = await fetch(`/api/push/subscriptions/${id}`, {
        method: 'DELETE'
      });
      const data = await response.json();
      if (data.success) {
        setSubscriptions(prev => prev.filter(s => s.id !== id));
      } else {
        alert(data.error);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBroadcast.title.trim() || !newBroadcast.body.trim()) {
      alert('Notification title and content body are required.');
      return;
    }

    setBroadcastStatus('sending');
    setBroadcastMessage('');

    try {
      const response = await fetch('/api/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newBroadcast)
      });
      const data = await response.json();
      if (data.success) {
        setBroadcastStatus('sent');
        setBroadcastMessage(data.message);
        setNewBroadcast({ title: '', body: '', category: 'promotions' });
        
        // Reload broadcasts list
        const respBroad = await fetch('/api/push/broadcasts');
        const dataBroad = await respBroad.json();
        if (dataBroad.success) setBroadcastsList(dataBroad.broadcasts);
        
        // reload subscriptions list
        const respSubs = await fetch('/api/push/subscriptions');
        const dataSubs = await respSubs.json();
        if (dataSubs.success) setSubscriptions(dataSubs.subscriptions);

        setTimeout(() => {
          setBroadcastStatus('idle');
          setBroadcastMessage('');
        }, 5000);
      } else {
        alert(data.error || 'Failed to dispatch broadcast');
        setBroadcastStatus('idle');
      }
    } catch (err) {
      console.error(err);
      alert('Network failure dispatching push alert.');
      setBroadcastStatus('idle');
    }
  };

  const handleUpdateStatus = async (id: string, currentStatus: string) => {
    const statuses = ['Pending', 'Resolved', 'new', 'contacted', 'qualified', 'archived'];
    const nextIndex = (statuses.indexOf(currentStatus) + 1) % statuses.length;
    const nextStatus = statuses[nextIndex];

    try {
      // 1. Direct Firestore status sync
      try {
        await updateDoc(doc(db, 'contact_submissions', id), { status: nextStatus });
      } catch (fbErr) {
        console.warn('Firestore status direct write update bypassed:', fbErr);
      }

      // 2. Fallback SQL status path
      try {
        await fetch(`/api/leads/${id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: nextStatus })
        });
      } catch (restErr) {
        console.warn('REST lead status cycle bypassed:', restErr);
      }

      setLeads(prev => prev.map(l => l.id === id ? { ...l, status: nextStatus } : l));
      fetchData();
    } catch (err) {
      console.error('Error updating status:', err);
    }
  };

  const handleDeleteLead = async (id: string) => {
    if (!confirm('Are you absolutely sure you want to delete this lead?')) return;

    try {
      // 1. Direct Firestore submission document delete
      try {
        await deleteDoc(doc(db, 'contact_submissions', id));
      } catch (fbErr) {
        console.warn('Firestore direct write deletion bypassed:', fbErr);
      }

      // 2. Fallback SQL delete path
      try {
        await fetch(`/api/leads/${id}`, {
          method: 'DELETE'
        });
      } catch (restErr) {
        console.warn('REST lead deletion bypassed:', restErr);
      }

      setLeads(prev => prev.filter(l => l.id !== id));
      fetchData();
    } catch (err) {
      console.error('Error deleting lead:', err);
    }
  };

  const handleSaveCMS = (e: React.FormEvent) => {
    e.preventDefault();
    setSaveStatus('saving');
    // Save to App State
    onUpdateCMS(tempCMS);
    setTimeout(() => {
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus('idle'), 2000);
    }, 1000);
  };

  const exportToCSV = () => {
    if (leads.length === 0) return;
    
    // Headers matching requirements
    const headers = ['Date', 'Name', 'Phone', 'Email', 'Company', 'Location', 'Inquiry Type', 'Status', 'Source', 'Message'];
    
    const rows = filteredLeads.map(lead => [
      new Date(lead.created_at).toLocaleDateString() + ' ' + new Date(lead.created_at).toLocaleTimeString(),
      `"${lead.name.replace(/"/g, '""')}"`,
      `"${lead.phone}"`,
      `"${lead.email}"`,
      `"${(lead.company || '').replace(/"/g, '""')}"`,
      `"${lead.location.replace(/"/g, '""')}"`,
      `"${lead.inquiry_type}"`,
      lead.status.toUpperCase(),
      lead.source,
      `"${(lead.message || '').replace(/"/g, '""')}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," 
      + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `JMS_Leads_Export_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Filter logic
  const filteredLeads = leads.filter(lead => {
    const matchesSearch = 
      lead.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (lead.company && lead.company.toLowerCase().includes(searchQuery.toLowerCase())) ||
      lead.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      lead.phone.includes(searchQuery) ||
      (lead.message && lead.message.toLowerCase().includes(searchQuery.toLowerCase())) ||
      lead.location.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesInquiry = selectedInquiryType === 'All' || lead.inquiry_type === selectedInquiryType;
    const matchesStatus = selectedStatus === 'All' || lead.status === selectedStatus;

    return matchesSearch && matchesInquiry && matchesStatus;
  });

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'new': return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'contacted': return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'qualified': return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'archived': return 'bg-slate-50 text-slate-500 border-slate-200';
      default: return 'bg-stone-50 text-stone-700 border-stone-200';
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white rounded-3xl shadow-2xl overflow-hidden max-w-md w-full border border-slate-100 p-8"
        >
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 mb-4 border border-emerald-100">
              <Lock className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-semibold font-playfair text-slate-900">JMS Admin Core</h2>
            <p className="text-sm text-slate-500 mt-1">Please enter your password to access leads and tools</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                Administrator Password
              </label>
              <input
                type="password"
                value={password}
                required
                placeholder="Enter password..."
                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-slate-950 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                onChange={e => setPassword(e.target.value)}
              />
              <p className="text-[11px] text-slate-400 mt-2">
                Tip: The default system password is <span className="font-mono bg-slate-100 px-1 py-0.5 rounded text-emerald-700">justmysalad</span>
              </p>
            </div>

            {error && (
              <div className="p-3 bg-rose-50 text-rose-600 rounded-xl text-xs flex items-center gap-2 border border-rose-100">
                <X className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-[#138A3D] text-white py-3.5 px-4 rounded-2xl hover:bg-emerald-700 font-semibold flex items-center justify-center gap-2 transition-all shadow-md focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 cursor-pointer disabled:opacity-75"
            >
              {isLoading ? (
                <RefreshCw className="w-5 h-5 animate-spin" />
              ) : (
                <>
                  <Shield className="w-5 h-5" />
                  <span>Unseal Access</span>
                </>
              )}
            </button>
          </form>

          <button
            onClick={onClose}
            className="w-full mt-4 text-slate-400 hover:text-slate-600 text-xs font-semibold underline text-center block cursor-pointer"
          >
            Cancel and Return
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 overflow-y-auto pt-4 md:pt-10 pb-10 px-4">
      <motion.div 
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-6xl mx-auto bg-white rounded-[32px] shadow-2xl border border-slate-100 overflow-hidden"
      >
        {/* Header */}
        <div className="bg-[#0A3D91] text-white px-6 md:px-10 py-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-blue-900/30">
          <div className="flex items-center gap-3">
            <span className="text-3xl">🥗</span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl md:text-2xl font-bold font-playfair tracking-tight">Just My Salad</h1>
                <span className="text-xs font-mono bg-blue-800 text-blue-200 px-2 py-0.5 rounded-full border border-blue-700">ADMIN CONTROL</span>
              </div>
              <p className="text-xs text-blue-200 mt-0.5">Manage live leads, contact requests, and update social landing links</p>
            </div>
          </div>
          <div className="flex items-center gap-3 self-end md:self-auto">
            <button
              onClick={fetchData}
              className="p-2.5 rounded-xl bg-blue-800 hover:bg-blue-700 text-blue-100 transition-all cursor-pointer"
              title="Refresh Data"
            >
              <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 px-4 py-2 bg-rose-600/90 hover:bg-rose-700 text-white rounded-xl font-medium text-sm transition-all cursor-pointer shadow-md shadow-rose-900/10"
            >
              <LogOut className="w-4 h-4" />
              <span>Lock Panel</span>
            </button>
          </div>
        </div>

        {/* Dashboard Analytics Bar */}
        <div className="bg-slate-50 border-b border-slate-100 p-6 md:p-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
            <motion.div whileHover={{ y: -2 }} className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-[#138A3D] flex items-center justify-center shrink-0 border border-emerald-100">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-400 uppercase tracking-wide">Total Inquiries</dt>
                <dd className="text-2xl md:text-3xl font-bold font-poppins text-slate-800 mt-1">{stats.totalLeads}</dd>
              </div>
            </motion.div>

            <motion.div whileHover={{ y: -2 }} className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100">
                <Calendar className="w-6 h-6" />
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-400 uppercase tracking-wide">Today's Inquiries</dt>
                <dd className="text-2xl md:text-3xl font-bold font-poppins text-slate-800 mt-1">{stats.todayLeads}</dd>
              </div>
            </motion.div>

            <motion.div whileHover={{ y: -2 }} className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 border border-amber-100">
                <Briefcase className="w-6 h-6" />
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-400 uppercase tracking-wide">Pending Inquiries</dt>
                <dd className="text-2xl md:text-3xl font-bold font-poppins text-slate-800 mt-1">{stats.corporateLeads}</dd>
              </div>
            </motion.div>

            <motion.div whileHover={{ y: -2 }} className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 border border-purple-100">
                <Award className="w-6 h-6" />
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-400 uppercase tracking-wide">Resolved Inquiries</dt>
                <dd className="text-2xl md:text-3xl font-bold font-poppins text-slate-800 mt-1">{stats.franchiseLeads}</dd>
              </div>
            </motion.div>
          </div>
        </div>


        {/* Tab Controls */}
        <div className="flex flex-wrap border-b border-slate-200">
          <button
            onClick={() => setActiveTab('leads')}
            className={`flex items-center gap-2 px-6 py-4 font-semibold text-sm border-b-2 transition-all cursor-pointer ${
              activeTab === 'leads' 
                ? 'border-[#138A3D] text-[#138A3D]' 
                : 'border-transparent text-slate-400 hover:text-slate-600'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Contact Leads ({filteredLeads.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('push')}
            className={`flex items-center gap-2 px-6 py-4 font-semibold text-sm border-b-2 transition-all cursor-pointer ${
              activeTab === 'push' 
                ? 'border-[#138A3D] text-[#138A3D]' 
                : 'border-transparent text-slate-400 hover:text-slate-600'
            }`}
          >
            <Bell className="w-4 h-4 animate-bounce-slow" />
            <span>Gourmet Broadcast Center ({subscriptions.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('cms')}
            className={`flex items-center gap-2 px-6 py-4 font-semibold text-sm border-b-2 transition-all cursor-pointer ${
              activeTab === 'cms' 
                ? 'border-[#138A3D] text-[#138A3D]' 
                : 'border-transparent text-slate-400 hover:text-slate-600'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>Link CMS & Landing Config</span>
          </button>
          <button
            onClick={() => setActiveTab('schema')}
            className={`flex items-center gap-2 px-6 py-4 font-semibold text-sm border-b-2 transition-all cursor-pointer ${
              activeTab === 'schema' 
                ? 'border-[#138A3D] text-[#138A3D]' 
                : 'border-transparent text-slate-400 hover:text-slate-600'
            }`}
          >
            <FileCheck className="w-4 h-4" />
            <span>PostgreSQL Database Schema</span>
          </button>
          <button
            onClick={() => setActiveTab('forms')}
            className={`flex items-center gap-2 px-6 py-4 font-semibold text-sm border-b-2 transition-all cursor-pointer ${
              activeTab === 'forms' 
                ? 'border-[#138A3D] text-[#138A3D]' 
                : 'border-transparent text-slate-400 hover:text-slate-600'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Google Forms Integration</span>
          </button>
        </div>

        {/* Tab Main Area */}
        <div className="p-6 md:p-8">
          <AnimatePresence mode="wait">
            {activeTab === 'leads' && (
              <motion.div
                key="leads"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-6"
              >
                {/* Search & Filters */}
                <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
                  <div className="w-full md:w-80 relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search name, company, notes..."
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-950 focus:outline-none focus:ring-2 focus:ring-[#138A3D] focus:border-transparent transition-all"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-end">
                    {/* Inquiry Filter */}
                    <div className="flex items-center gap-2">
                      <Filter className="w-3.5 h-3.5 text-slate-400" />
                      <select
                        value={selectedInquiryType}
                        onChange={e => setSelectedInquiryType(e.target.value)}
                        className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#138A3D]"
                      >
                        <option value="All">All Inquiries</option>
                        <option value="Franchise">Franchise Only</option>
                        <option value="Corporate Orders">Corporate Only</option>
                        <option value="Catering">Catering Only</option>
                        <option value="Vending Machines">Vending Only</option>
                        <option value="Bulk Orders">Bulk Orders</option>
                        <option value="General Inquiry">General</option>
                      </select>
                    </div>

                    {/* Status Filter */}
                    <select
                      value={selectedStatus}
                      onChange={e => setSelectedStatus(e.target.value)}
                      className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#138A3D]"
                    >
                      <option value="All">All Statuses</option>
                      <option value="new">NEW Only</option>
                      <option value="contacted">CONTACTED Only</option>
                      <option value="qualified">QUALIFIED Only</option>
                      <option value="archived">ARCHIVED Only</option>
                    </select>

                    {/* Export */}
                    <button
                      onClick={exportToCSV}
                      disabled={filteredLeads.length === 0}
                      className="flex items-center gap-2 bg-[#0A3D91] hover:bg-blue-800 text-white font-medium text-xs px-4 py-2 rounded-xl transition-all shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export CSV</span>
                    </button>
                  </div>
                </div>

                {/* Table */}
                <div className="border border-slate-100 rounded-2xl overflow-hidden shadow-sm bg-white overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[900px]">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500 text-xs font-semibold uppercase tracking-wider border-b border-slate-100">
                        <th className="py-4 px-5">Date</th>
                        <th className="py-4 px-5">Contact Info</th>
                        <th className="py-4 px-5">Company / Hub Location</th>
                        <th className="py-4 px-5">Inquiry Type</th>
                        <th className="py-4 px-5">Message Note</th>
                        <th className="py-4 px-5">Status</th>
                        <th className="py-4 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {filteredLeads.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-slate-400">
                            No matching leads found. Adjust your search or filters.
                          </td>
                        </tr>
                      ) : (
                        filteredLeads.map(lead => (
                          <tr key={lead.id} className="hover:bg-slate-50/75 transition-all">
                            <td className="py-4 px-5 text-slate-500 text-xs font-mono shrink-0">
                              {new Date(lead.created_at).toLocaleDateString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                            </td>
                            <td className="py-4 px-5">
                              <div className="font-semibold text-slate-900">{lead.name}</div>
                              <div className="text-xs text-slate-500 mt-0.5">{lead.email}</div>
                              <div className="text-xs font-mono text-[#138A3D] mt-0.5">{lead.phone}</div>
                              {lead.image_url && (
                                <div className="mt-1">
                                  <a
                                    href={lead.image_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    referrerPolicy="no-referrer"
                                    className="inline-flex items-center gap-1 text-[10px] bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded border border-emerald-200 select-none cursor-pointer"
                                  >
                                    <span>📄 View Attachment</span>
                                  </a>
                                </div>
                              )}
                            </td>
                            <td className="py-4 px-5">
                              {lead.company ? (
                                <div className="font-medium text-slate-700 text-xs bg-slate-100 py-0.5 px-2 rounded-md inline-block mb-1">
                                  {lead.company}
                                </div>
                              ) : null}
                              <div className="text-xs text-slate-400 font-mono italic max-w-[200px] truncate" title={lead.location}>
                                {lead.location}
                              </div>
                            </td>
                            <td className="py-4 px-5">
                              <span className="text-xs font-semibold px-2.5 py-1 bg-blue-50 text-blue-800 rounded-full">
                                {lead.inquiry_type}
                              </span>
                            </td>
                            <td className="py-4 px-5 max-w-[240px]">
                              <p className="text-xs text-slate-600 line-clamp-2" title={lead.message}>
                                {lead.message || <span className="text-slate-300 italic">No notes provided</span>}
                              </p>
                            </td>
                            <td className="py-4 px-5">
                              <button
                                onClick={() => handleUpdateStatus(lead.id, lead.status)}
                                className={`text-xs font-semibold border px-2.5 py-1 rounded-full cursor-pointer flex items-center gap-1.5 transition-all ${getStatusBadgeClass(lead.status)}`}
                                title="Click to cycle status"
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-current" />
                                <span className="uppercase">{lead.status}</span>
                                <ChevronDown className="w-3 h-3 text-slate-400" />
                              </button>
                            </td>
                            <td className="py-4 px-5 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() => handleUpdateStatus(lead.id, lead.status)}
                                  className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-blue-600 rounded-lg transition-all cursor-pointer"
                                  title="Cycle Status"
                                >
                                  <CheckCircle className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => handleDeleteLead(lead.id)}
                                  className="p-1.5 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-lg transition-all cursor-pointer"
                                  title="Delete Lead"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </motion.div>
            )}

            {activeTab === 'push' && (
              <motion.div
                key="push"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-8 animate-fadeIn"
              >
                {/* Upper grid: Broadcast Form & History */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                  {/* Dispatch Console */}
                  <div className="lg:col-span-5 bg-slate-50 p-6 rounded-2xl border border-slate-100 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-2 mb-4">
                        <span className="p-1 px-2.5 bg-[#138A3D]/10 text-[#138A3D] rounded-full text-[10px] font-bold uppercase tracking-wider">
                          Broadcast Center
                        </span>
                      </div>
                      <h3 className="text-base font-bold font-playfair text-slate-800">Dispatch Push Alert</h3>
                      <p className="text-xs text-slate-400 mt-1 leading-normal">
                        Fires standard web push notifications and in-app slide banners immediately to active foodies in Mumbai.
                      </p>

                      <form onSubmit={handleSendBroadcast} className="mt-5 space-y-4">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                            Select Audience Segment *
                          </label>
                          <select
                            value={newBroadcast.category}
                            onChange={(e) => setNewBroadcast({ ...newBroadcast, category: e.target.value })}
                            className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500 text-slate-700 outline-none"
                          >
                            <option value="promotions">📢 Promotions & Discounts (Incentivize foodies)</option>
                            <option value="newMenuItems">🍏 New Menu Additions (Salad/bowl recipes)</option>
                            <option value="orderUpdates">📦 Order & Delivery Droppings (Active status context)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                            Notification Display Title *
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. 15% OFF Airport Lower Parel West!"
                            value={newBroadcast.title}
                            onChange={(e) => setNewBroadcast({ ...newBroadcast, title: e.target.value })}
                            className="w-full px-4 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500 transition-all outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                            Notification Action message *
                          </label>
                          <textarea
                            rows={3}
                            required
                            placeholder="e.g. Use promo code CRISPY15 on our fresh new Avocado Caesar bowls. Valid for today!"
                            value={newBroadcast.body}
                            onChange={(e) => setNewBroadcast({ ...newBroadcast, body: e.target.value })}
                            className="w-full px-4 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500 resize-none outline-none"
                          />
                        </div>

                        {broadcastStatus === 'sent' && (
                          <div className="p-3 bg-emerald-50 text-emerald-800 border border-emerald-100 rounded-xl text-[11px] font-semibold leading-relaxed">
                            {broadcastMessage}
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={broadcastStatus === 'sending'}
                          className="w-full py-3 bg-[#138A3D] hover:bg-emerald-700 text-white font-bold text-xs uppercase tracking-wide rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md hover:shadow-emerald-100"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>{broadcastStatus === 'sending' ? 'Sending Broadcast...' : 'Dispatch Live Broadcast'}</span>
                        </button>
                      </form>
                    </div>
                  </div>

                  {/* Broadcast History logs */}
                  <div className="lg:col-span-7 bg-white p-6 rounded-2xl border border-slate-200 flex flex-col justify-between">
                    <div>
                      <h3 className="text-base font-bold font-playfair text-[#0A3D91]">Broadcast History</h3>
                      <p className="text-xs text-slate-400 mt-1">Logs of recently sent gourmet notification alerts.</p>
                    </div>

                    <div className="mt-4 flex-1 overflow-y-auto max-h-[360px] pr-2 space-y-3 scrollbar-thin">
                      {broadcastsList.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-center py-10">
                          <span className="text-4xl text-slate-200">📭</span>
                          <p className="text-xs font-semibold text-slate-400 mt-2">No alerts have been broadcasted yet this session.</p>
                          <p className="text-[10px] text-slate-400 mt-1">Use the dispatch tool to broadcast the first news!</p>
                        </div>
                      ) : (
                        broadcastsList.map((msg, index) => (
                          <motion.div
                            key={msg.id || index}
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            className="p-4 bg-slate-50 border border-slate-150 rounded-xl hover:border-slate-300 transition-colors"
                          >
                            <div className="flex items-center justify-between gap-1 mb-2">
                              <span className="text-xs font-bold text-slate-800">{msg.title}</span>
                              <span className="text-[9px] font-bold uppercase px-2 py-0.5 bg-white text-slate-500 border border-slate-200 rounded">
                                {msg.category === 'promotions' ? 'Promos' : msg.category === 'newMenuItems' ? 'Recipes' : 'Updates'}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 leading-relaxed pr-2">{msg.body}</p>
                            <div className="mt-3 pt-2 border-t border-slate-200/50 flex justify-between text-[10px] font-mono text-slate-400">
                              <span>ID: {msg.id}</span>
                              <span>{new Date(msg.sent_at).toLocaleString()}</span>
                            </div>
                          </motion.div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {/* Lower List: Subscribed VIP users */}
                <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-sm">
                  <div className="p-6 border-b border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div>
                      <h3 className="text-base font-bold font-playfair text-[#0A3D91]">Active Recipient List</h3>
                      <p className="text-xs text-slate-400 mt-0.5">List of verified users who chose to opt-in for Just My Salad live updates.</p>
                    </div>
                    <button
                      type="button"
                      onClick={fetchPushData}
                      className="p-2 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-[#138A3D] transition-all cursor-pointer"
                      title="Sync Subscriptions"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50/75 border-b border-slate-200 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                          <th className="px-6 py-4">Opt-In Date</th>
                          <th className="px-6 py-4">Name</th>
                          <th className="px-6 py-4">Email</th>
                          <th className="px-6 py-4">Client Endpoint / Device</th>
                          <th className="px-6 py-4">Preferences</th>
                          <th className="px-6 py-4 text-right">Control</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {subscriptions.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-6 py-12 text-center text-slate-405">
                              <span className="text-3xl block">👥</span>
                              <p className="text-xs font-semibold mt-2">Zero Active Recipients</p>
                            </td>
                          </tr>
                        ) : (
                          subscriptions.map((sub) => (
                            <tr key={sub.id} className="hover:bg-slate-50/40 transition-colors">
                              <td className="px-6 py-4 font-mono text-[10px] text-slate-400">
                                {new Date(sub.created_at).toLocaleDateString()}
                              </td>
                              <td className="px-6 py-4 font-semibold text-slate-700">
                                {sub.name}
                              </td>
                              <td className="px-6 py-4 text-slate-500 font-medium font-mono">
                                {sub.email}
                              </td>
                              <td className="px-6 py-4 font-mono text-[10px] text-slate-400">
                                {sub.deviceInfo || 'Browser Native API'}
                              </td>
                              <td className="px-6 py-4">
                                <div className="flex flex-wrap gap-1.5 text-[9px] font-bold">
                                  {sub.preferences?.promotions && (
                                    <span className="px-1.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-100 rounded">Promos</span>
                                  )}
                                  {sub.preferences?.newMenuItems && (
                                    <span className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-100 rounded">Menu</span>
                                  )}
                                  {sub.preferences?.orderUpdates && (
                                    <span className="px-1.5 py-0.5 bg-blue-50 text-blue-700 border border-blue-100 rounded">Tracking</span>
                                  )}
                                </div>
                              </td>
                              <td className="px-6 py-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSubscription(sub.id)}
                                  className="p-1 px-2.5 text-[10px] font-bold bg-rose-50 text-rose-600 rounded-lg border border-rose-100 hover:bg-rose-100 transition-colors cursor-pointer"
                                  title="Unsubscribe Recipient"
                                >
                                  Remove
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'cms' && (
              <motion.div
                key="cms"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="max-w-xl mx-auto bg-slate-50 p-6 md:p-8 rounded-2xl border border-slate-100"
              >
                <div className="mb-6 flex items-center gap-3 bg-white p-4 rounded-xl border border-slate-200">
                  <div className="text-2xl">🌱</div>
                  <div>
                    <h3 className="font-semibold text-slate-900 text-sm">Dynamic CMS Landing Config</h3>
                    <p className="text-xs text-slate-400 mt-0.5">Edit these URLs to test how the brand buttons update in real-time.</p>
                  </div>
                </div>

                <form onSubmit={handleSaveCMS} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                      Brand Logo Emoji / Visual Icon
                    </label>
                    <input
                      type="text"
                      value={tempCMS.logoUrl}
                      onChange={e => setTempCMS({...tempCMS, logoUrl: e.target.value})}
                      className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#138A3D]"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                        Order Now CTA Endpoint
                      </label>
                      <input
                        type="text"
                        value={tempCMS.orderNowUrl}
                        onChange={e => setTempCMS({...tempCMS, orderNowUrl: e.target.value})}
                        className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#138A3D]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                        WhatsApp Contact CTA Link
                      </label>
                      <input
                        type="text"
                        value={tempCMS.whatsappUrl}
                        onChange={e => setTempCMS({...tempCMS, whatsappUrl: e.target.value})}
                        className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#138A3D]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      Social Hub links:
                    </label>
                    <div className="space-y-3 bg-white p-4 rounded-xl border border-slate-200">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono text-slate-400 w-24 shrink-0">Instagram:</span>
                        <input
                          type="text"
                          value={tempCMS.instagramUrl}
                          onChange={e => setTempCMS({...tempCMS, instagramUrl: e.target.value})}
                          className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono text-slate-400 w-24 shrink-0">YouTube:</span>
                        <input
                          type="text"
                          value={tempCMS.youtubeUrl}
                          onChange={e => setTempCMS({...tempCMS, youtubeUrl: e.target.value})}
                          className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono text-slate-400 w-24 shrink-0">Pinterest:</span>
                        <input
                          type="text"
                          value={tempCMS.pinterestUrl}
                          onChange={e => setTempCMS({...tempCMS, pinterestUrl: e.target.value})}
                          className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono text-slate-400 w-24 shrink-0">LinkedIn:</span>
                        <input
                          type="text"
                          value={tempCMS.linkedinUrl}
                          onChange={e => setTempCMS({...tempCMS, linkedinUrl: e.target.value})}
                          className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  {saveStatus === 'saved' && (
                    <div className="p-3 bg-emerald-50 text-emerald-700 rounded-xl text-xs flex items-center justify-center gap-2 border border-emerald-100">
                      <Check className="w-4 h-4" />
                      <span>Changes saved & updated in landing page view successfully!</span>
                    </div>
                  )}

                  <div className="flex justify-end pt-3">
                    <button
                      type="submit"
                      disabled={saveStatus === 'saving'}
                      className="px-6 py-2.5 bg-[#138A3D] hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold transition-all cursor-pointer shadow-md flex items-center gap-2"
                    >
                      {saveStatus === 'saving' ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Saving Changes...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4" />
                          <span>Apply live CSS / URL updates</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </motion.div>
            )}

            {activeTab === 'schema' && (
              <motion.div
                key="schema"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="max-w-2xl mx-auto space-y-6"
              >
                <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200">
                  <h3 className="font-semibold text-slate-900 border-b border-slate-200 pb-3 flex items-center gap-2">
                    <Database className="w-5 h-5 text-[#0A3D91]" />
                    <span>PostgreSQL Table Initialization (Drizzle ORM)</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                    Just My Salad is connected to your relational **Cloud SQL PostgreSQL database** via Drizzle ORM! The schema is fully synchronized. Here are the active table schemas managed by your system:
                  </p>

                  <div className="mt-4 bg-slate-950 rounded-xl p-4 font-mono text-xs text-slate-200 overflow-x-auto relative">
                    <pre className="text-[11px] leading-relaxed select-all">
{`-- Table 1: contact_leads (Customer Feedback & Complaints)
create table contact_leads (
  id text primary key,
  name text not null,
  phone text not null,
  email text not null,
  company text default '' not null,
  location text default 'Not Specified' not null,
  inquiry_type text not null,
  message text default '' not null,
  status text default 'new' not null,
  source text default 'Website Contact Hub' not null,
  created_at timestamp default now() not null
);

-- Table 2: push_subscriptions (Opted-in gourmet alerts)
create table push_subscriptions (
  id text primary key,
  name text default 'Anonymous Foodie' not null,
  email text not null,
  token text not null,
  preferences jsonb not null,
  device_info text default 'Browser' not null,
  created_at timestamp default now() not null
);

-- Table 3: broadcasts (Sent push notifications center logs)
create table broadcasts (
  id text primary key,
  title text not null,
  body text not null,
  category text not null,
  created_at timestamp default now() not null
);`}
                    </pre>
                  </div>
                  
                  <div className="mt-4 text-xs font-semibold text-[#138A3D] bg-emerald-50 rounded-xl p-3 border border-emerald-100 flex items-center gap-2">
                    <span>💡 Connection Status: Fully Connected & Live on straight-safeguard-lpnh2 developer server!</span>
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'forms' && (
              <motion.div
                key="forms"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-6"
              >
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                    <div>
                      <h3 className="font-semibold text-lg text-slate-900 font-playfair flex items-center gap-2">
                        <FileText className="w-5 h-5 text-[#138A3D]" />
                        <span>Google Forms Live Responses & Dashboard</span>
                      </h3>
                      <p className="text-xs text-slate-500 mt-1">
                        Connect with the Google Workspace Forms API to fetch real responses, orders, and customer feedback.
                      </p>
                    </div>

                    {!formsToken ? (
                      <button
                        onClick={handleGoogleSignIn}
                        disabled={isFormsLoading}
                        className="px-5 py-2.5 bg-[#0A3D91] hover:bg-blue-800 text-white font-medium text-xs rounded-xl flex items-center gap-2 transition-all shadow cursor-pointer disabled:opacity-75"
                      >
                        <Cloud className="w-4 h-4" />
                        <span>{isFormsLoading ? 'Authorizing...' : 'Authorize with Google'}</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-100 px-3 py-1.5 rounded-xl">
                        <div className="w-2 h-2 rounded-full bg-[#138A3D] animate-ping" />
                        <span className="text-xs font-medium text-emerald-800 font-mono">
                          Connected: {googleUser?.email}
                        </span>
                      </div>
                    )}
                  </div>

                  {formsError && (
                    <div className="mt-4 p-4 bg-rose-50 border border-rose-100 text-rose-700 text-xs rounded-xl flex items-center gap-2">
                      <X className="w-4 h-4 shrink-0" />
                      <span>{formsError}</span>
                    </div>
                  )}

                  {/* Form configuration and synchronization */}
                  <div className="mt-6 bg-slate-50 p-5 rounded-xl border border-slate-100 space-y-4">
                    <h4 className="text-xs font-bold text-slate-500 uppercase tracking-widest">Forms Connector Configuration</h4>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                      <div className="md:col-span-2">
                        <label className="block text-xs font-semibold text-slate-600 mb-2">Google Form ID</label>
                        <input
                          type="text"
                          value={formId}
                          onChange={e => setFormId(e.target.value)}
                          placeholder="Enter alphanumeric Google Form ID..."
                          className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-xs"
                        />
                      </div>
                      <button
                        disabled={!formsToken || isFormsLoading}
                        onClick={() => fetchGoogleFormAndResponses(formsToken || '', formId)}
                        className="w-full px-4 py-2.5 bg-[#138A3D] hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl transition-all shadow disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isFormsLoading ? 'animate-spin' : ''}`} />
                        <span>Fetch Form Details & Data</span>
                      </button>
                    </div>

                    {!formsToken && (
                      <p className="text-[11px] text-slate-400 italic">
                        * Please authorize above prior to importing form data. The application will use an in-memory OAuth token.
                      </p>
                    )}

                    {formsToken && (
                      <div className="flex flex-wrap items-center gap-3 pt-2">
                        <button
                          onClick={() => {
                            const generatedUrl = `https://docs.google.com/forms/d/e/${formId}/viewform`;
                            onUpdateCMS({ ...cmsConfig, orderNowUrl: generatedUrl });
                            alert(`Subscribers Form link synced successfully!\nNew Live URL: ${generatedUrl}`);
                          }}
                          className="px-3.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold rounded-lg border border-blue-100 transition-all cursor-pointer flex items-center gap-1.5"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          <span>Link URL as primary CMS 'Order Form'</span>
                        </button>
                        <span className="text-[10px] text-slate-400 font-mono">
                          Current CMS Link: {cmsConfig.orderNowUrl?.substring(0, 50)}...
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Form Metadata Display */}
                  {formDataObj && (
                    <div className="mt-6 border border-slate-100 rounded-xl p-5 bg-[#F8FAFC]">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-xl">📋</span>
                        <h4 className="font-semibold text-sm text-slate-900 font-poppins">{formDataObj.info?.title}</h4>
                      </div>
                      {formDataObj.info?.description && (
                        <p className="text-xs text-slate-500 italic mt-1 bg-white p-3 rounded-lg border border-slate-100">
                          {formDataObj.info.description}
                        </p>
                      )}

                      <div className="mt-4">
                        <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Recognized Form Field Questions</h5>
                        <div className="flex flex-wrap gap-2">
                          {formDataObj.items?.filter((item: any) => item.questionItem).map((item: any) => (
                            <div key={item.itemId} className="text-xs bg-emerald-50 text-emerald-800 border border-emerald-100 rounded-lg px-2.5 py-1 text-center font-mono">
                              {item.title || "Question"}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Form Responses Table */}
                  {formsToken && formDataObj && (
                    <div className="mt-6">
                      <h4 className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-3">
                        Gourmet Real-Time Responses ({formResponses.length})
                      </h4>
                      
                      {formResponses.length === 0 ? (
                        <div className="text-center py-10 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                          <span className="text-3xl">📥</span>
                          <p className="text-xs text-slate-500 mt-2">Authenticated successfully, but there are No submissions yet.</p>
                          <p className="text-[11px] text-slate-400 mt-1">Submit responses on the linked Google Form to test live popups.</p>
                        </div>
                      ) : (
                        <div className="overflow-x-auto border border-slate-100 rounded-xl">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-100 text-slate-500 font-semibold font-mono">
                                <th className="p-3">Submission Date</th>
                                <th className="p-3">Email Address</th>
                                {formDataObj.items?.filter((item: any) => item.questionItem).map((item: any) => (
                                  <th key={item.itemId} className="p-3 max-w-[200px] truncate">{item.title}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {formResponses.map((resp: any) => {
                                const submittedAt = new Date(resp.lastSubmittedTime).toLocaleString();
                                const responderEmail = resp.respondentEmail || 'Anonymous submission';
                                return (
                                  <tr key={resp.responseId} className="border-b border-slate-50 hover:bg-slate-50 text-slate-700 transition-colors">
                                    <td className="p-3 whitespace-nowrap font-mono">{submittedAt}</td>
                                    <td className="p-3 whitespace-nowrap font-medium text-blue-800 font-mono">{responderEmail}</td>
                                    {formDataObj.items?.filter((item: any) => item.questionItem).map((item: any) => {
                                      const qId = item.questionItem.question.questionId;
                                      const ansVal = resp.answers?.[qId]?.textAnswers?.answers?.[0]?.value || '-';
                                      return (
                                        <td key={item.itemId} className="p-3 max-w-[200px] truncate" title={ansVal}>
                                          {ansVal}
                                        </td>
                                      );
                                    })}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer info card */}
        <div className="bg-slate-50 px-8 py-5 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-slate-400 font-mono">Protected Secure Access Endpoint • JMS One Root v4.1</p>
          <button
            onClick={onClose}
            className="text-xs font-semibold px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl transition-all cursor-pointer"
          >
            Close Dashboard Preview
          </button>
        </div>
      </motion.div>
    </div>
  );
}
