import { PrismaClient } from '@prisma/client';

export class AppointmentService {
  private prisma: PrismaClient;

  constructor() {
    this.prisma = new PrismaClient();
  }

  async getUpcomingAppointments(userId: string, daysAhead: number = 30) {
    const now = new Date();
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + daysAhead);

    return await this.prisma.appointment.findMany({
      where: {
        userId,
        appointmentDate: {
          gte: now,
          lte: futureDate
        },
        status: {
          in: ['SCHEDULED', 'CONFIRMED']
        }
      },
      orderBy: {
        appointmentDate: 'asc'
      }
    });
  }

  async getTodaysAppointments(userId: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    return await this.prisma.appointment.findMany({
      where: {
        userId,
        appointmentDate: {
          gte: today,
          lt: tomorrow
        },
        status: {
          in: ['SCHEDULED', 'CONFIRMED']
        }
      },
      orderBy: {
        appointmentDate: 'asc'
      }
    });
  }

  async createAppointment(userId: string, appointmentData: {
    title: string;
    description?: string;
    appointmentDate: Date;
    duration?: number;
    location?: string;
    providerName?: string;
    providerPhone?: string;
  }) {
    return await this.prisma.appointment.create({
      data: {
        userId,
        ...appointmentData
      }
    });
  }

  async updateAppointmentStatus(appointmentId: string, userId: string, status: string) {
    return await this.prisma.appointment.updateMany({
      where: {
        id: appointmentId,
        userId
      },
      data: {
        status: status as any
      }
    });
  }

  async getAppointmentReminders(userId: string) {
    const now = new Date();
    const reminderWindow = new Date();
    reminderWindow.setHours(reminderWindow.getHours() + 24); // 24 hours ahead

    return await this.prisma.appointment.findMany({
      where: {
        userId,
        appointmentDate: {
          gte: now,
          lte: reminderWindow
        },
        status: {
          in: ['SCHEDULED', 'CONFIRMED']
        },
        reminderSent: false
      },
      orderBy: {
        appointmentDate: 'asc'
      }
    });
  }
}