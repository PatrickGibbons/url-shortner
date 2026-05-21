const analyticsService = require('../services/analyticsService');

/**
 * Route Handlers
 * Handles HTTP request/response logic
 */

/**
 * POST /shorten - Create a shortened URL
 */
async function handleCreateShortUrl(req, res, urlService) {
  try {
    const { url, ttl } = req.body;

    const result = await urlService.createShortUrl(url, ttl);
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const shortUrl = `${baseUrl}/${result.shortCode}`;

    res.status(201).json({
      shortCode: result.shortCode,
      shortUrl,
      originalUrl: result.originalUrl,
      expiresAt: result.expiresAt,
      ttl: result.ttl,
    });
  } catch (error) {
    handleError(res, error);
  }
}

/**
 * GET /:shortCode - Redirect to original URL and track analytics
 */
async function handleRedirect(req, res, urlService) {
  try {
    const { shortCode } = req.params;

    const originalUrl = await urlService.getOriginalUrl(shortCode);

    if (!originalUrl) {
      return res.status(404).json({ error: 'Short URL not found' });
    }

    // Track click
    await analyticsService.trackClick(urlService.redisClient, shortCode, req);

    // Redirect to original URL
    res.redirect(301, originalUrl);
  } catch (error) {
    handleError(res, error);
  }
}

/**
 * GET /info/:shortCode - Get URL information without redirecting
 */
async function handleGetUrlInfo(req, res, urlService) {
  try {
    const { shortCode } = req.params;

    const info = await urlService.getUrlInfo(shortCode);
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const shortUrl = `${baseUrl}/${shortCode}`;

    res.json({
      shortCode: info.shortCode,
      shortUrl,
      originalUrl: info.originalUrl,
      expiresAt: info.expiresAt,
      ttl: info.ttl,
    });
  } catch (error) {
    handleError(res, error);
  }
}

/**
 * GET /analytics/:shortCode - Get analytics for a shortened URL
 */
async function handleGetAnalytics(req, res, urlService) {
  try {
    const { shortCode } = req.params;

    // Check if URL exists
    const exists = await urlService.exists(shortCode);
    if (!exists) {
      return res.status(404).json({ error: 'Short URL not found' });
    }

    const analytics = await analyticsService.getAnalytics(urlService.redisClient, shortCode);

    res.json({
      shortCode,
      ...analytics,
    });
  } catch (error) {
    handleError(res, error);
  }
}

/**
 * DELETE /:shortCode - Delete a shortened URL
 */
async function handleDeleteUrl(req, res, urlService) {
  try {
    const { shortCode } = req.params;

    const deleted = await urlService.deleteUrl(shortCode);

    if (!deleted) {
      return res.status(404).json({ error: 'Short URL not found' });
    }

    res.json({ message: 'Short URL deleted successfully' });
  } catch (error) {
    handleError(res, error);
  }
}

/**
 * GET /health - Health check
 */
function handleHealthCheck(req, res) {
  res.json({ status: 'OK' });
}

/**
 * Error handler
 * Converts service errors to HTTP responses
 */
function handleError(res, error) {
  console.error('Error:', error.message);

  // Map error messages to HTTP status codes
  const errorMap = {
    'URL is required': 400,
    'Invalid URL format': 400,
    'TTL must be a positive number (seconds)': 400,
    'Short URL not found': 404,
  };

  const status = errorMap[error.message] || 500;
  const message = status === 500 ? 'Internal server error' : error.message;

  res.status(status).json({ error: message });
}

module.exports = {
  handleCreateShortUrl,
  handleRedirect,
  handleGetUrlInfo,
  handleGetAnalytics,
  handleDeleteUrl,
  handleHealthCheck,
};
