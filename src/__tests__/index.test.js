const request = require('supertest');
const { app, redisClient } = require('../index');

describe('URL Shortener API', () => {
  beforeAll(async () => {
    // Connect to Redis before tests
    if (!redisClient.isOpen) {
      await redisClient.connect();
    }
  });

  afterEach(async () => {
    // Clean up Redis after each test
    const keys = await redisClient.keys('*');
    if (keys.length > 0) {
      await redisClient.del(keys);
    }
  });

  afterAll(async () => {
    // Close Redis connection after all tests
    await redisClient.quit();
  });

  describe('POST /shorten', () => {
    it('should create a shortened URL', async () => {
      const response = await request(app)
        .post('/shorten')
        .send({ url: 'https://www.example.com/very/long/url' });

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('shortCode');
      expect(response.body).toHaveProperty('shortUrl');
      expect(response.body).toHaveProperty('originalUrl');
      expect(response.body).toHaveProperty('expiresAt');
      expect(response.body).toHaveProperty('ttl');
      expect(response.body.originalUrl).toBe('https://www.example.com/very/long/url');
      expect(response.body.shortCode).toHaveLength(6);
    });

    it('should create a shortened URL with custom TTL', async () => {
      const customTtl = 3600; // 1 hour
      const response = await request(app)
        .post('/shorten')
        .send({ url: 'https://www.example.com', ttl: customTtl });

      expect(response.status).toBe(201);
      expect(response.body.ttl).toBe(customTtl);
    });

    it('should reject request without URL', async () => {
      const response = await request(app)
        .post('/shorten')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('URL is required');
    });

    it('should reject invalid URL format', async () => {
      const response = await request(app)
        .post('/shorten')
        .send({ url: 'not-a-valid-url' });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid URL format');
    });

    it('should reject invalid TTL', async () => {
      const response = await request(app)
        .post('/shorten')
        .send({ url: 'https://www.example.com', ttl: -100 });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('TTL must be a positive number (seconds)');
    });

    it('should generate unique short codes', async () => {
      const response1 = await request(app)
        .post('/shorten')
        .send({ url: 'https://www.example.com/url1' });

      const response2 = await request(app)
        .post('/shorten')
        .send({ url: 'https://www.example.com/url2' });

      expect(response1.body.shortCode).not.toBe(response2.body.shortCode);
    });
  });

  describe('GET /info/:shortCode', () => {
    it('should retrieve URL information', async () => {
      // Create a shortened URL
      const createResponse = await request(app)
        .post('/shorten')
        .send({ url: 'https://www.example.com/test' });

      const shortCode = createResponse.body.shortCode;

      // Get info
      const response = await request(app).get(`/info/${shortCode}`);

      expect(response.status).toBe(200);
      expect(response.body.shortCode).toBe(shortCode);
      expect(response.body.originalUrl).toBe('https://www.example.com/test');
      expect(response.body).toHaveProperty('expiresAt');
      expect(response.body).toHaveProperty('ttl');
    });

    it('should return 404 for non-existent short code', async () => {
      const response = await request(app).get('/info/nonexistent');

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Short URL not found');
    });
  });

  describe('GET /:shortCode (redirect)', () => {
    it('should redirect to original URL', async () => {
      // Create a shortened URL
      const createResponse = await request(app)
        .post('/shorten')
        .send({ url: 'https://www.example.com/redirect-test' });

      const shortCode = createResponse.body.shortCode;

      // Redirect
      const response = await request(app)
        .get(`/${shortCode}`)
        .redirects(0); // Don't follow redirects

      expect(response.status).toBe(301);
      expect(response.headers.location).toBe('https://www.example.com/redirect-test');
    });

    it('should return 404 for non-existent short code', async () => {
      const response = await request(app).get('/nonexistent');

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Short URL not found');
    });

    it('should track click analytics', async () => {
      // Create a shortened URL
      const createResponse = await request(app)
        .post('/shorten')
        .send({ url: 'https://www.example.com/analytics-test' });

      const shortCode = createResponse.body.shortCode;

      // Make a click
      await request(app)
        .get(`/${shortCode}`)
        .redirects(0);

      // Check analytics
      const analyticsResponse = await request(app).get(`/analytics/${shortCode}`);

      expect(analyticsResponse.status).toBe(200);
      expect(analyticsResponse.body.clicks).toBe(1);
    });
  });

  describe('GET /analytics/:shortCode', () => {
    it('should return analytics for a shortened URL', async () => {
      // Create a shortened URL
      const createResponse = await request(app)
        .post('/shorten')
        .send({ url: 'https://www.example.com/analytics' });

      const shortCode = createResponse.body.shortCode;

      // Make multiple clicks
      await request(app)
        .get(`/${shortCode}`)
        .redirects(0);
      await request(app)
        .get(`/${shortCode}`)
        .redirects(0);

      // Get analytics
      const response = await request(app).get(`/analytics/${shortCode}`);

      expect(response.status).toBe(200);
      expect(response.body.shortCode).toBe(shortCode);
      expect(response.body.clicks).toBe(2);
      expect(response.body).toHaveProperty('createdAt');
      expect(response.body).toHaveProperty('lastClickAt');
      expect(response.body).toHaveProperty('clicksByHour');
      expect(response.body).toHaveProperty('topReferrers');
      expect(response.body).toHaveProperty('topUserAgents');
    });

    it('should return 0 clicks for new URL', async () => {
      // Create a shortened URL
      const createResponse = await request(app)
        .post('/shorten')
        .send({ url: 'https://www.example.com/no-clicks' });

      const shortCode = createResponse.body.shortCode;

      // Get analytics without clicking
      const response = await request(app).get(`/analytics/${shortCode}`);

      expect(response.status).toBe(200);
      expect(response.body.clicks).toBe(0);
      expect(response.body.lastClickAt).toBe('');
    });

    it('should return 404 for non-existent short code', async () => {
      const response = await request(app).get('/analytics/nonexistent');

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Short URL not found');
    });

    it('should track referrer information', async () => {
      // Create a shortened URL
      const createResponse = await request(app)
        .post('/shorten')
        .send({ url: 'https://www.example.com/referrer-test' });

      const shortCode = createResponse.body.shortCode;

      // Make a click with referrer
      await request(app)
        .get(`/${shortCode}`)
        .set('Referer', 'https://twitter.com')
        .redirects(0);

      // Get analytics
      const response = await request(app).get(`/analytics/${shortCode}`);

      expect(response.status).toBe(200);
      expect(response.body.topReferrers['https://twitter.com']).toBe(1);
    });
  });

  describe('DELETE /:shortCode', () => {
    it('should delete a shortened URL', async () => {
      // Create a shortened URL
      const createResponse = await request(app)
        .post('/shorten')
        .send({ url: 'https://www.example.com/delete-test' });

      const shortCode = createResponse.body.shortCode;

      // Delete
      const deleteResponse = await request(app).delete(`/${shortCode}`);

      expect(deleteResponse.status).toBe(200);
      expect(deleteResponse.body.message).toBe('Short URL deleted successfully');

      // Verify it's deleted
      const getResponse = await request(app).get(`/info/${shortCode}`);
      expect(getResponse.status).toBe(404);
    });

    it('should delete associated analytics', async () => {
      // Create a shortened URL
      const createResponse = await request(app)
        .post('/shorten')
        .send({ url: 'https://www.example.com/delete-analytics' });

      const shortCode = createResponse.body.shortCode;

      // Make a click
      await request(app)
        .get(`/${shortCode}`)
        .redirects(0);

      // Delete
      await request(app).delete(`/${shortCode}`);

      // Verify analytics are deleted
      const analyticsResponse = await request(app).get(`/analytics/${shortCode}`);
      expect(analyticsResponse.status).toBe(404);
    });

    it('should return 404 for non-existent short code', async () => {
      const response = await request(app).delete('/nonexistent');

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Short URL not found');
    });
  });

  describe('GET /health', () => {
    it('should return health status', async () => {
      const response = await request(app).get('/health');

      expect(response.status).toBe(200);
      expect(response.body.status).toBe('OK');
    });
  });

  describe('TTL and Expiration', () => {
    it('should respect custom TTL', async () => {
      const customTtl = 2; // 2 seconds
      const createResponse = await request(app)
        .post('/shorten')
        .send({ url: 'https://www.example.com/ttl-test', ttl: customTtl });

      const shortCode = createResponse.body.shortCode;

      // URL should exist immediately
      let response = await request(app).get(`/info/${shortCode}`);
      expect(response.status).toBe(200);

      // Wait for expiration
      await new Promise((resolve) => setTimeout(resolve, 3000));

      // URL should be expired
      response = await request(app).get(`/info/${shortCode}`);
      expect(response.status).toBe(404);
    });
  });
});
