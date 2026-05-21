const express = require('express');
const handlers = require('./handlers');

/**
 * Route Registry
 * Defines all routes in a declarative, scalable format
 * 
 * Each route object contains:
 * - method: HTTP method (get, post, put, delete, patch)
 * - path: Route path
 * - handler: Handler function name
 * - params: Optional parameters to pass to handler
 */
const routes = [
  {
    method: 'get',
    path: '/health',
    handler: 'handleHealthCheck',
    params: [],
  },
  {
    method: 'post',
    path: '/shorten',
    handler: 'handleCreateShortUrl',
    params: ['urlService'],
  },
  {
    method: 'get',
    path: '/info/:shortCode',
    handler: 'handleGetUrlInfo',
    params: ['urlService'],
  },
  {
    method: 'get',
    path: '/analytics/:shortCode',
    handler: 'handleGetAnalytics',
    params: ['urlService'],
  },
  {
    method: 'get',
    path: '/:shortCode',
    handler: 'handleRedirect',
    params: ['urlService'],
  },
  {
    method: 'delete',
    path: '/:shortCode',
    handler: 'handleDeleteUrl',
    params: ['urlService'],
  },
];

/**
 * Setup routes for the URL shortener
 * Uses a declarative route registry for scalability
 * 
 * @param {Express.Application} app - Express app instance
 * @param {URLService} urlService - URL service instance
 * @param {number} port - Server port
 */
function setupRoutes(app, urlService) {
  const context = {
    urlService,
  };

  // Register each route
  routes.forEach((route) => {
    const handler = handlers[route.handler];

    if (!handler) {
      throw new Error(`Handler "${route.handler}" not found`);
    }

    // Build arguments for the handler
    const args = route.params.map((param) => context[param]);

    // Register the route
    app[route.method](route.path, (req, res) => {
      handler(req, res, ...args);
    });
  });
}

/**
 * Get all registered routes
 * Useful for documentation and debugging
 * 
 * @returns {Array} Array of route definitions
 */
function getRoutes() {
  return routes;
}

module.exports = setupRoutes;
module.exports.routes = routes;
module.exports.getRoutes = getRoutes;
