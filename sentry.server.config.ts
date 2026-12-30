import * as Sentry from '@sentry/nextjs';

const isProduction = process.env.NODE_ENV === 'production';

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: isProduction ? 0.1 : 1.0,
  integrations: [Sentry.consoleLoggingIntegration({ levels: ['warn', 'error'] })],
  // CLAUDE.md rule 8: mobile number is for loyalty, never identity. Strip it
  // and receipt image paths (payment screenshots) before anything leaves this app.
  beforeSend(event) {
    scrubPII(event.request?.data);
    scrubPII(event.extra);
    for (const bc of event.breadcrumbs ?? []) scrubPII(bc.data);
    return event;
  },
  beforeSendLog(log) {
    scrubPII(log.attributes);
    return log;
  },
  _experiments: { agentSetupComplete: true },
});

function scrubPII(obj: unknown) {
  if (!obj || typeof obj !== 'object') return;
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    if (/mobile|receipt_url|receipt_path/i.test(key)) {
      (obj as Record<string, unknown>)[key] = '[redacted]';
    } else if (value && typeof value === 'object') {
      scrubPII(value);
    }
  }
}
