import { PrismaClient } from '@prisma/client';
import { AppointmentService } from './appointmentService';
import { MedicationService } from './medicationService';
import { EmergencyService } from './emergencyService';
import { HealthService } from './healthService';

interface VoiceCommandInput {
  text: string;
  intent?: string;
  confidence?: number;
  userId: string;
}

interface VoiceCommandResult {
  message: string;
  priority: 'low' | 'medium' | 'high';
  success: boolean;
  intent: string;
  actionType?: string;
  data?: any;
}

export class VoiceCommandProcessor {
  private prisma: PrismaClient;
  private appointmentService: AppointmentService;
  private medicationService: MedicationService;
  private emergencyService: EmergencyService;
  private healthService: HealthService;

  constructor() {
    this.prisma = new PrismaClient();
    this.appointmentService = new AppointmentService();
    this.medicationService = new MedicationService();
    this.emergencyService = new EmergencyService();
    this.healthService = new HealthService();
  }

  async processCommand(input: VoiceCommandInput): Promise<VoiceCommandResult> {
    const { text, userId } = input;
    // Always reclassify intent on backend for better accuracy
    const intent = this.classifyIntent(text);
    console.log(`🤖 Backend classifying "${text}" as intent: ${intent}`);
    
    try {
      switch (intent) {
        case 'medication':
          return await this.handleMedicationCommand(text, userId);
        
        case 'appointment':
          return await this.handleAppointmentCommand(text, userId);
        
        case 'emergency':
          return await this.handleEmergencyCommand(text, userId);
        
        case 'health':
          return await this.handleHealthCommand(text, userId);
        
        case 'daily':
          return await this.handleDailyCommand(text, userId);
        
        case 'social':
          return await this.handleSocialCommand(text, userId);
        
        default:
          return await this.handleGeneralCommand(text, userId);
      }
    } catch (error) {
      console.error('Error processing voice command:', error);
      return {
        message: 'I\'m sorry, I encountered an error. Please try again or ask for help.',
        priority: 'medium',
        success: false,
        intent
      };
    }
  }

  private classifyIntent(text: string): string {
    const normalizedText = text.toLowerCase();
    
    const intentPatterns = {
      medication: /\b(medication|medicine|pill|pills|take my|remind me to take|what pills|what medication|when should i take|did i take|have i taken|my pills|my medicine|dose|dosage|prescription|meds|tablet|capsule|drug|medical|pharmacy|refill)\b/,
      
      appointment: /\b(appointment|doctor|visit|schedule|when is my|do i have|medical appointment|see the doctor|next appointment|upcoming appointment|physician|clinic|checkup|exam|meeting|hospital|dentist|specialist)\b/,
      
      emergency: /\b(help|emergency|call 911|i fell|chest pain|cant breathe|dizzy|call my daughter|call my son|urgent|crisis|ambulance|fire|police|hurt|injured|accident|stroke|heart attack)\b/,
      
      health: /\b(how do i feel|blood pressure|weight|temperature|symptoms|pain|not feeling well|sick|headache|fever|nausea|tired|dizzy|weak|sore|ache|wellness|health|feeling|mood|energy)\b/,
      
      daily: /\b(what time|time is|time now|what is the time|current time|tell me the time|can you give me the time|clock|weather|news|remind me to|what day is it|what date|what should i do|schedule|calendar|today|tomorrow|yesterday|morning|afternoon|evening|night)\b/,
      
      social: /\b(call|phone|message|text|talk to|contact|family|lonely|chat|video call|speak with|reach out|communicate|connect|conversation|discussion|visit|see)\b/
    };

    for (const [intent, pattern] of Object.entries(intentPatterns)) {
      if (pattern.test(normalizedText)) {
        return intent;
      }
    }
    
    return 'general';
  }

