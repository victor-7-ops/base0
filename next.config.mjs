import { withSentryConfig } from '@sentry/nextjs/config';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: { remotePatterns: [{ protocol: 'https', hostname: '*.supabase.co' }] },
};

export default withSentryConfig(nextConfig, {
  org: 'base-0',
  project: 'base0',
  silent: true,
  // No SENTRY_AUTH_TOKEN yet -- source maps aren't uploaded, so production
  // stack traces point at minified code until that's set up.
});
