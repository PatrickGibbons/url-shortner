# URL Shortener

A simple URL shortener service built with Node.js, Express, and Redis with analytics and TTL support.

## Features

- Create shortened URLs with 6-character codes
- Redirect from short URLs to original URLs
- View URL information without redirecting
- Delete shortened URLs
- **Analytics tracking**: Click counts, referrers, user agents, hourly breakdown
- **TTL support**: Set custom expiration times for URLs (default: 30 days)
- URL validation
- Redis-backed storage
- Comprehensive test suite

## Prerequisites

- Node.js (v14 or higher)
- Redis server running locally or accessible

## Installation

1. Copy the example env file and adjust as needed:
```bash
cp .env.example .env
```

2. Install dependencies:
```bash
npm install
```

3. Make sure Redis is running:
```bash
redis-server
```

4. Start the application:
```bash
npm start
```

For development with auto-reload:
```bash
npm run dev
```

For running tests:
```bash
npm test
```

The server will start on the port configured in `.env` (default: `3000`).

## API Endpoints

### Create a shortened URL
**POST** `/shorten`

Request body:
```json
{
  "url": "https://example.com/very/long/url",
  "ttl": 3600
}
```

- `url` (required): The URL to shorten
- `ttl` (optional): Time to live in seconds (default: 2592000 = 30 days)

Response:
```json
{
  "shortCode": "abc123",
  "shortUrl": "http://localhost:3000/abc123",
  "originalUrl": "https://example.com/very/long/url",
  "expiresAt": "2026-05-07T12:00:00.000Z",
  "ttl": 3600
}
```

### Redirect to original URL
**GET** `/:shortCode`

Redirects to the original URL with a 301 status code. Automatically tracks analytics.

### Get URL information
**GET** `/info/:shortCode`

Response:
```json
{
  "shortCode": "abc123",
  "shortUrl": "http://localhost:3000/abc123",
  "originalUrl": "https://example.com/very/long/url",
  "expiresAt": "2026-05-07T12:00:00.000Z",
  "ttl": 3600
}
```

### Get analytics for a URL
**GET** `/analytics/:shortCode`

Response:
```json
{
  "shortCode": "abc123",
  "clicks": 42,
  "createdAt": "2026-05-07T10:00:00.000Z",
  "lastClickAt": "2026-05-07T11:59:00.000Z",
  "clicksByHour": {
    "2026-05-07T10:00:00Z": 15,
    "2026-05-07T11:00:00Z": 27
  },
  "topReferrers": {
    "https://twitter.com": 20,
    "direct": 22
  },
  "topUserAgents": {
    "Mozilla/5.0...": 35,
    "curl/7.64.1": 7
  }
}
```

### Delete a shortened URL
**DELETE** `/:shortCode`

Response:
```json
{
  "message": "Short URL deleted successfully"
}
```

### Health check
**GET** `/health`

Response:
```json
{
  "status": "OK"
}
```

## Configuration

Edit `.env` to customize:
- `REDIS_HOST` - Redis server host (default: localhost)
- `REDIS_PORT` - Redis server port (default: 6379)
- `PORT` - Application port (default: 3000)
- `NODE_ENV` - Environment (development/production)
- `DEFAULT_TTL` - Default TTL in seconds (default: 2592000 = 30 days)

## Example Usage

```bash
# Create a shortened URL with default TTL (30 days)
curl -X POST http://localhost:3000/shorten \
  -H "Content-Type: application/json" \
  -d '{"url":"https://www.example.com/very/long/url/path"}'

# Create a shortened URL with 1 hour TTL
curl -X POST http://localhost:3000/shorten \
  -H "Content-Type: application/json" \
  -d '{"url":"https://www.example.com/very/long/url/path","ttl":3600}'

# Get URL info
curl http://localhost:3000/info/abc123

# Get analytics
curl http://localhost:3000/analytics/abc123

# Delete a shortened URL
curl -X DELETE http://localhost:3000/abc123

# Follow redirect
curl -L http://localhost:3000/abc123
```

## Analytics

The service automatically tracks:
- **Click count**: Total number of times the short URL was accessed
- **Timestamps**: When the URL was created and last clicked
- **Referrers**: Which sites referred traffic to your short URL
- **User Agents**: Browser and client information
- **Hourly breakdown**: Clicks grouped by hour for trend analysis

Basic analytics (click count, timestamps) expire with the URL. Individual click details (referrers, user agents) are retained for 90 days regardless of URL expiration.

## Testing

Run the comprehensive test suite:
```bash
npm test
```

Tests cover:
- URL creation and validation
- TTL and expiration
- Redirects and analytics tracking
- Error handling
- CRUD operations

## Project Structure

```
url-shortener/
├── src/
│   ├── index.js                    # Entry point, server setup
│   ├── routes/
│   │   ├── index.js                # Route registry
│   │   └── handlers.js             # HTTP request handlers
│   ├── services/
│   │   ├── urlService.js           # URL shortening business logic
│   │   └── analyticsService.js     # Analytics tracking logic
│   ├── utils/
│   │   └── urlValidator.js         # URL validation utility
│   └── __tests__/
│       └── index.test.js           # Comprehensive test suite
├── .env                            # Environment variables (not committed)
├── .env.example                    # Environment variable template
├── .gitignore                      # Git ignore rules
├── package.json                    # Dependencies and scripts
└── README.md                       # This file
```

## Performance Considerations

- Short codes are 6 characters using nanoid (62^6 = ~56 billion combinations)
- Redis stores URLs with automatic expiration via TTL
- Analytics data is stored separately and expires with the URL
- Click details are stored individually for detailed analysis
- Sorted sets are used for efficient time-based queries