  private async handleMedicationCommand(text: string, userId: string): Promise<VoiceCommandResult> {
    const normalizedText = text.toLowerCase();
    
    if (normalizedText.includes('what pills') || normalizedText.includes('what medication')) {
      const medications = await this.medicationService.getCurrentMedications(userId);
      
      if (medications.length === 0) {
        return {
          message: 'You don\'t have any medications scheduled for today.',
          priority: 'low',
          success: true,
          intent: 'medication'
        };
      }

      const medicationList = medications.map(med => 
        `${med.medication.name} ${med.medication.dosage}`
      ).join(', ');

      return {
        message: `Your current medications are: ${medicationList}`,
        priority: 'medium',
        success: true,
        intent: 'medication',
        data: medications
      };
    }

    if (normalizedText.includes('did i take') || normalizedText.includes('have i taken')) {
      const todayDoses = await this.medicationService.getTodaysDoses(userId);
      const pendingDoses = todayDoses.filter(dose => !dose.takenTime && !dose.skipped);
      
      if (pendingDoses.length === 0) {
        return {
          message: 'Great! You\'ve taken all your medications for today.',
          priority: 'low',
          success: true,
          intent: 'medication'
        };
      }

      const pendingMeds = pendingDoses.map(dose => 
        dose.medicationSchedule.medication.name
      ).join(', ');

      return {
        message: `You still need to take: ${pendingMeds}`,
        priority: 'high',
        success: true,
        intent: 'medication',
        data: pendingDoses
      };
    }

    if (normalizedText.includes('remind me') || normalizedText.includes('time to take')) {
      const nextDose = await this.medicationService.getNextDose(userId);
      
      if (!nextDose) {
        return {
          message: 'You don\'t have any medications scheduled for today.',
          priority: 'low',
          success: true,
          intent: 'medication'
        };
      }

      const timeUntil = this.getTimeUntilDose(nextDose.scheduledTime);
      return {
        message: `Your next medication is ${nextDose.medicationSchedule.medication.name} in ${timeUntil}.`,
        priority: 'medium',
        success: true,
        intent: 'medication',
        data: nextDose
      };
    }

    return {
      message: 'I can help you with your medications. You can ask me what pills you take, if you\'ve taken them today, or when your next dose is due.',
      priority: 'medium',
      success: true,
      intent: 'medication'
    };
  }

  private async handleAppointmentCommand(text: string, userId: string): Promise<VoiceCommandResult> {
    const normalizedText = text.toLowerCase();
    
    if (normalizedText.includes('when is my') || normalizedText.includes('do i have')) {
      const upcomingAppointments = await this.appointmentService.getUpcomingAppointments(userId, 7);
      
      if (upcomingAppointments.length === 0) {
        return {
          message: 'You don\'t have any appointments scheduled for the next week.',
          priority: 'low',
          success: true,
          intent: 'appointment'
        };
      }

      const nextAppointment = upcomingAppointments[0];
      const appointmentDate = new Date(nextAppointment.appointmentDate);
      const timeUntil = this.getTimeUntilAppointment(appointmentDate);

      return {
        message: `Your next appointment is ${nextAppointment.title} with ${nextAppointment.providerName || 'your doctor'} ${timeUntil}.`,
        priority: 'medium',
        success: true,
        intent: 'appointment',
        data: upcomingAppointments
      };
    }

    return {
      message: 'I can help you check your upcoming appointments. Just ask "when is my next appointment" or "do I have any appointments today".',
      priority: 'medium',
      success: true,
      intent: 'appointment'
    };
  }

  private async handleEmergencyCommand(text: string, userId: string): Promise<VoiceCommandResult> {
    const normalizedText = text.toLowerCase();
    
    // Critical emergency keywords
    if (normalizedText.includes('911') || normalizedText.includes('emergency') || 
        normalizedText.includes('chest pain') || normalizedText.includes('cant breathe')) {
      
      await this.emergencyService.triggerEmergencyAlert(userId, text);
      
      return {
        message: 'I\'m calling for emergency help right now. Stay calm and try to stay on the line.',
        priority: 'high',
        success: true,
        intent: 'emergency',
        actionType: 'emergency_call'
      };
    }

    // Family contact requests
    if (normalizedText.includes('call my') && (normalizedText.includes('daughter') || 
        normalizedText.includes('son') || normalizedText.includes('family'))) {
      
      const emergencyContacts = await this.emergencyService.getEmergencyContacts(userId);
      
      if (emergencyContacts.length === 0) {
        return {
          message: 'I don\'t have any emergency contacts set up for you. Let me help you add some.',
          priority: 'medium',
          success: false,
          intent: 'emergency'
        };
      }

      await this.emergencyService.contactFamily(userId, 'Voice request for help');
      
      return {
        message: 'I\'m contacting your family members now. They should call you shortly.',
        priority: 'high',
        success: true,
        intent: 'emergency',
        actionType: 'family_contact'
      };
    }

    // General help request
    if (normalizedText.includes('help') || normalizedText.includes('i fell')) {
      await this.emergencyService.logHelpRequest(userId, text);
      
      return {
        message: 'I\'m here to help. I\'ve notified your family. Are you hurt? Do you need me to call 911?',
        priority: 'high',
        success: true,
        intent: 'emergency',
        actionType: 'help_request'
      };
    }

    return {
      message: 'If this is an emergency, say "call 911". I can also contact your family if you say "call my daughter" or "call my family".',
      priority: 'medium',
      success: true,
      intent: 'emergency'
    };
  }

