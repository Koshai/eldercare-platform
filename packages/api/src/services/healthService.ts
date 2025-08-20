import { PrismaClient } from '@prisma/client';

export class HealthService {
  private prisma: PrismaClient;

  constructor() {
    this.prisma = new PrismaClient();
  }

  async getRecentHealthMetrics(userId: string, days: number = 7) {
    const since = new Date();
    since.setDate(since.getDate() - days);

    return await this.prisma.healthMetric.findMany({
      where: {
        userId,
        recordedAt: { gte: since }
      },
      orderBy: {
        recordedAt: 'desc'
      }
    });
  }

  async recordHealthMetric(userId: string, metricData: {
    type: string;
    value: string;
    unit?: string;
    notes?: string;
  }) {
    return await this.prisma.healthMetric.create({
      data: {
        userId,
        ...metricData
      }
    });
  }

  async recordSymptom(userId: string, symptomText: string) {
    // Record as health metric
    const metric = await this.prisma.healthMetric.create({
      data: {
        userId,
        type: 'symptom',
        value: symptomText,
        notes: 'Voice reported symptom'
      }
    });

    // Create notification for family
    const familyMembers = await this.prisma.careRelationship.findMany({
      where: {
        seniorId: userId,
        isActive: true
      },
      include: {
        caregiver: {
          select: {
            id: true,
            name: true
          }
        }
      }
    });

    for (const relationship of familyMembers) {
      await this.prisma.notification.create({
        data: {
          userId: relationship.caregiverId,
          title: 'Health Concern Reported',
          message: `${relationship.caregiver.name} reported: ${symptomText}`,
          type: 'health',
          priority: 'HIGH'
        }
      });
    }

    return metric;
  }

  async getMoodTrend(userId: string, days: number = 30) {
    const since = new Date();
    since.setDate(since.getDate() - days);

    return await this.prisma.healthMetric.findMany({
      where: {
        userId,
        type: 'mood',
        recordedAt: { gte: since }
      },
      orderBy: {
        recordedAt: 'asc'
      }
    });
  }

  async getVitalSignsTrend(userId: string, type: string, days: number = 30) {
    const since = new Date();
    since.setDate(since.getDate() - days);

    return await this.prisma.healthMetric.findMany({
      where: {
        userId,
        type,
        recordedAt: { gte: since }
      },
      orderBy: {
        recordedAt: 'asc'
      }
    });
  }

  async recordBloodPressure(userId: string, systolic: number, diastolic: number, notes?: string) {
    const value = JSON.stringify({ systolic, diastolic });
    
    return await this.recordHealthMetric(userId, {
      type: 'blood_pressure',
      value,
      unit: 'mmHg',
      notes
    });
  }

  async recordWeight(userId: string, weight: number, unit: string = 'lbs', notes?: string) {
    return await this.recordHealthMetric(userId, {
      type: 'weight',
      value: weight.toString(),
      unit,
      notes
    });
  }

  async recordHeartRate(userId: string, heartRate: number, notes?: string) {
    return await this.recordHealthMetric(userId, {
      type: 'heart_rate',
      value: heartRate.toString(),
      unit: 'bpm',
      notes
    });
  }

  async recordTemperature(userId: string, temperature: number, unit: string = 'F', notes?: string) {
    return await this.recordHealthMetric(userId, {
      type: 'temperature',
      value: temperature.toString(),
      unit: `°${unit}`,
      notes
    });
  }

  async recordMood(userId: string, mood: string, scale?: number, notes?: string) {
    const value = scale ? JSON.stringify({ mood, scale }) : mood;
    
    return await this.recordHealthMetric(userId, {
      type: 'mood',
      value,
      notes
    });
  }

  async getHealthSummary(userId: string) {
    const recentMetrics = await this.getRecentHealthMetrics(userId, 7);
    
    const summary = {
      totalEntries: recentMetrics.length,
      lastEntry: recentMetrics[0]?.recordedAt,
      metricTypes: [...new Set(recentMetrics.map(m => m.type))],
      recentSymptoms: recentMetrics.filter(m => m.type === 'symptom').length
    };

    return summary;
  }

  async checkHealthAlerts(userId: string) {
    const recentMetrics = await this.getRecentHealthMetrics(userId, 1);
    const alerts = [];

    for (const metric of recentMetrics) {
      if (metric.type === 'blood_pressure') {
        try {
          const bp = JSON.parse(metric.value);
          if (bp.systolic > 140 || bp.diastolic > 90) {
            alerts.push({
              type: 'high_blood_pressure',
              message: `Blood pressure reading ${bp.systolic}/${bp.diastolic} is elevated`,
              priority: 'HIGH'
            });
          }
        } catch (e) {
          // Invalid BP format
        }
      }
      
      if (metric.type === 'symptom' && metric.value.toLowerCase().includes('chest pain')) {
        alerts.push({
          type: 'chest_pain',
          message: 'Chest pain symptom reported - consider medical evaluation',
          priority: 'CRITICAL'
        });
      }
    }

    return alerts;
  }
}