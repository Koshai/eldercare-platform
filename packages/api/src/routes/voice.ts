import express from 'express';
import { PrismaClient } from '@prisma/client';
import { VoiceCommandProcessor } from '../services/voiceCommandProcessor';
import { authenticateUser } from '../middleware/auth';
import { validateRequest } from '../middleware/validation';
import { body } from 'express-validator';

const router = express.Router();
const prisma = new PrismaClient();
const voiceProcessor = new VoiceCommandProcessor();

// Log voice command
router.post('/commands',
  authenticateUser,
  [
    body('command').isString().isLength({ min: 1, max: 500 }),
    body('intent').isString().optional(),
    body('confidence').optional().custom((value) => {
      if (value === null || value === undefined) return true;
      if (typeof value === 'number' && value >= 0 && value <= 1) return true;
      throw new Error('Confidence must be a number between 0 and 1');
    }),
  ],
  validateRequest,
  async (req, res) => {
    try {
      const { command, intent, confidence } = req.body;
      const userId = req.user!.id;

      const voiceCommand = await prisma.voiceCommand.create({
        data: {
          userId,
          command,
          intent: intent || 'unknown',
          confidence: confidence || 0,
          successful: true,
        }
      });

      res.json({ success: true, id: voiceCommand.id });
    } catch (error) {
      console.error('Error logging voice command:', error);
      res.status(500).json({ error: 'Failed to log command' });
    }
  }
);

// Process voice command
router.post('/process',
  authenticateUser,
  [
    body('text').isString().isLength({ min: 1, max: 500 }),
    body('intent').isString().optional(),
    body('confidence').optional().custom((value) => {
      if (value === null || value === undefined) return true;
      if (typeof value === 'number' && value >= 0 && value <= 1) return true;
      throw new Error('Confidence must be a number between 0 and 1');
    }),
  ],
  validateRequest,
  async (req, res) => {
    try {
      const { text, intent, confidence } = req.body;
      const userId = req.user!.id;

      // Process the command
      const result = await voiceProcessor.processCommand({
        text,
        intent,
        confidence,
        userId
      });

      // Log the command
      await prisma.voiceCommand.create({
        data: {
          userId,
          command: text,
          intent: result.intent,
          response: result.message,
          confidence: confidence || 0,
          successful: result.success,
        }
      });

      res.json({
        message: result.message,
        priority: result.priority,
        action: result.actionType,
        data: result.data
      });
    } catch (error) {
      console.error('Error processing voice command:', error);
      res.status(500).json({ 
        message: 'I\'m sorry, I couldn\'t process that request. Please try again.',
        priority: 'medium'
      });
    }
  }
);

// Get voice command history
router.get('/history',
  authenticateUser,
  async (req, res) => {
    try {
      const userId = req.user!.id;
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 50;
      const skip = (page - 1) * limit;

      const commands = await prisma.voiceCommand.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          command: true,
          intent: true,
          response: true,
          confidence: true,
          successful: true,
          createdAt: true,
        }
      });

      const total = await prisma.voiceCommand.count({
        where: { userId }
      });

      res.json({
        commands,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      });
    } catch (error) {
      console.error('Error fetching voice history:', error);
      res.status(500).json({ error: 'Failed to fetch command history' });
    }
  }
);

// Voice analytics for family members
router.get('/analytics/:seniorId',
  authenticateUser,
  async (req, res) => {
    try {
      const { seniorId } = req.params;
      const userId = req.user!.id;

      // Verify caregiver relationship
      const relationship = await prisma.careRelationship.findFirst({
        where: {
          seniorId,
          caregiverId: userId,
          isActive: true
        }
      });

      if (!relationship) {
        return res.status(403).json({ error: 'Access denied' });
      }

      // Get analytics data
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const [commandCount, intentBreakdown, dailyUsage] = await Promise.all([
        // Total commands in last 30 days
        prisma.voiceCommand.count({
          where: {
            userId: seniorId,
            createdAt: { gte: thirtyDaysAgo }
          }
        }),

        // Intent breakdown
        prisma.voiceCommand.groupBy({
          by: ['intent'],
          where: {
            userId: seniorId,
            createdAt: { gte: thirtyDaysAgo }
          },
          _count: { intent: true }
        }),

        // Daily usage
        prisma.$queryRaw`
          SELECT DATE(created_at) as date, COUNT(*) as count
          FROM voice_commands
          WHERE user_id = ${seniorId}
            AND created_at >= ${thirtyDaysAgo}
          GROUP BY DATE(created_at)
          ORDER BY date
        `
      ]);

      res.json({
        totalCommands: commandCount,
        intentBreakdown: intentBreakdown.map(item => ({
          intent: item.intent,
          count: item._count.intent
        })),
        dailyUsage
      });
    } catch (error) {
      console.error('Error fetching voice analytics:', error);
      res.status(500).json({ error: 'Failed to fetch analytics' });
    }
  }
);

export default router;