  private async handleHealthCommand(text: string, userId: string): Promise<VoiceCommandResult> {
    const normalizedText = text.toLowerCase();
    
    if (normalizedText.includes('how do i feel') || normalizedText.includes('how am i')) {
      const recentMetrics = await this.healthService.getRecentHealthMetrics(userId);
      
      if (recentMetrics.length === 0) {
        return {
          message: 'I don\'t have any recent health information. Would you like to record how you\'re feeling today?',
          priority: 'medium',
          success: true,
          intent: 'health'
        };
      }

      return {
        message: 'Based on your recent check-ins, you\'ve been doing well. Would you like to record how you\'re feeling right now?',
        priority: 'medium',
        success: true,
        intent: 'health',
        data: recentMetrics
      };
    }

    if (normalizedText.includes('blood pressure') || normalizedText.includes('weight') || 
        normalizedText.includes('temperature')) {
      
      return {
        message: 'I can help you record your health measurements. What would you like to record today?',
        priority: 'medium',
        success: true,
        intent: 'health',
        actionType: 'health_recording'
      };
    }

    if (normalizedText.includes('pain') || normalizedText.includes('not feeling well')) {
      await this.healthService.recordSymptom(userId, text);
      
      return {
        message: 'I\'ve recorded that you\'re not feeling well. I\'ll let your family know. Do you need me to help you contact your doctor?',
        priority: 'high',
        success: true,
        intent: 'health',
        actionType: 'symptom_alert'
      };
    }

    return {
      message: 'I can help you track your health. You can tell me about symptoms, record measurements, or ask how you\'ve been feeling.',
      priority: 'medium',
      success: true,
      intent: 'health'
    };
  }

  private async handleDailyCommand(text: string, userId: string): Promise<VoiceCommandResult> {
    const normalizedText = text.toLowerCase();
    
    // Enhanced time query patterns - much more comprehensive
    const timePatterns = [
      'what time', 'time is', 'time now', 'what is the time', 'current time', 
      'tell me the time', 'can you give me the time', 'what\'s the time',
      'do you know what time', 'could you tell me the time', 'time please',
      'what time is it', 'can you tell me what time', 'i need to know the time',
      'show me the time', 'display the time', 'check the time'
    ];
    
    if (timePatterns.some(pattern => normalizedText.includes(pattern))) {
      const now = new Date();
      const timeString = now.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      });
      
