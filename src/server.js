// backend/src/server.js
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';

const app = express();

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json());

// Простые маршруты для теста
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    timestamp: new Date().toISOString(),
    message: 'Server is running!'
  });
});

app.get('/api/test', (req, res) => {
  res.json({ message: 'Test endpoint works!' });
});

// Простой маршрут аутентификации
app.post('/api/auth/register', (req, res) => {
  res.json({ 
    message: 'Register endpoint',
    user: { id: 1, email: req.body.email, balance: 10000 }
  });
});

app.post('/api/auth/login', (req, res) => {
  res.json({ 
    message: 'Login endpoint',
    token: 'demo-token',
    user: { id: 1, email: req.body.email, balance: 10000 }
  });
});

// Маршруты рынков
app.get('/api/markets', (req, res) => {
  res.json({
    markets: [
      {
        id: 1,
        title: "Демо рынок 1",
        category: "global",
        volume: 10000,
        status: "active"
      }
    ]
  });
});

const PORT = 5000;

app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/api/health`);
  console.log(`🧪 Test endpoint: http://localhost:${PORT}/api/test`);
});