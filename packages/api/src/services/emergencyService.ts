import { PrismaClient } from '@prisma/client';

export class EmergencyService {
  private prisma: PrismaClient;

  constructor() {
    this.prisma = new PrismaClient();
  }

  async triggerEmergencyAlert(userId: string, emergencyText: string) {
    // Log the emergency
    await this.prisma.systemLog.create({
      data: {
        level: 'error',
        message: 'Emergency alert triggered',
        context: {
          userId,
          emergencyText,
          timestamp: new Date().toISOString()
        },
        userId
      }
    });

    // Get emergency contacts
    const contacts = await this.getEmergencyContacts(userId);
    
    // Create high-priority notification
    await this.prisma.notification.create({
      data: {
        userId,
        title: 'EMERGENCY ALERT',
        message: `Emergency detected: ${emergencyText}`,
        type: 'emergency',
        priority: 'CRITICAL'
      }
    });

    // Notify family members
    for (const contact of contacts) {
      if (contact.contactId) {
        await this.prisma.notification.create({
          data: {
            userId: contact.contactId,
            title: 'FAMILY EMERGENCY ALERT',
            message: `Emergency alert from ${contact.user.name}: ${emergencyText}`,
            type: 'emergency',
            priority: 'CRITICAL'
          }
        });
      }
    }

    // Here you would integrate with Twilio to send SMS/calls
    // and potentially trigger 911 call if configured
    
    return {
      success: true,
      contactsNotified: contacts.length,
      emergencyId: Date.now().toString()
    };
  }

  async contactFamily(userId: string, reason: string) {
    const contacts = await this.getEmergencyContacts(userId);
    
    // Create notification for user
    await this.prisma.notification.create({
      data: {
        userId,
        title: 'Family Contact Request',
        message: `Family members have been notified: ${reason}`,
        type: 'update',
        priority: 'MEDIUM'
      }
    });

    // Notify family members
    for (const contact of contacts) {
      if (contact.contactId) {
        await this.prisma.notification.create({
          data: {
            userId: contact.contactId,
            title: 'Family Contact Request',
            message: `${contact.user.name} has requested family contact: ${reason}`,
            type: 'update',
            priority: 'HIGH'
          }
        });
      }
    }

    return {
      success: true,
      contactsNotified: contacts.length
    };
  }

  async logHelpRequest(userId: string, helpText: string) {
    await this.prisma.systemLog.create({
      data: {
        level: 'warning',
        message: 'Help request logged',
        context: {
          userId,
          helpText,
          timestamp: new Date().toISOString()
        },
        userId
      }
    });

    // Create notification
    await this.prisma.notification.create({
      data: {
        userId,
        title: 'Help Request Logged',
        message: `Help request: ${helpText}`,
        type: 'update',
        priority: 'MEDIUM'
      }
    });

    // Notify family
    await this.contactFamily(userId, `Help request: ${helpText}`);
    
    return { success: true };
  }

  async getEmergencyContacts(userId: string) {
    return await this.prisma.emergencyContact.findMany({
      where: {
        userId,
        isActive: true
      },
      include: {
        user: {
          select: {
            name: true,
            email: true
          }
        }
      },
      orderBy: {
        priority: 'asc'
      }
    });
  }

  async addEmergencyContact(userId: string, contactData: {
    name: string;
    relationship: string;
    phone: string;
    email?: string;
    address?: string;
    priority?: number;
    contactId?: string;
  }) {
    return await this.prisma.emergencyContact.create({
      data: {
        userId,
        ...contactData
      }
    });
  }

  async updateEmergencyContact(contactId: string, userId: string, updates: any) {
    return await this.prisma.emergencyContact.updateMany({
      where: {
        id: contactId,
        userId
      },
      data: updates
    });
  }

  async removeEmergencyContact(contactId: string, userId: string) {
    return await this.prisma.emergencyContact.updateMany({
      where: {
        id: contactId,
        userId
      },
      data: {
        isActive: false
      }
    });
  }
}