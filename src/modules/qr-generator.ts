import QRCode from 'qrcode';

export type QRPayload = {
  version: 'LAB1';
  sessionId: string;
  tokenId: string;
  issuedAt: number;
  expiresAt: number;
  signature: string;
};

type ValidationResult = {
  accepted: boolean;
  reason: string;
};

const encoder = new TextEncoder();

let keyPromise: Promise<CryptoKey> | null = null;

function getKey(): Promise<CryptoKey> {
  if (!keyPromise) {
    keyPromise = crypto.subtle.generateKey(
      { name: 'HMAC', hash: 'SHA-256', length: 256 },
      false,
      ['sign', 'verify']
    );
  }

  return keyPromise;
}

function canonicalize(payload: QRPayload): string {
  return [
    payload.version,
    payload.sessionId,
    payload.tokenId,
    payload.issuedAt,
    payload.expiresAt
  ].join(':');
}

async function signPayload(
  payload: Omit<QRPayload, 'signature'>
): Promise<QRPayload> {
  const key = await getKey();

  const data = canonicalize({
    ...payload,
    signature: ''
  });

  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(data)
  );

  const hex = Array.from(new Uint8Array(signature))
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('');

  return { ...payload, signature: hex };
}

export async function createPayload(
  overrides: Partial<Pick<QRPayload, 'sessionId' | 'issuedAt' | 'expiresAt'>> = {}
): Promise<QRPayload> {
  const now = Math.floor(Date.now() / 1000);
  const issuedAt = overrides.issuedAt ?? now;

  return signPayload({
    version: 'LAB1',
    sessionId: overrides.sessionId ?? crypto.randomUUID(),
    tokenId: crypto.randomUUID(),
    issuedAt,
    expiresAt: overrides.expiresAt ?? issuedAt + 60
  });
}

export function serializePayload(payload: QRPayload): string {
  return [
    payload.version,
    payload.sessionId,
    payload.tokenId,
    payload.issuedAt,
    payload.expiresAt,
    payload.signature
  ].join(':');
}

export async function validatePayload(
  payload: QRPayload,
  now: number,
  expectedSession: string,
  consumed: Set<string>
): Promise<ValidationResult> {
  if (payload.version !== 'LAB1') {
    return { accepted: false, reason: 'Invalid version' };
  }

  if (payload.sessionId !== expectedSession) {
    return { accepted: false, reason: 'Session mismatch' };
  }

  if (
    !payload.tokenId ||
    !Number.isInteger(payload.issuedAt) ||
    !Number.isInteger(payload.expiresAt) ||
    payload.expiresAt <= payload.issuedAt ||
    payload.issuedAt > now + 30 ||
    payload.expiresAt <= now
  ) {
    return { accepted: false, reason: 'Invalid timestamp' };
  }

  if (!/^[a-f0-9]{64}$/i.test(payload.signature)) {
    return { accepted: false, reason: 'Invalid signature format' };
  }

  const key = await getKey();

  const signature = new Uint8Array(
    payload.signature.match(/.{2}/g)!.map(byte => parseInt(byte, 16))
  );

  const validSignature = await crypto.subtle.verify(
    'HMAC',
    key,
    signature,
    encoder.encode(canonicalize({
      ...payload,
      signature: ''
    }))
  );

  if (!validSignature) {
    return { accepted: false, reason: 'Invalid signature' };
  }

  if (consumed.has(payload.tokenId)) {
    return { accepted: false, reason: 'Replay detected' };
  }

  consumed.add(payload.tokenId);

  return { accepted: true, reason: 'Valid LAB1 token' };
}

export async function renderQRCode(
  canvas: HTMLCanvasElement,
  payload: QRPayload
): Promise<void> {
  await QRCode.toCanvas(canvas, serializePayload(payload), {
    width: 360,
    margin: 1,
    errorCorrectionLevel: 'M'
  });

  canvas.style.width = '';
  canvas.style.height = '';
}