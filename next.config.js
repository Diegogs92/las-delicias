/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  outputFileTracingRoot: __dirname,
  async rewrites() {
    return [
      { source: '/dev', destination: '/sandbox' },
      { source: '/tienda', destination: '/tienda-virtual' },
      { source: '/admin', destination: '/' },
      { source: '/admin/:path*', destination: '/:path*' },
    ];
  },
};

module.exports = nextConfig;
