require('dotenv').config();
const express = require('express');
const { createClient } = require('redis');
const URLService = require('./services/urlService');
const setupRoutes = require('./routes');

const app = express();
const PORT = process.env.PORT || 3000;
const DEFAULT_TTL = parseInt(process.env.DEFAULT_TTL || '2592000', 10); // 30 days in seconds

// Redis client setup
const redisClient = createClient({
  socket: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
  },
});

redisClient.on('error', (err) => console.error('Redis Client Error', err));
redisClient.on('connect', () => console.log('Connected to Redis'));

// Middleware
app.use(express.json());

// Initialize URL service
const urlService = new URLService(redisClient, DEFAULT_TTL);

// Setup routes
setupRoutes(app, urlService);

// Export app and redisClient for testing
module.exports = { app, redisClient };

// Start server
const startServer = async () => {
  try {
    await redisClient.connect();
    app.listen(PORT, () => {
      console.log(`URL Shortener running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

// Only start if not in test environment
if (process.env.NODE_ENV !== 'test') {
  startServer();
}

// Graceful shutdown
const shutdown = async () => {
  console.log('Shutting down gracefully...');
  await redisClient.quit();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
