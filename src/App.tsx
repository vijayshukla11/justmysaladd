import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import ContactHub from './components/ContactHub';
import AdminPanel from './components/AdminPanel';
import { INITIAL_CMS_CONFIG, CMSConfig } from './data';

export default function App() {
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [cmsConfig, setCmsConfig] = useState<CMSConfig>(INITIAL_CMS_CONFIG);

  // Sync CMS config with localStorage so edits stay persisted on page load
  useEffect(() => {
    const savedCMS = localStorage.getItem('just_my_salad_cms');
    if (savedCMS) {
      try {
        const parsed = JSON.parse(savedCMS);
        setCmsConfig({ ...INITIAL_CMS_CONFIG, ...parsed });
      } catch (err) {
        console.error('Error parsing stored CMS configuration:', err);
      }
    }
  }, []);

  const handleUpdateCMS = (newConfig: CMSConfig) => {
    setCmsConfig(newConfig);
    localStorage.setItem('just_my_salad_cms', JSON.stringify(newConfig));
  };

  // Support directly loading the admin view if URL hash matches #admin or route contains /admin
  useEffect(() => {
    const checkHash = () => {
      if (window.location.hash === '#admin' || window.location.pathname === '/admin') {
        setIsAdminOpen(true);
      }
    };
    checkHash();
    window.addEventListener('hashchange', checkHash);
    return () => window.removeEventListener('hashchange', checkHash);
  }, []);

  return (
    <div className="min-h-screen text-slate-800 antialiased font-sans bg-[#F8FAFC]">
      {/* Dynamic Main Applet Frame container */}
      <AnimatePresence mode="wait">
        <motion.div
          key="contact-hub"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
        >
          <ContactHub 
            cmsConfig={cmsConfig} 
            onOpenAdmin={() => {
              window.location.hash = 'admin';
              setIsAdminOpen(true);
            }} 
          />
        </motion.div>
      </AnimatePresence>

      {/* Admin Panel Overlap Panel */}
      <AnimatePresence>
        {isAdminOpen && (
          <motion.div
            key="admin-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="z-50"
          >
            <AdminPanel 
              cmsConfig={cmsConfig}
              onUpdateCMS={handleUpdateCMS}
              onClose={() => {
                window.location.hash = '';
                setIsAdminOpen(false);
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
