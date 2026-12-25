
import QRCode from 'qrcode';

export type QRPayload = {
  version: 'LAB1';
  sessionId: string;
  timestamp: number;
  expiresAt: number;
};

export function createPayload(): QRPayload {
  const timestamp = Math.floor(Date.now() / 1000);

  return {
    version: 'LAB1',
    sessionId: crypto.randomUUID(),
    timestamp,
    expiresAt: timestamp + 60
  };
}

export function serializePayload(payload: QRPayload): string {
  return [
    payload.version,
    payload.sessionId,
    payload.timestamp,
    payload.expiresAt
  ].join(':');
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
