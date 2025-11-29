// backend/src/controllers/tradeController.js
import { Trade, Market, Outcome, User } from '../models/associations.js';
import { validationResult } from 'express-validator';
import { Op } from 'sequelize';

export const placeTrade = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array()
      });
    }

    const { marketId, outcomeId, amount } = req.body;

    // Проверяем существование рынка и исхода
    const market = await Market.findByPk(marketId, {
      include: [{
        model: Outcome,
        as: 'outcomes'
      }]
    });

    if (!market) {
      return res.status(404).json({
        success: false,
        error: 'Рынок не найден'
      });
    }

    if (market.status !== 'active') {
      return res.status(400).json({
        success: false,
        error: 'Торговля на этом рынке закрыта'
      });
    }

    const outcome = market.outcomes.find(o => o.id === outcomeId);
    if (!outcome) {
      return res.status(404).json({
        success: false,
        error: 'Исход не найден'
      });
    }

    // Проверяем баланс пользователя
    const user = await User.findByPk(req.user.id);
    if (user.balance < amount) {
      return res.status(400).json({
        success: false,
        error: 'Недостаточно средств на счете'
      });
    }

    // Обновляем баланс пользователя
    await user.update({
      balance: parseFloat(user.balance) - parseFloat(amount)
    });

    // Создаем сделку
    const trade = await Trade.create({
      userId: req.user.id,
      marketId,
      outcomeId,
      amount: parseFloat(amount),
      multiplier: outcome.currentMultiplier,
      potentialWin: parseFloat(amount) * outcome.currentMultiplier,
      status: 'active'
    });

    // Обновляем объем рынка и ставки по исходу
    await market.update({
      volume: parseFloat(market.volume) + parseFloat(amount),
      participantsCount: market.participantsCount + 1
    });

    await outcome.update({
      totalStake: parseFloat(outcome.totalStake) + parseFloat(amount)
    });

    // Пересчитываем множители
    await recalculateMultipliers(marketId);

    // Загружаем полные данные сделки
    const tradeWithDetails = await Trade.findByPk(trade.id, {
      include: [
        {
          model: Market,
          attributes: ['id', 'title']
        },
        {
          model: Outcome,
          attributes: ['id', 'option']
        },
        {
          model: User,
          attributes: ['id', 'username']
        }
      ]
    });

    // Отправляем уведомления через WebSocket
    const io = req.app.get('io');
    io.to(`market:${marketId}`).emit('newTrade', {
      type: 'NEW_TRADE',
      data: tradeWithDetails
    });

    // Обновляем данные рынка для всех подключенных клиентов
    const updatedMarket = await Market.findByPk(marketId, {
      include: [{
        model: Outcome,
        as: 'outcomes'
      }]
    });

    io.to(`market:${marketId}`).emit('marketUpdate', {
      type: 'MARKET_UPDATE',
      data: updatedMarket
    });

    res.json({
      success: true,
      data: tradeWithDetails,
      message: 'Ставка успешно размещена'
    });

  } catch (error) {
    console.error('Place trade error:', error);
    res.status(500).json({
      success: false,
      error: 'Ошибка при размещении ставки'
    });
  }
};

export const getUserTrades = async (req, res) => {
  try {
    const { status, page = 1, limit = 10 } = req.query;
    
    const where = { userId: req.user.id };
    if (status && status !== 'all') {
      where.status = status;
    }

    const trades = await Trade.findAndCountAll({
      where,
      include: [
        {
          model: Market,
          attributes: ['id', 'title', 'category', 'status']
        },
        {
          model: Outcome,
          attributes: ['id', 'option']
        }
      ],
      order: [['createdAt', 'DESC']],
      limit: parseInt(limit),
      offset: (page - 1) * limit
    });

    res.json({
      success: true,data: {
        trades: trades.rows,
        total: trades.count,
        page: parseInt(page),
        totalPages: Math.ceil(trades.count / limit)
      }
    });

  } catch (error) {
    console.error('Get user trades error:', error);
    res.status(500).json({
      success: false,
      error: 'Ошибка при получении истории сделок'
    });
  }
};

