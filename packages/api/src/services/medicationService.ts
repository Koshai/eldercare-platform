import { PrismaClient } from '@prisma/client';

export class MedicationService {
  private prisma: PrismaClient;

  constructor() {
    this.prisma = new PrismaClient();
  }

  async getCurrentMedications(userId: string) {
    return await this.prisma.medicationSchedule.findMany({
      where: {
        userId,
        isActive: true,
        startDate: { lte: new Date() },
        OR: [
          { endDate: null },
          { endDate: { gte: new Date() } }
        ]
      },
      include: {
        medication: true
      }
    });
  }

  async getTodaysDoses(userId: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    return await this.prisma.medicationDose.findMany({
      where: {
        medicationSchedule: {
          userId
        },
        scheduledTime: {
          gte: today,
          lt: tomorrow
        }
      },
      include: {
        medicationSchedule: {
          include: {
            medication: true
          }
        }
      }
    });
  }

  async getNextDose(userId: string) {
    const now = new Date();
    
    return await this.prisma.medicationDose.findFirst({
      where: {
        medicationSchedule: {
          userId
        },
        scheduledTime: { gt: now },
        takenTime: null,
        skipped: false
      },
      include: {
        medicationSchedule: {
          include: {
            medication: true
          }
        }
      },
      orderBy: {
        scheduledTime: 'asc'
      }
    });
  }

  async markDoseTaken(doseId: string, userId: string) {
    return await this.prisma.medicationDose.updateMany({
      where: {
        id: doseId,
        medicationSchedule: {
          userId
        }
      },
      data: {
        takenTime: new Date()
      }
    });
  }

  async skipDose(doseId: string, userId: string, reason?: string) {
    return await this.prisma.medicationDose.updateMany({
      where: {
        id: doseId,
        medicationSchedule: {
          userId
        }
      },
      data: {
        skipped: true,
        notes: reason
      }
    });
  }
}