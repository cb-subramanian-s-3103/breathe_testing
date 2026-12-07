/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ['chargebee'],
  async rewrites() {
    return {
      beforeFiles: [
        { source: '/', destination: '/signup.html' },
        { source: '/en-gb/sign-up', destination: '/signup.html' },
        { source: '/account/setup_payment', destination: '/setup-payment.html' },
        { source: '/account/thank-you', destination: '/thank-you.html' },
        { source: '/mock-chargebee/pages/:id', destination: '/mock-hosted-page.html' },
      ],
    };
  },
};

export default nextConfig;
