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
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(self "https://js.chargebee.com")' },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              `script-src 'self' ${CHARGEBEE_JS} ${GATEWAYS}`,
              "style-src 'self' 'unsafe-inline' https://*.chargebee.com https://*.hcaptcha.com https://hcaptcha.com",
              "img-src 'self' data: https:",
              "font-src 'self' data: https://*.chargebee.com",
              `connect-src 'self' ${CHARGEBEE_JS} ${GATEWAYS}`,
              // 3-D Secure challenges are framed from the card issuer's own domain, so any HTTPS frame is allowed.
              "frame-src https:",
              "frame-ancestors 'none'",
              "form-action 'self'",
              "base-uri 'none'",
              "object-src 'none'",
            ].join('; '),
          },
        ],
      },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        { source: '/', destination: '/signup.html' },
        { source: '/en-gb/sign-up', destination: '/signup.html' },
        { source: '/account/setup_payment', destination: '/setup-payment.html' },
      ],
    };
  },
};

export default nextConfig;
