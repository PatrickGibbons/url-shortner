const { nanoid } = require('nanoid');
const urlValidator = require('../utils/urlValidator');
const analyticsService = require('./analyticsService');

/**
 * URL Service
 * Handles all URL shortening business logic
 */
class URLService {
  constructor(redisClient, defaultTtl = 2592000) {
    this.redisClient = redisClient;
    this.defaultTtl = defaultTtl;
  }

  /**
   * Create a shortened URL
   * @param {string} url - The original URL to shorten
   * @param {number} ttl - Time to live in seconds (optional)
   * @returns {Promise<Object>} - Short code, short URL, original URL, expiration info
   */
  async createShortUrl(url, ttl = null) {
    // Validate URL
    if (!url) {
      throw new Error('URL is required');
    }

    if (!urlValidator.isValidUrl(url)) {
      throw new Error('Invalid URL format');
    }

    // Validate and set TTL
    const finalTtl = ttl || this.defaultTtl;
    if (typeof finalTtl !== 'number' || finalTtl <= 0) {
      throw new Error('TTL must be a positive number (seconds)');
    }

    // Generate short code
    const shortCode = nanoid(6);

    // Store URL with TTL
    await this.redisClient.setEx(`url:${shortCode}`, finalTtl, url);

    // Initialize analytics
    await analyticsService.initializeAnalytics(this.redisClient, shortCode, finalTtl);

    const expiresAt = new Date(Date.now() + finalTtl * 1000).toISOString();

    return {
      shortCode,
      originalUrl: url,
      expiresAt,
      ttl: finalTtl,
    };
  }

  /**
   * Get the original URL for a short code
   * @param {string} shortCode - The short code
   * @returns {Promise<string|null>} - The original URL or null if not found
   */
  async getOriginalUrl(shortCode) {
    return this.redisClient.get(`url:${shortCode}`);
  }

  /**
   * Get URL information
   * @param {string} shortCode - The short code
   * @returns {Promise<Object>} - URL info including expiration
   */
  async getUrlInfo(shortCode) {
    const originalUrl = await this.getOriginalUrl(shortCode);

    if (!originalUrl) {
      throw new Error('Short URL not found');
    }

    const ttl = await this.redisClient.ttl(`url:${shortCode}`);
    const expiresAt = ttl > 0 ? new Date(Date.now() + ttl * 1000).toISOString() : null;

    return {
      shortCode,
      originalUrl,
      expiresAt,
      ttl,
    };
  }

  /**
   * Delete a shortened URL and its analytics
   * @param {string} shortCode - The short code
   * @returns {Promise<boolean>} - True if deleted, false if not found
   */
  async deleteUrl(shortCode) {
    const result = await this.redisClient.del(`url:${shortCode}`);

    if (result > 0) {
      // Delete associated analytics
      await analyticsService.deleteAnalytics(this.redisClient, shortCode);
      return true;
    }

    return false;
  }

  /**
   * Check if a short code exists
   * @param {string} shortCode - The short code
   * @returns {Promise<boolean>} - True if exists, false otherwise
   */
  async exists(shortCode) {
    const result = await this.redisClient.exists(`url:${shortCode}`);
    return result === 1;
  }
}

module.exports = URLService;
