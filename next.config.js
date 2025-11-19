/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  outputFileTracingRoot: __dirname,
  async rewrites() {
    return [
      {
        source: '/dev',
        destination: '/sandbox',
      },
    ];
  },
};

module.exports = nextConfig;
