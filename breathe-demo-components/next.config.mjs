// Chargebee.js, its payment component and hCaptcha, plus the scripts Chargebee loads into the page for the site's
// payment gateway. If the Chargebee site switches to a gateway not listed here, the payment form shows
// "Error loading gateway script" and the browser console names the domain to add.
const CHARGEBEE_JS = 'https://js.chargebee.com https://*.chargebee.com https://*.hcaptcha.com https://hcaptcha.com';
const GATEWAYS = [
  'https://core.spreedly.com',
  'https://js.stripe.com https://api.stripe.com',
  'https://js.braintreegateway.com https://*.braintree-api.com https://*.braintreegateway.com',
  'https://*.adyen.com',
  'https://*.checkout.com',
  'https://*.gocardless.com',
  'https://*.paypal.com https://*.paypalobjects.com',
  'https://pay.google.com https://applepay.cdn-apple.com',
].join(' ');

const strictCsp = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'none'",
  "object-src 'none'",
].join('; ');

// Only the payment demo embeds Chargebee.js. 3-D Secure challenges are framed from the card issuer, so frames are https.
const paymentCsp = [
  "default-src 'self'",
  `script-src 'self' ${CHARGEBEE_JS} ${GATEWAYS}`,
  "style-src 'self' 'unsafe-inline' https://js.chargebee.com https://*.chargebee.com https://*.hcaptcha.com https://hcaptcha.com",
  "img-src 'self' data: https:",
  "font-src 'self' data: https://*.chargebee.com",
  `connect-src 'self' ${CHARGEBEE_JS} ${GATEWAYS}`,
  "frame-src https:",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'none'",
  "object-src 'none'",
].join('; ');

const common = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'same-origin' },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ['chargebee'],
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [...common, { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' }, { key: 'Content-Security-Policy', value: strictCsp }],
      },
      {
        source: '/payment-demo',
        headers: [
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(self "https://js.chargebee.com")' },
          { key: 'Content-Security-Policy', value: paymentCsp },
        ],
      },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        { source: '/', destination: '/signup.html' },
        { source: '/en-gb/sign-up', destination: '/signup.html' },
        { source: '/trial', destination: '/trial.html' },
        { source: '/payment-demo', destination: '/payment-demo.html' },
      ],
    };
  },
};

export default nextConfig;
