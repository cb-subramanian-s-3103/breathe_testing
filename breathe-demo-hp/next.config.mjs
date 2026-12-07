// Strict policy for every page. Only /payment-demo gets the extra sources Chargebee.js needs for its overlay, and only
// the simulated checkout page (mock mode) may be framed, by this app's own pages.
const csp = (parts) => parts.join('; ');
const baseCsp = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'none'",
];

// Chargebee.js (js.chargebee.com: script and its stylesheet) and the overlay iframe on the Chargebee site's domain
// (<site>.chargebee.com, plus Chargebee.js's own helper frames on js.chargebee.com). *.chargebee.com is used for frames
// and connections instead of one site name because the CSP is fixed at build time while the site name is runtime
// config. The gateway and hCaptcha scripts run inside Chargebee's own iframe under Chargebee's policy, not this
// page's: probing the overlay against the live test site showed no violations without allowing them here.
const paymentDemoCsp = [
  "default-src 'self'",
  "script-src 'self' https://js.chargebee.com",
  "style-src 'self' 'unsafe-inline' https://js.chargebee.com",
  "img-src 'self' data:",
  "connect-src 'self' https://*.chargebee.com",
  "frame-src 'self' https://*.chargebee.com",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'none'",
];
const mockPageCsp = baseCsp.map((d) => (d.startsWith('frame-ancestors') ? "frame-ancestors 'self'" : d));
// The plan page frames Chargebee's hosted checkout (and, in mock mode, this app's simulated page). It does not load
// Chargebee.js; that stays on /payment-demo.
const planPageCsp = baseCsp.map((d) => (d.startsWith('frame-ancestors') ? "frame-src 'self' https://*.chargebee.com" : d)).concat(["frame-ancestors 'none'"]);

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ['chargebee'],
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'same-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Content-Security-Policy', value: csp(baseCsp) },
        ],
      },
      {
        source: '/',
        headers: [{ key: 'Content-Security-Policy', value: csp(planPageCsp) }],
      },
      {
        source: '/en-gb/sign-up',
        headers: [{ key: 'Content-Security-Policy', value: csp(planPageCsp) }],
      },
      {
        source: '/payment-demo',
        headers: [{ key: 'Content-Security-Policy', value: csp(paymentDemoCsp) }],
      },
      {
        source: '/mock-chargebee/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Content-Security-Policy', value: csp(mockPageCsp) },
        ],
      },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        { source: '/', destination: '/signup.html' },
        { source: '/en-gb/sign-up', destination: '/signup.html' },
        { source: '/payment-demo', destination: '/payment-demo.html' },
        { source: '/mock-chargebee/pages/:id', destination: '/mock-hosted-page.html' },
      ],
    };
  },
};

export default nextConfig;
