'use strict';

/**
 * Tiny reverse proxy inside the web container for the public demo.
 *
 *   darsjo.qqsp.ir  -> Next.js (127.0.0.1:3001)
 *   files.darsjo.qqsp.ir (Cloudflare Worker adds x-darsjo-files: 1)
 *                    -> file portal (127.0.0.1:8090)
 *
 * Everything listens behind this single port so the demo needs only the
 * existing web service (plus api) on Railway; no third service or database.
 */

const http = require('http');

const listenPort = Number(process.env.PROXY_PORT || process.env.PORT || 3000);
const portal = new URL(process.env.PORTAL_URL || 'http://127.0.0.1:8090');
const web = new URL(process.env.WEB_URL || 'http://127.0.0.1:3001');

function forward(target, req, res) {
  const upstream = http.request(
    {
      hostname: target.hostname,
      port: target.port,
      method: req.method,
      path: req.url,
      headers: req.headers,
    },
    (up) => {
      res.writeHead(up.statusCode || 502, up.statusMessage, up.headers);
      up.pipe(res);
    }
  );

  upstream.on('error', (err) => {
    if (!res.headersSent) {
      res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(`bad gateway: ${err.message}`);
    } else {
      res.end();
    }
  });

  req.on('aborted', () => upstream.destroy());
  req.pipe(upstream);
}

const server = http.createServer((req, res) => {
  const isFiles = String(req.headers['x-darsjo-files'] || '') === '1';
  forward(isFiles ? portal : web, req, res);
});

server.requestTimeout = 0;
server.headersTimeout = 65_000;
server.keepAliveTimeout = 65_000;

server.listen(listenPort, '0.0.0.0', () => {
  console.log(`[web-demo] listening on 0.0.0.0:${listenPort} (files -> ${portal.origin}, web -> ${web.origin})`);
});
