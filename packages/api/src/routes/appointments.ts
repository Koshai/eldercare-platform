import express from 'express';
import { PrismaClient } from '@prisma/client';
import { body } from 'express-validator';
import { validateRequest } from '../middleware/validation';
import { requireCareAccess } from '../middleware/auth';
import { AppointmentService } from '../services/appointmentService';

const router = express.Router();
const prisma = new PrismaClient();
const appointmentService = new AppointmentService();

// Get upcoming appointments
router.get('/', async (req, res) => {
  try {
    const userId = req.user!.id;
    const days = parseInt(req.query.days as string) || 30;
    const appointments = await appointmentService.getUpcomingAppointments(userId, days);
    
    res.json({ appointments });
  } catch (error) {
    console.error('Error fetching appointments:', error);
    res.status(500).json({ error: 'Failed to fetch appointments' });
  }
});

// Get today's appointments
router.get('/today', async (req, res) => {
  try {
    const userId = req.user!.id;
    const appointments = await appointmentService.getTodaysAppointments(userId);
    
    res.json({ appointments });
  } catch (error) {
    console.error('Error fetching today\'s appointments:', error);
    res.status(500).json({ error: 'Failed to fetch today\'s appointments' });
  }
});

// Create new appointment
router.post('/',
  [
    body('title').isString().isLength({ min: 1 }),
    body('appointmentDate').isISO8601(),
    body('duration').optional().isInt({ min: 15, max: 480 }),
    body('location').optional().isString(),
    body('providerName').optional().isString(),
    body('providerPhone').optional().isString(),
    body('description').optional().isString()
  ],
  validateRequest,
  async (req, res) => {
    try {
      const userId = req.user!.id;
      const appointmentData = {
        ...req.body,
        appointmentDate: new Date(req.body.appointmentDate)
      };

      const appointment = await appointmentService.createAppointment(userId, appointmentData);
      
      res.status(201).json({ 
        message: 'Appointment created successfully',
        appointment 
      });
    } catch (error) {
      console.error('Error creating appointment:', error);
      res.status(500).json({ error: 'Failed to create appointment' });
    }
  }
);

export default router;