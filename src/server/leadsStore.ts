import { db } from '../db/index.ts';
import { contactLeads } from '../db/schema.ts';
import { desc, eq } from 'drizzle-orm';
import { ContactLead, DashboardStats } from '../types';

// Initial default seed leads to make the dashboard look beautiful out of the box
const DEFAULT_LEADS: Omit<ContactLead, 'id' | 'created_at'>[] = [
  {
    name: 'Vikram Sharma',
    phone: '+91 98200 12345',
    email: 'vikram.sharma@tata.com',
    company: 'Tata Consultancy Services',
    location: 'Urmi Estate – Lower Parel',
    inquiry_type: 'Corporate Orders',
    message: 'We are looking to order 50 custom superfood chef salads daily for our executive management floor at Lower Parel. Please share the menu options and corporate discounted pricing.',
    status: 'new',
    source: 'Website Contact Hub'
  },
  {
    name: 'Anjali Desai',
    phone: '+91 91672 54321',
    email: 'anjali@desaihospitals.com',
    company: 'Desai Health & Care',
    location: 'Urmi Estate – Lower Parel',
    inquiry_type: 'Catering',
    message: 'Hi Just My Salad team, we have an upcoming wellness event on June 15th for about 120 doctors. We would love a customized salad bar setup with 3 premium dressings. Kindly send a proposal.',
    status: 'contacted',
    source: 'Website Contact Hub'
  },
  {
    name: 'Kabir Oberoi',
    phone: '+91 98111 88888',
    email: 'kabir@healthyinvestments.in',
    company: 'Oberoi Franchises Ltd',
    location: 'Mumbai Airport – Terminal 1',
    inquiry_type: 'Franchise',
    message: 'Interested in exploring franchise opportunities for Just My Salad at Tier 2 airports and tech parks. I have pre-existing commercial spaces and a strong passion for healthy premium foods.',
    status: 'qualified',
    source: 'Website Contact Hub'
  },
  {
    name: 'Meera Rao',
    phone: '+91 99300 44556',
    email: 'mrao@workspaces.co',
    company: 'WeWork India',
    location: 'Urmi Estate – Lower Parel',
    inquiry_type: 'Vending Machines',
    message: 'Do you provide smart salad vending machines or micro-grab-and-go coolers? We are setting up a premium wellness corner in our co-working space and would love to collaborate.',
    status: 'archived',
    source: 'Website Contact Hub'
  }
];

// Helper to seed database if empty
async function seedLeadsIfEmpty() {
  try {
    const counts = await db.select().from(contactLeads).limit(1);
    if (counts.length === 0) {
      console.log('Seeding default contacts into Cloud SQL database...');
      for (const [index, lead] of DEFAULT_LEADS.entries()) {
        const id = `lead_seed_${Date.now()}_${index}`;
        // Create staggered timestamps for beautiful chronological dashboard UI
        const timeOffset = index * 24 * 60 * 60 * 1000;
        const createdAt = new Date(Date.now() - timeOffset);
        
        await db.insert(contactLeads).values({
          id,
          name: lead.name,
          phone: lead.phone,
          email: lead.email,
          company: lead.company,
          location: lead.location,
          inquiryType: lead.inquiry_type,
          message: lead.message,
          status: lead.status,
          source: lead.source,
          createdAt: createdAt
        });
      }
    }
  } catch (err) {
    console.error('Error seeding default leads in Cloud SQL:', err);
  }
}

// Get all leads
export async function getLeads(): Promise<ContactLead[]> {
  try {
    await seedLeadsIfEmpty();
    const rows = await db.select().from(contactLeads).orderBy(desc(contactLeads.createdAt));
    return rows.map(r => ({
      id: r.id,
      created_at: r.createdAt.toISOString(),
      name: r.name,
      phone: r.phone,
      email: r.email,
      company: r.company,
      location: r.location,
      inquiry_type: r.inquiryType,
      message: r.message,
      status: r.status,
      source: r.source,
    }));
  } catch (error) {
    console.error('Database query (getLeads) failed:', error);
    throw new Error('Database query (getLeads) failed. Please try again later.', { cause: error });
  }
}

// Add a contact lead
export async function addLead(lead: Omit<ContactLead, 'id' | 'created_at' | 'status'>): Promise<ContactLead> {
  try {
    const id = `lead_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const newRow = {
      id,
      name: lead.name,
      phone: lead.phone,
      email: lead.email,
      company: lead.company || '',
      location: lead.location || 'Not Specified',
      inquiryType: lead.inquiry_type,
      message: lead.message || '',
      status: 'new',
      source: lead.source || 'Website Contact Hub',
      createdAt: new Date()
    };

    await db.insert(contactLeads).values(newRow);

    return {
      id: newRow.id,
      created_at: newRow.createdAt.toISOString(),
      name: newRow.name,
      phone: newRow.phone,
      email: newRow.email,
      company: newRow.company,
      location: newRow.location,
      inquiry_type: newRow.inquiryType,
      message: newRow.message,
      status: newRow.status,
      source: newRow.source,
    };
  } catch (error) {
    console.error('Database query (addLead) failed:', error);
    throw new Error('Database query (addLead) failed. Please try again later.', { cause: error });
  }
}

// Update lead status
export async function updateLeadStatus(id: string, status: string): Promise<ContactLead | null> {
  try {
    const updateResult = await db.update(contactLeads)
      .set({ status })
      .where(eq(contactLeads.id, id))
      .returning();

    if (updateResult.length === 0) {
      return null;
    }

    const r = updateResult[0];
    return {
      id: r.id,
      created_at: r.createdAt.toISOString(),
      name: r.name,
      phone: r.phone,
      email: r.email,
      company: r.company,
      location: r.location,
      inquiry_type: r.inquiryType,
      message: r.message,
      status: r.status,
      source: r.source,
    };
  } catch (error) {
    console.error('Database query (updateLeadStatus) failed:', error);
    throw new Error('Database query (updateLeadStatus) failed. Please try again later.', { cause: error });
  }
}

// Delete lead
export async function deleteLead(id: string): Promise<boolean> {
  try {
    const deleteResult = await db.delete(contactLeads)
      .where(eq(contactLeads.id, id))
      .returning();
    
    return deleteResult.length > 0;
  } catch (error) {
    console.error('Database query (deleteLead) failed:', error);
    throw new Error('Database query (deleteLead) failed. Please try again later.', { cause: error });
  }
}

// Get dashboard stats
export async function getStats(): Promise<DashboardStats> {
  try {
    const leads = await getLeads();
    const totalLeads = leads.length;

    // Today's leads calculation
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayLeads = leads.filter(l => new Date(l.created_at) >= startOfToday).length;

    // Category counts
    const corporateLeads = leads.filter(l => 
      l.inquiry_type === 'Corporate Orders' || l.inquiry_type === 'Catering'
    ).length;

    const franchiseLeads = leads.filter(l => 
      l.inquiry_type === 'Franchise' || l.inquiry_type === 'Vending Machines'
    ).length;

    return {
      totalLeads,
      todayLeads,
      corporateLeads,
      franchiseLeads
    };
  } catch (error) {
    console.error('Database query (getStats) failed:', error);
    throw new Error('Database query (getStats) failed. Please try again later.', { cause: error });
  }
}
