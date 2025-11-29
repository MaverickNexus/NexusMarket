// backend/src/routes/markets.js
import express from 'express';
import { body } from 'express-validator';
import { getMarkets, getMarketById, createMarket } from '../controllers/marketController.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

router.get('/', getMarkets);
router.get('/:id', getMarketById);

router.post('/', [
  authenticateToken,
  body('title').isLength({ min: 5, max: 200 }).trim(),
  body('description').optional().isLength({ max: 1000 }),
  body('category').isIn(['global', 'politics', 'economy', 'tech', 'science', 'local']),
  body('resolutionDate').isISO8601(),
  body('outcomes').isArray({ min: 2, max: 5 }),
  body('outcomes.*.option').isLength({ min: 1, max: 100 }),
  body('outcomes.*.currentMultiplier').isFloat({ min: 1.0, max: 100.0 })
], createMarket);

export default router;