import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { getLeads, addLead, updateLeadStatus, deleteLead, getStats } from './src/server/leadsStore';
import { getSubscriptions, addSubscription, deleteSubscription, getBroadcasts, addBroadcast } from './src/server/notificationsStore';


async function startServer() {
  const app = express();
  const PORT = 3000;

  // Body parser limit 10mb for full payloads
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // API router setup
  app.get('/api/leads', async (req, res) => {
    try {
      const leads = await getLeads();
      res.json({ success: true, leads });
    } catch (err: any) {
      console.error('Error in GET /api/leads:', err);
      res.status(500).json({ success: false, error: err.message || 'Failed to fetch leads' });
    }
  });

  app.get('/api/stats', async (req, res) => {
    try {
      const stats = await getStats();
      res.json({ success: true, stats });
    } catch (err: any) {
      console.error('Error in GET /api/stats:', err);
      res.status(500).json({ success: false, error: err.message || 'Failed to calculate statistics' });
    }
  });

  app.post('/api/leads', async (req, res) => {
    try {
      const { name, phone, email, company, location, inquiry_type, message, source } = req.body;
      
      // Basic validation
      if (!name || !phone || !email || !inquiry_type) {
        return res.status(400).json({ 
          success: false, 
          error: 'Please provide all required fields: name, phone, email, and inquiry type.' 
        });
      }

      const activeLead = await addLead({
        name,
        phone,
        email,
        company: company || '',
        location: location || 'Not Specified',
        inquiry_type,
        message: message || '',
        source: source || 'Website Contact Hub'
      });

      res.status(201).json({ success: true, lead: activeLead });
    } catch (err: any) {
      console.error('Error in POST /api/leads:', err);
      res.status(500).json({ success: false, error: err.message || 'Failed to submit contact request' });
    }
  });

  app.patch('/api/leads/:id/status', async (req, res) => {
    try {
      const { id } = req.params;
      const { status } = req.body;
      
      if (!status) {
        return res.status(400).json({ success: false, error: 'Status is required' });
      }

      const updated = await updateLeadStatus(id, status);
      if (!updated) {
        return res.status(404).json({ success: false, error: 'Lead not found' });
      }

      res.json({ success: true, lead: updated });
    } catch (err: any) {
      console.error('Error in PATCH /api/leads/:id/status:', err);
      res.status(500).json({ success: false, error: err.message || 'Failed to update status' });
    }
  });

  app.delete('/api/leads/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const deleted = await deleteLead(id);
      
      if (!deleted) {
        return res.status(404).json({ success: false, error: 'Lead not found' });
      }

      res.json({ success: true, message: 'Lead deleted successfully' });
    } catch (err: any) {
      console.error('Error in DELETE /api/leads/:id:', err);
      res.status(500).json({ success: false, error: err.message || 'Failed to delete lead' });
    }
  });

  // --- PUSH NOTIFICATION ENDPOINTS ---
  app.get('/api/push/subscriptions', async (req, res) => {
    try {
      const subs = await getSubscriptions();
      res.json({ success: true, subscriptions: subs });
    } catch (err: any) {
      console.error('Error in GET /api/push/subscriptions:', err);
      res.status(500).json({ success: false, error: err.message || 'Failed to fetch subscriptions' });
    }
  });

  app.post('/api/push/subscribe', async (req, res) => {
    try {
      const { name, email, token, preferences, deviceInfo } = req.body;
      
      if (!email) {
        return res.status(400).json({ success: false, error: 'Email is required to opt-in for gourmet alerts.' });
      }

      const subscription = await addSubscription({
        name: name || 'Anonymous Foodie',
        email,
        token: token || `sim_token_${Math.random().toString(36).substr(2, 9)}`,
        preferences: preferences || { promotions: true, newMenuItems: true, orderUpdates: true },
        deviceInfo: deviceInfo || 'Browser'
      });

      res.status(201).json({ success: true, subscription });
    } catch (err: any) {
      console.error('Error in POST /api/push/subscribe:', err);
      res.status(500).json({ success: false, error: err.message || 'Failed to register subscription' });
    }
  });

  app.delete('/api/push/subscriptions/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const success = await deleteSubscription(id);
      
      if (!success) {
        return res.status(404).json({ success: false, error: 'Subscription not found' });
      }

      res.json({ success: true, message: 'Unsubscribed successfully' });
    } catch (err: any) {
      console.error('Error in DELETE /api/push/subscriptions/:id:', err);
      res.status(500).json({ success: false, error: err.message || 'Failed to unsubscribe' });
    }
  });

  app.get('/api/push/broadcasts', async (req, res) => {
    try {
      const broadcasts = await getBroadcasts();
      res.json({ success: true, broadcasts });
    } catch (err: any) {
      console.error('Error in GET /api/push/broadcasts:', err);
      res.status(500).json({ success: false, error: err.message || 'Failed to load broadcasts' });
    }
  });

  app.post('/api/push/send', async (req, res) => {
    try {
      const { title, body, category } = req.body;

      if (!title || !body || !category) {
        return res.status(400).json({ success: false, error: 'Please provide title, body, and category/topic for push notification.' });
      }

      const broadcast = await addBroadcast({ title, body, category });
      
      // Calculate how many users would receive this based on subscription preferences
      const subscriptions = await getSubscriptions();
      const targetedCount = subscriptions.filter(sub => {
        if (category === 'promotions' && sub.preferences.promotions) return true;
        if (category === 'newMenuItems' && sub.preferences.newMenuItems) return true;
        if (category === 'orderUpdates' && sub.preferences.orderUpdates) return true;
        return false;
      }).length;

      res.json({ 
        success: true, 
        broadcast,
        targetedCount,
        message: `Notification broadcast sent successfully to ${targetedCount} active gourmet subscribers!`
      });
    } catch (err: any) {
      console.error('Error in POST /api/push/send:', err);
      res.status(500).json({ success: false, error: err.message || 'Failed to dispatch notification broadcast' });
    }
  });

  // Admin secure access endpoint
  app.post('/api/admin/login', (req, res) => {
    const { password } = req.body;
    // Premium site simple secure admin sign-in password
    const adminPassword = process.env.ADMIN_PASSWORD || 'justmysalad';
    
    if (password === adminPassword) {
      res.json({ success: true, token: 'jms_admin_token_2026' });
    } else {
      res.status(401).json({ success: false, error: 'Invalid administrators credentials.' });
    }
  });

  // Vite middleware setup
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    // SPA routing for full client fallback
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Just My Salad] full-stack server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Critical error starting Express server:", err);
});
