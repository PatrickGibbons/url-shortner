/**
 * Analytics Service
 * Tracks clicks and analytics for shortened URLs
 */

/**
 * Initialize analytics for a new shortened URL
 */
async function initializeAnalytics(redisClient, shortCode, ttl) {
  const analyticsKey = `analytics:${shortCode}`;
  
  await redisClient.hSet(analyticsKey, {
    clicks: '0',
    createdAt: new Date().toISOString(),
    lastClickAt: '',
  });

  // Set TTL for analytics (same as URL)
  await redisClient.expire(analyticsKey, ttl);
}

/**
 * Track a click on a shortened URL
 */
async function trackClick(redisClient, shortCode, req) {
  const analyticsKey = `analytics:${shortCode}`;
  const now = Date.now();
  const clickDetailKey = `click:${shortCode}:${now}`;

  const clickData = {
    timestamp: new Date(now).toISOString(),
    userAgent: req.get('user-agent') || 'unknown',
    referer: req.get('referer') || 'direct',
    ip: req.ip || req.socket.remoteAddress || 'unknown',
  };

  await Promise.all([
    redisClient.hIncrBy(analyticsKey, 'clicks', 1),
    redisClient.hSet(analyticsKey, 'lastClickAt', new Date(now).toISOString()),
    redisClient.setEx(clickDetailKey, 7776000, JSON.stringify(clickData)),
    redisClient.zAdd(`clicks_timeline:${shortCode}`, { score: now, member: clickDetailKey }),
    redisClient.expire(`clicks_timeline:${shortCode}`, 7776000),
  ]);
}

/**
 * Get analytics for a shortened URL
 */
async function getAnalytics(redisClient, shortCode) {
  const analyticsKey = `analytics:${shortCode}`;
  const clicksTimelineKey = `clicks_timeline:${shortCode}`;

  // Get basic analytics
  const analytics = await redisClient.hGetAll(analyticsKey);

  if (!analytics || Object.keys(analytics).length === 0) {
    return {
      clicks: 0,
      createdAt: null,
      lastClickAt: null,
      clicksByHour: {},
      topReferrers: {},
      topUserAgents: {},
    };
  }

  const clickTimeline = await redisClient.zRange(clicksTimelineKey, 0, -1);

  const clicksByHour = {};
  const topReferrers = {};
  const topUserAgents = {};

  if (clickTimeline.length > 0) {
    const clickDataStrings = await redisClient.mGet(clickTimeline);
    for (const clickDataStr of clickDataStrings) {
      if (clickDataStr) {
        const clickData = JSON.parse(clickDataStr);
        const date = new Date(clickData.timestamp);
        const hourKey = date.toISOString().slice(0, 13) + ':00:00Z';

        clicksByHour[hourKey] = (clicksByHour[hourKey] || 0) + 1;
        topReferrers[clickData.referer] = (topReferrers[clickData.referer] || 0) + 1;
        topUserAgents[clickData.userAgent] = (topUserAgents[clickData.userAgent] || 0) + 1;
      }
    }
  }

  return {
    clicks: parseInt(analytics.clicks, 10),
    createdAt: analytics.createdAt,
    lastClickAt: analytics.lastClickAt || null,
    clicksByHour,
    topReferrers,
    topUserAgents,
  };
}

/**
 * Delete analytics for a shortened URL
 */
async function deleteAnalytics(redisClient, shortCode) {
  const analyticsKey = `analytics:${shortCode}`;
  const clicksTimelineKey = `clicks_timeline:${shortCode}`;

  const clickTimeline = await redisClient.zRange(clicksTimelineKey, 0, -1);

  const keysToDelete = [analyticsKey, clicksTimelineKey, ...clickTimeline];
  await redisClient.del(keysToDelete);
}

module.exports = {
  initializeAnalytics,
  trackClick,
  getAnalytics,
  deleteAnalytics,
};