export const getPortfolio = async (req, res) => {
  try {
    const activeTrades = await Trade.findAll({
      where: {
        userId: req.user.id,
        status: 'active'
      },
      include: [
        {
          model: Market,
          attributes: ['id', 'title', 'resolutionDate', 'status'],
          include: [{
            model: Outcome,
            as: 'outcomes',
            attributes: ['id', 'option', 'currentMultiplier']
          }]
        },
        {
          model: Outcome,
          attributes: ['id', 'option', 'currentMultiplier']
        }
      ],
      order: [['createdAt', 'DESC']]
    });

    // Рассчитываем общую стоимость портфеля
    const portfolioValue = activeTrades.reduce((total, trade) => {
      return total + parseFloat(trade.amount);
    }, 0);

    // Рассчитываем потенциальную прибыль
    const potentialProfit = activeTrades.reduce((total, trade) => {
      return total + (parseFloat(trade.amount) * parseFloat(trade.multiplier) - parseFloat(trade.amount));
    }, 0);

    // Группируем по рынкам
    const markets = {};
    activeTrades.forEach(trade => {
      if (!markets[trade.market.id]) {
        markets[trade.market.id] = {
          market: trade.market,
          trades: [],
          totalInvestment: 0
        };
      }
      markets[trade.market.id].trades.push(trade);
      markets[trade.market.id].totalInvestment += parseFloat(trade.amount);
    });

    res.json({
      success: true,
      data: {
        activeTrades,
        portfolioValue,
        potentialProfit,
        activePositions: activeTrades.length,
        markets: Object.values(markets),
        summary: {
          totalInvested: portfolioValue,
          potentialReturn: portfolioValue + potentialProfit,
          averageMultiplier: activeTrades.length > 0 ? 
            activeTrades.reduce((sum, trade) => sum + parseFloat(trade.multiplier), 0) / activeTrades.length : 0
        }
      }
    });

  } catch (error) {
    console.error('Get portfolio error:', error);
    res.status(500).json({
      success: false,
      error: 'Ошибка при получении портфеля'
    });
  }
};

export const getTradeById = async (req, res) => {
  try {
    const { id } = req.params;

    const trade = await Trade.findByPk(id, {
      include: [
        {
          model: Market,
          attributes: ['id', 'title', 'category', 'status', 'resolvedOutcome']
        },
        {
          model: Outcome,
          attributes: ['id', 'option']
        },
        {
          model: User,
          attributes: ['id', 'username', 'rating']
        }
      ]
    });

    if (!trade) {
      return res.status(404).json({
        success: false,
        error: 'Сделка не найдена'
      });
    }

    // Проверяем, что пользователь имеет доступ к этой сделке
    if (trade.userId !== req.user.id && !req.user.isAdmin) {
      return res.status(403).json({
        success: false,
        error: 'Доступ запрещен'
      });
    }

    res.json({
      success: true,
      data: trade
    });

  } catch (error) {
    console.error('Get trade by id error:', error);
    res.status(500).json({
      success: false,
      error: 'Ошибка при получении информации о сделке'
    });
  }
};

export const closeTrade = async (req, res) => {
  try {
    const { id } = req.params;

    const trade = await Trade.findByPk(id);
    
    if (!trade) {
      return res.status(404).json({
        success: false,
        error: 'Сделка не найдена'
      });
    }

    if (trade.userId !== req.user.id) {
      return res.status(403).json({
        success: false,
        error: 'Доступ запрещен'
      });
    }

    if (trade.status !== 'active') {
      return res.status(400).json({success: false,
        error: 'Сделка уже закрыта'
      });
    }

    // Возвращаем средства пользователю
    const user = await User.findByPk(req.user.id);
    await user.update({
      balance: parseFloat(user.balance) + parseFloat(trade.amount)
    });

    // Закрываем сделку
    await trade.update({
      status: 'closed'
    });

    res.json({
      success: true,
      data: trade,
      message: 'Сделка успешно закрыта, средства возвращены'
    });

  } catch (error) {
    console.error('Close trade error:', error);
    res.status(500).json({
      success: false,
      error: 'Ошибка при закрытии сделки'
    });
  }
};

// Вспомогательная функция для пересчета множителей
async function recalculateMultipliers(marketId) {
  try {
    const market = await Market.findByPk(marketId, {
      include: [{
        model: Outcome,
        as: 'outcomes'
      }]
    });

    const totalVolume = market.outcomes.reduce((sum, outcome) => {
      return sum + parseFloat(outcome.totalStake);
    }, 0);

    // Обновляем множители для каждого исхода
    const updatePromises = market.outcomes.map(async (outcome) => {
      const probability = totalVolume > 0 ? parseFloat(outcome.totalStake) / totalVolume : 0;
      const multiplier = probability > 0 ? Math.max(1.0, 1 / probability) : 1.0;
      
      return outcome.update({
        currentMultiplier: Math.round(multiplier * 100) / 100
      });
    });

    await Promise.all(updatePromises);

  } catch (error) {
    console.error('Recalculate multipliers error:', error);
    throw error;
  }
}