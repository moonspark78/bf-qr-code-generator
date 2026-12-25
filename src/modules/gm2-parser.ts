
export type GM2CredentialParts = {
  version: 'GM2';
  cardNumber: string;
  constant: string;
  issuedAt: number;
  hash: string;
};

export function parseGM2Credential(raw: string): GM2CredentialParts | null {
  const fields = raw.trim().split(':');

  if (fields.length !== 5 || fields[0] !== 'GM2') {
    return null;
  }

  if (!/^\d+$/.test(fields[3] ?? '') || !/^[A-F0-9]{8}$/i.test(fields[4] ?? '')) {
    return null;
  }

  const issuedAt = Number(fields[3]);

  if (!Number.isSafeInteger(issuedAt) || !fields[1] || !fields[2]) {
    return null;
  }

  return {
    version: 'GM2',
    cardNumber: fields[1],
    constant: fields[2],
    issuedAt,
    hash: fields[4].toUpperCase()
  };
}
