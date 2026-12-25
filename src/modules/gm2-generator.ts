export type GM2Credentials = {
  cardNumber: string;
  constant: string;
  deviceId: string;
};

export type GM2Credential = {
  raw: string;
  issuedAt: number;
  expiresAt: number;
};

async function generateHash(
  credentials: GM2Credentials,
  issuedAt: number
): Promise<string> {
  const data = [
    credentials.cardNumber,
    credentials.constant,
    issuedAt,
    credentials.deviceId
  ].join('');

  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(data)
  );

  return Array.from(new Uint8Array(digest))
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('')
    .slice(-8)
    .toUpperCase();
}

export async function fabricateGM2Credential(
  credentials: GM2Credentials,
  now: number = Date.now()
): Promise<GM2Credential> {
  if (!credentials.cardNumber.trim() || !credentials.constant.trim() || !credentials.deviceId.trim()) {
    throw new Error('All GM2 credential fields are required');
  }

  const issuedAt = Math.floor(now / 1000);
  const hash = await generateHash(credentials, issuedAt);

  return {
    raw: `GM2:${credentials.cardNumber}:${credentials.constant}:${issuedAt}:${hash}`,
    issuedAt,
    expiresAt: issuedAt + 5
  };
}