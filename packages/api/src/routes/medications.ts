import express from 'express';
import { PrismaClient } from '@prisma/client';
import { body } from 'express-validator';
import { validateRequest } from '../middleware/validation';
import { requireCareAccess } from '../middleware/auth';
import { MedicationService } from '../services/medicationService';

const router = express.Router();
const prisma = new PrismaClient();
const medicationService = new MedicationService();

// Get current medications for a user
router.get('/', async (req, res) => {
  try {
    const userId = req.user!.id;
    const medications = await medicationService.getCurrentMedications(userId);
    
    res.json({ medications });
  } catch (error) {
    console.error('Error fetching medications:', error);
    res.status(500).json({ error: 'Failed to fetch medications' });
  }
});

// Get medications for a senior (family access)
router.get('/senior/:seniorId', requireCareAccess, async (req, res) => {
  try {
    const { seniorId } = req.params;
    const medications = await medicationService.getCurrentMedications(seniorId);
    
    res.json({ medications });
  } catch (error) {
    console.error('Error fetching senior medications:', error);
    res.status(500).json({ error: 'Failed to fetch medications' });
  }
});

// Get today's medication doses
router.get('/today', async (req, res) => {
  try {
    const userId = req.user!.id;
    const doses = await medicationService.getTodaysDoses(userId);
    
    res.json({ doses });
  } catch (error) {
    console.error('Error fetching today\'s doses:', error);
    res.status(500).json({ error: 'Failed to fetch today\'s doses' });
  }
});

// Get next dose
router.get('/next', async (req, res) => {
  try {
    const userId = req.user!.id;
    const nextDose = await medicationService.getNextDose(userId);
    
    res.json({ nextDose });
  } catch (error) {
    console.error('Error fetching next dose:', error);
    res.status(500).json({ error: 'Failed to fetch next dose' });
  }
});

// Mark dose as taken
router.post('/doses/:doseId/taken',
  [
    body('notes').optional().isString()
  ],
  validateRequest,
  async (req, res) => {
    try {
      const { doseId } = req.params;
      const { notes } = req.body;
      const userId = req.user!.id;

      const result = await medicationService.markDoseTaken(doseId, userId);
      
      if (result.count === 0) {
        return res.status(404).json({ error: 'Dose not found or access denied' });
      }

      // Notify family members
      const familyMembers = await prisma.careRelationship.findMany({
        where: {
          seniorId: userId,
          isActive: true
        }
      });

      for (const relationship of familyMembers) {
        await prisma.notification.create({
          data: {
            userId: relationship.caregiverId,
            title: 'Medication Taken',
            message: `Medication dose taken successfully${notes ? ': ' + notes : ''}`,
            type: 'medication',
            priority: 'LOW'
          }
        });
      }

      res.json({ message: 'Dose marked as taken successfully' });
    } catch (error) {
      console.error('Error marking dose as taken:', error);
      res.status(500).json({ error: 'Failed to mark dose as taken' });
    }
  }
);

// Skip dose
router.post('/doses/:doseId/skip',
  [
    body('reason').optional().isString()
  ],
  validateRequest,
  async (req, res) => {
    try {
      const { doseId } = req.params;
      const { reason } = req.body;
      const userId = req.user!.id;

      const result = await medicationService.skipDose(doseId, userId, reason);
      
      if (result.count === 0) {
        return res.status(404).json({ error: 'Dose not found or access denied' });
      }

      // Notify family members about skipped dose
      const familyMembers = await prisma.careRelationship.findMany({
        where: {
          seniorId: userId,
          isActive: true
        }
      });

      for (const relationship of familyMembers) {
        await prisma.notification.create({
          data: {
            userId: relationship.caregiverId,
            title: 'Medication Skipped',
            message: `Medication dose was skipped${reason ? ': ' + reason : ''}`,
            type: 'medication',
            priority: 'MEDIUM'
          }
        });
      }

      res.json({ message: 'Dose marked as skipped' });
    } catch (error) {
      console.error('Error skipping dose:', error);
      res.status(500).json({ error: 'Failed to skip dose' });
    }
  }
);

// Create new medication schedule
router.post('/schedule',
  [
    body('medicationName').isString().isLength({ min: 1 }),
    body('dosage').isString().isLength({ min: 1 }),
    body('frequency').isIn(['DAILY', 'TWICE_DAILY', 'THREE_TIMES_DAILY', 'WEEKLY', 'AS_NEEDED', 'CUSTOM']),
    body('times').isArray().withMessage('Times must be an array'),
    body('startDate').isISO8601(),
    body('endDate').optional().isISO8601(),
    body('instructions').optional().isString()
  ],
  validateRequest,
  async (req, res) => {
    try {
      const { medicationName, dosage, frequency, times, startDate, endDate, instructions } = req.body;
      const userId = req.user!.id;

      // Create or find medication
      let medication = await prisma.medication.findFirst({
        where: {
          name: medicationName,
          dosage: dosage
        }
      });

      if (!medication) {
        medication = await prisma.medication.create({
          data: {
            name: medicationName,
            dosage: dosage
          }
        });
      }

      // Create medication schedule
      const schedule = await prisma.medicationSchedule.create({
        data: {
          userId,
          medicationId: medication.id,
          frequency,
          times,
          startDate: new Date(startDate),
          endDate: endDate ? new Date(endDate) : null,
          instructions
        },
        include: {
          medication: true
        }
      });

      res.status(201).json({ 
        message: 'Medication schedule created successfully',
        schedule 
      });
    } catch (error) {
      console.error('Error creating medication schedule:', error);
      res.status(500).json({ error: 'Failed to create medication schedule' });
    }
  }
);

// Update medication schedule
router.put('/schedule/:scheduleId',
  [
    body('frequency').optional().isIn(['DAILY', 'TWICE_DAILY', 'THREE_TIMES_DAILY', 'WEEKLY', 'AS_NEEDED', 'CUSTOM']),
    body('times').optional().isArray(),
    body('instructions').optional().isString(),
    body('isActive').optional().isBoolean()
  ],
  validateRequest,
  async (req, res) => {
    try {
      const { scheduleId } = req.params;
      const userId = req.user!.id;
      const updates = req.body;

      const result = await prisma.medicationSchedule.updateMany({
        where: {
          id: scheduleId,
          userId
        },
        data: updates
      });

      if (result.count === 0) {
        return res.status(404).json({ error: 'Medication schedule not found or access denied' });
      }

      res.json({ message: 'Medication schedule updated successfully' });
    } catch (error) {
      console.error('Error updating medication schedule:', error);
      res.status(500).json({ error: 'Failed to update medication schedule' });
    }
  }
);

// Delete medication schedule
router.delete('/schedule/:scheduleId', async (req, res) => {
  try {
    const { scheduleId } = req.params;
    const userId = req.user!.id;

    const result = await prisma.medicationSchedule.updateMany({
      where: {
        id: scheduleId,
        userId
      },
      data: {
        isActive: false
      }
    });

    if (result.count === 0) {
      return res.status(404).json({ error: 'Medication schedule not found or access denied' });
    }

    res.json({ message: 'Medication schedule deleted successfully' });
  } catch (error) {
    console.error('Error deleting medication schedule:', error);
    res.status(500).json({ error: 'Failed to delete medication schedule' });
  }
});

export default router;