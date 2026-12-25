import {
  createPayload,
  validatePayload,
  type QRPayload
} from './qr-generator';

export type TestResult = {
  name: string;
  status: 'PASS' | 'FAIL';
  durationMs: number;
  details: string;
};

function vulnerableValidator(
  token: QRPayload,
  now: number,
  expectedSession: string
): boolean {
  return (
    token.version === 'LAB1' &&
    token.sessionId === expectedSession &&
    token.expiresAt > now
  );
}

export async function runSecurityTests(
  currentToken: QRPayload
): Promise<TestResult[]> {
  const results: TestResult[] = [];
  const now = Math.floor(Date.now() / 1000);
  const session = currentToken.sessionId;

  async function test(
    name: string,
    expected: boolean,
    action: () => Promise<boolean>,
    details: string
  ): Promise<void> {
    const start = performance.now();

    try {
      const actual = await action();

      results.push({
        name,
        status: actual === expected ? 'PASS' : 'FAIL',
        durationMs: Math.round(performance.now() - start),
        details: `${details} | Expected: ${expected}, observed: ${actual}`
      });
    } catch (error) {
      results.push({
        name,
        status: 'FAIL',
        durationMs: Math.round(performance.now() - start),
        details: String(error)
      });
    }
  }

  await test('Displayed QR token', true, async () => {
    return (
      await validatePayload(
        currentToken,
        now,
        session,
        new Set()
      )
    ).accepted;
  }, 'The actual displayed QR token should be accepted');

  await test('Expired token', false, async () => {
    const token = await createPayload({
      sessionId: session,
      issuedAt: now - 120,
      expiresAt: now - 60
    });

    return (
      await validatePayload(token, now, session, new Set())
    ).accepted;
  }, 'An expired synthetic token should be rejected');

  await test('Tampered token', false, async () => {
    const token = { ...currentToken };
    token.expiresAt += 3600;

    return (
      await validatePayload(token, now, session, new Set())
    ).accepted;
  }, 'Modified payload data should fail signature verification');

  await test('Replay detection', false, async () => {
    const consumed = new Set<string>();

    await validatePayload(currentToken, now, session, consumed);

    return (
      await validatePayload(currentToken, now, session, consumed)
    ).accepted;
  }, 'The same token should not be accepted twice');

  await test('Session isolation', false, async () => {
    return (
      await validatePayload(
        currentToken,
        now,
        'LAB-SESSION-OTHER',
        new Set()
      )
    ).accepted;
  }, 'A token from another session should be rejected');

  await test('Vulnerable validator accepts tampering', true, async () => {
    const token = { ...currentToken };
    token.expiresAt += 3600;

    return vulnerableValidator(token, now, session);
  }, 'Demonstrates missing integrity verification in the lab');

  await test('Vulnerable validator accepts replay', true, async () => {
    const first = vulnerableValidator(currentToken, now, session);
    const second = vulnerableValidator(currentToken, now, session);

    return first && second;
  }, 'Demonstrates missing replay protection in the lab');

  return results;
}