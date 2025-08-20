import express from 'express';
import { PrismaClient } from '@prisma/client';
import { body } from 'express-validator';
import { validateRequest } from '../middleware/validation';

const router = express.Router();
const prisma = new PrismaClient();

// Get user profile
router.get('/', async (req, res) => {
  try {
    const userId = req.user!.id;
    
    const profile = await prisma.profile.findUnique({
      where: { userId }
    });
    
    res.json({ profile });
  } catch (error) {
    console.error('Error fetching profile:', error);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
});

// Update user profile
router.put('/',
  [
    body('phone').optional().isString(),
    body('address').optional().isString(),
    body('city').optional().isString(),
    body('state').optional().isString(),
    body('zipCode').optional().isString(),
    body('timezone').optional().isString(),
    body('preferredLanguage').optional().isString(),
    body('voiceSpeed').optional().isFloat({ min: 0.5, max: 2.0 })
  ],
  validateRequest,
  async (req, res) => {
    try {
      const userId = req.user!.id;
      
      const profile = await prisma.profile.upsert({
        where: { userId },
        update: req.body,
        create: {
          userId,
          ...req.body
        }
      });
      
      res.json({ 
        message: 'Profile updated successfully',
        profile 
      });
    } catch (error) {
      console.error('Error updating profile:', error);
      res.status(500).json({ error: 'Failed to update profile' });
    }
  }
);

export default router;