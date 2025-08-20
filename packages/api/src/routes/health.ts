import express from 'express';
import { body } from 'express-validator';
import { validateRequest } from '../middleware/validation';
import { HealthService } from '../services/healthService';

const router = express.Router();
const healthService = new HealthService();

// Get recent health metrics
router.get('/metrics', async (req, res) => {
  try {
    const userId = req.user!.id;
    const days = parseInt(req.query.days as string) || 7;
    const metrics = await healthService.getRecentHealthMetrics(userId, days);
    
    res.json({ metrics });
  } catch (error) {
    console.error('Error fetching health metrics:', error);
    res.status(500).json({ error: 'Failed to fetch health metrics' });
  }
});

// Record new health metric
router.post('/metrics',
  [
    body('type').isString().isLength({ min: 1 }),
    body('value').isString().isLength({ min: 1 }),
    body('unit').optional().isString(),
    body('notes').optional().isString()
  ],
  validateRequest,
  async (req, res) => {
    try {
      const userId = req.user!.id;
      const metric = await healthService.recordHealthMetric(userId, req.body);
      
      res.status(201).json({ 
        message: 'Health metric recorded successfully',
        metric 
      });
    } catch (error) {
      console.error('Error recording health metric:', error);
      res.status(500).json({ error: 'Failed to record health metric' });
    }
  }
);

export default router;