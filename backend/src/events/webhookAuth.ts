import { createHmac, timingSafeEqual } from 'node:crypto';

export function computeWebhookSignature(secret: string, rawBody: string): string {
  return createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
}

export function createWebhookHeaders(secret: string, rawBody: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'x-gb-webhook-secret': secret,
    'x-gb-signature': computeWebhookSignature(secret, rawBody),
  };
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

export function verifyWebhookRequest(params: {
  expectedSecret: string | undefined;
  providedSecretHeader: string | undefined;
  providedSignatureHeader?: string | undefined;
  rawBody?: string;
}): { valid: boolean; reason?: string } {
  if (!params.expectedSecret) {
    return { valid: false, reason: 'Webhook secret is not configured on the server' };
  }

  if (params.providedSecretHeader) {
    if (safeEqualStrings(params.expectedSecret, params.providedSecretHeader)) {
      return { valid: true };
    }
    return { valid: false, reason: 'Invalid webhook secret header' };
  }

  if (params.providedSignatureHeader && params.rawBody !== undefined) {
    const expectedSig = computeWebhookSignature(params.expectedSecret, params.rawBody);
    if (safeEqualStrings(expectedSig, params.providedSignatureHeader)) {
      return { valid: true };
    }
    return { valid: false, reason: 'Invalid webhook HMAC signature' };
  }

  return { valid: false, reason: 'Missing webhook authentication header' };
}
