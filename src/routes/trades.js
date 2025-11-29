// backend/src/routes/trades.js
import express from 'express';
import { body, param } from 'express-validator';
import { 
  placeTrade, 
  getUserTrades, 
  getPortfolio, 
  getTradeById,
  closeTrade 
} from 'C:\Users\listi\Desktop\Nexus-platform\backend\src\controllers\tradeController.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// Размещение новой ставки
router.post('/', [
  authenticateToken,
  body('marketId')
    .isUUID()
    .withMessage('Некорректный ID рынка'),
  body('outcomeId')
    .isUUID()
    .withMessage('Некорректный ID исхода'),
  body('amount')
    .isFloat({ min: 1, max: 10000 })
    .withMessage('Сумма ставки должна быть от 1 до 10,000')
], placeTrade);

// Получение истории сделок пользователя
router.get('/user', authenticateToken, getUserTrades);

// Получение портфеля пользователя
router.get('/portfolio', authenticateToken, getPortfolio);

// Получение информации о конкретной сделке
router.get('/:id', [
  authenticateToken,
  param('id').isUUID().withMessage('Некорректный ID сделки')
], getTradeById);

// Закрытие сделки (возврат средств)
router.post('/:id/close', [
  authenticateToken,
  param('id').isUUID().withMessage('Некорректный ID сделки')
], closeTrade);

export default router;