      return {
        message: `It's ${timeString}.`,
        priority: 'low',
        success: true,
        intent: 'daily'
      };
    }

    if (normalizedText.includes('weather')) {
      // This would integrate with a weather API
      return {
        message: 'Today is partly cloudy with a high of 72 degrees. It\'s a beautiful day!',
        priority: 'low',
        success: true,
        intent: 'daily',
        actionType: 'weather_check'
      };
    }

    if (normalizedText.includes('news')) {
      return {
        message: 'Would you like me to read you the latest news headlines?',
        priority: 'low',
        success: true,
        intent: 'daily',
        actionType: 'news_check'
      };
    }

    // Enhanced date query patterns
    const datePatterns = [
      'what day', 'what date', 'today is', 'date today', 'what\'s today',
      'what day is it', 'what\'s the date', 'tell me the date', 'current date',
      'what date is it', 'can you tell me what day', 'what day of the week',
      'show me the date', 'i need to know the date'
    ];
    
    if (datePatterns.some(pattern => normalizedText.includes(pattern))) {
      const today = new Date();
      const dayString = today.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric'
      });
      
      return {
        message: `Today is ${dayString}.`,
        priority: 'low',
        success: true,
        intent: 'daily'
      };
    }

    return {
      message: 'I can tell you the time, weather, news, or what day it is. What would you like to know?',
      priority: 'low',
      success: true,
      intent: 'daily'
    };
  }

  private async handleSocialCommand(text: string, userId: string): Promise<VoiceCommandResult> {
    const normalizedText = text.toLowerCase();
    
    if (normalizedText.includes('call') || normalizedText.includes('contact')) {
      const emergencyContacts = await this.emergencyService.getEmergencyContacts(userId);
      
      if (emergencyContacts.length === 0) {
        return {
          message: 'I don\'t have any contacts set up for you. Let me help you add some family members.',
          priority: 'medium',
          success: false,
          intent: 'social'
        };
      }

      return {
        message: 'Who would you like me to call? I can contact your family members for you.',
        priority: 'medium',
        success: true,
        intent: 'social',
        actionType: 'contact_family',
        data: emergencyContacts
      };
    }

    if (normalizedText.includes('lonely') || normalizedText.includes('talk')) {
      return {
        message: 'I\'m here to chat with you. Would you like me to call one of your family members, or shall we talk for a while?',
        priority: 'medium',
        success: true,
        intent: 'social',
        actionType: 'companionship'
      };
    }

    return {
      message: 'I can help you stay connected with your family and friends. Just let me know who you\'d like to contact.',
      priority: 'medium',
      success: true,
      intent: 'social'
    };
  }

  private async handleGeneralCommand(text: string, userId: string): Promise<VoiceCommandResult> {
    const normalizedText = text.toLowerCase();
    
    // Greetings
    if (normalizedText.includes('hello') || normalizedText.includes('hi') || 
        normalizedText.includes('good morning') || normalizedText.includes('good afternoon')) {
      
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { name: true }
      });

      const greeting = this.getTimeBasedGreeting();
      
      return {
        message: `${greeting}, ${user?.name || 'there'}! How can I help you today?`,
        priority: 'low',
        success: true,
        intent: 'general'
      };
    }

    // Thank you
    if (normalizedText.includes('thank you') || normalizedText.includes('thanks')) {
      return {
        message: 'You\'re very welcome! I\'m always happy to help.',
        priority: 'low',
        success: true,
        intent: 'general'
      };
    }

    // Help request
    if (normalizedText.includes('what can you do') || normalizedText.includes('help me')) {
      return {
        message: 'I can help you with your medications, appointments, health check-ins, calling family, and daily tasks like checking the weather. Just speak naturally and tell me what you need!',
        priority: 'medium',
        success: true,
        intent: 'general'
      };
    }

    // Default response
    return {
      message: 'I\'m not sure I understood that. You can ask me about your medications, appointments, or say things like "call my family" or "what time is it".',
      priority: 'medium',
      success: false,
      intent: 'general'
    };
  }

  private getTimeBasedGreeting(): string {
    const hour = new Date().getHours();
    
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  }

  private getTimeUntilDose(scheduledTime: Date): string {
    const now = new Date();
    const diffMs = scheduledTime.getTime() - now.getTime();
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffMinutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    
    if (diffHours > 0) {
      return `${diffHours} hour${diffHours > 1 ? 's' : ''} and ${diffMinutes} minute${diffMinutes > 1 ? 's' : ''}`;
    }
    
    return `${diffMinutes} minute${diffMinutes > 1 ? 's' : ''}`;
  }

  private getTimeUntilAppointment(appointmentDate: Date): string {
    const now = new Date();
    const diffMs = appointmentDate.getTime() - now.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    const diffHours = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    
    if (diffDays > 0) {
      return `in ${diffDays} day${diffDays > 1 ? 's' : ''}`;
    }
    
    if (diffHours > 0) {
      return `in ${diffHours} hour${diffHours > 1 ? 's' : ''}`;
    }
    
    return 'today';
  }
}