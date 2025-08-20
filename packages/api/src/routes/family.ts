import express from 'express';
import { PrismaClient } from '@prisma/client';
import { body } from 'express-validator';
import { validateRequest } from '../middleware/validation';
import { requireCareAccess } from '../middleware/auth';

const router = express.Router();
const prisma = new PrismaClient();

// Get care relationships
router.get('/relationships', async (req, res) => {
  try {
    const userId = req.user!.id;
    
    const relationships = await prisma.careRelationship.findMany({
      where: {
        OR: [
          { seniorId: userId },
          { caregiverId: userId }
        ],
        isActive: true
      },
      include: {
        senior: {
          select: {
            id: true,
            name: true,
            email: true
          }
        },
        caregiver: {
          select: {
            id: true,
            name: true,
            email: true
          }
        }
      }
    });
    
    res.json({ relationships });
  } catch (error) {
    console.error('Error fetching relationships:', error);
    res.status(500).json({ error: 'Failed to fetch relationships' });
  }
});

// Create care relationship
router.post('/relationships',
  [
    body('seniorId').isString().isLength({ min: 1 }),
    body('relationship').isString().isLength({ min: 1 }),
    body('permissions').isObject()
  ],
  validateRequest,
  async (req, res) => {
    try {
      const caregiverId = req.user!.id;
      const { seniorId, relationship, permissions } = req.body;

      const careRelationship = await prisma.careRelationship.create({
        data: {
          seniorId,
          caregiverId,
          relationship,
          permissions
        },
        include: {
          senior: {
            select: {
              id: true,
              name: true,
              email: true
            }
          },
          caregiver: {
            select: {
              id: true,
              name: true,
              email: true
            }
          }
        }
      });
      
      res.status(201).json({ 
        message: 'Care relationship created successfully',
        relationship: careRelationship 
      });
    } catch (error) {
      console.error('Error creating care relationship:', error);
      res.status(500).json({ error: 'Failed to create care relationship' });
    }
  }
);

export default router;