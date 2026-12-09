import type { NextConfig } from 'next';
const config: NextConfig = {
  experimental: { cpus: 2 },
  poweredByHeader: false,
  serverExternalPackages: ['pdfmake'],
  outputFileTracingIncludes: {
    '/api/orders/**/*': ['./node_modules/pdfmake/fonts/Roboto/*.ttf'],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
};
export default config;
