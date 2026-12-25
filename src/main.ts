import {
  createPayload,
  renderQRCode,
  serializePayload,
  type QRPayload
} from './modules/qr-generator';

import { createQRTimer } from './modules/qr-timer';

import {
  logEvent,
  getLogs,
  clearLogs
} from './modules/qr-debug';
import { runSecurityTests } from './modules/security-tests';
import QRCode from 'qrcode';

const STORAGE_KEYS = {
  CARD_NUMBER: 'bf_card_number',
  DEVICE_ID: 'bf_device_id',
  CONSTANT: 'bf_constant'
};

type ViewConfig = {
  canvasId: string;
  qrDataId?: string;
  progressBarId?: string;
  // true → bar starts full and empties (countdown, original behavior)
  // false/undefined → bar starts empty and fills up (Basic-Fit app behavior)
  progressFromFull?: boolean;
};

const VIEW_NEW: ViewConfig = {
  canvasId: 'qrCanvas',
  progressBarId: 'qrProgressBar'
};

const VIEW_DEBUG: ViewConfig = {
  canvasId: 'qrCanvasDebug',
  qrDataId: 'qrDataDebug',
  progressBarId: 'progressBarDebug',
  progressFromFull: true
};

async function generateHash(cardNr: string, constant: string, iat: number, deviceId: string): Promise<string> {
  const dataToHash = cardNr + constant + iat + deviceId;
  const encoder = new TextEncoder();
  const data = encoder.encode(dataToHash);

  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  return hashHex.slice(-8).toUpperCase();
}

async function generateQRCodeData(cardNumber: string, constant: string, deviceId: string): Promise<string> {
  const timestamp = Math.floor(Date.now() / 1000);
  const hash = await generateHash(cardNumber, constant, timestamp, deviceId);
  return `GM2:${cardNumber}:${constant}:${timestamp}:${hash}`;
}

async function displayQRCode(view: ViewConfig, cardNumber: string, constant: string, deviceId: string) {
  const canvas = document.getElementById(view.canvasId) as HTMLCanvasElement | null;
  if (!canvas) return;
  const qrData = await generateQRCodeData(cardNumber, constant, deviceId);

  await QRCode.toCanvas(canvas, qrData, {
    width: 360,
    margin: 1,
    color: {
      dark: '#000000',
      light: '#FFFFFF'
    }
  });

  canvas.style.width = '';
  canvas.style.height = '';

  if (view.qrDataId) {
    const qrDataElement = document.getElementById(view.qrDataId);
    if (qrDataElement) qrDataElement.textContent = qrData;
  }
}

let refreshInterval: number | null = null;

function startQRRefresh(view: ViewConfig, cardNumber: string, constant: string, deviceId: string) {
  stopQRRefresh();

  const REFRESH_INTERVAL = 5000;
  const progressBar = view.progressBarId
    ? (document.getElementById(view.progressBarId) as HTMLDivElement | null)
    : null;

  function resetAndAnimate() {
    if (!progressBar) return;
    const start = view.progressFromFull ? '100%' : '0%';
    const end = view.progressFromFull ? '0%' : '100%';
    progressBar.style.transition = 'none';
    progressBar.style.width = start;
    void progressBar.offsetWidth;
    progressBar.style.transition = 'width 5s linear';
    progressBar.style.width = end;
  }

  displayQRCode(view, cardNumber, constant, deviceId);
  resetAndAnimate();

  refreshInterval = window.setInterval(() => {
    displayQRCode(view, cardNumber, constant, deviceId);
    resetAndAnimate();
  }, REFRESH_INTERVAL);
}

function skipToNextQR(view: ViewConfig, cardNumber: string, constant: string, deviceId: string) {
  if (refreshInterval) {
    clearInterval(refreshInterval);
    startQRRefresh(view, cardNumber, constant, deviceId);
  }
}

function stopQRRefresh() {
  if (refreshInterval) {
    clearInterval(refreshInterval);
    refreshInterval = null;
  }
}

function setupQRLab(): void {
  const section = document.getElementById('labSection');
  const canvas = document.getElementById('labQrCanvas');
  const data = document.getElementById('labQrData');
  const status = document.getElementById('labQrStatus');
  const logs = document.getElementById('labLogs');
  const progressBar = document.getElementById('labProgressBar');

  const startBtn = document.getElementById('labStartBtn');
  const stopBtn = document.getElementById('labStopBtn');
  const clearBtn = document.getElementById('labClearLogsBtn');
  const backBtn = document.getElementById('labBackBtn');
  const labBtn = document.getElementById('labBtn');
  const securityTestBtn = document.getElementById('labSecurityTestBtn');
  const securitySummary = document.getElementById('labSecuritySummary');
  const securityResults = document.getElementById('labSecurityResults');

  // Vérifier que tous les éléments HTML existent
  if (
    !(section instanceof HTMLElement) ||
    !(canvas instanceof HTMLCanvasElement) ||
    !(data instanceof HTMLElement) ||
    !(status instanceof HTMLElement) ||
    !(logs instanceof HTMLElement) ||
    !(progressBar instanceof HTMLElement) ||
    !(startBtn instanceof HTMLButtonElement) ||
    !(stopBtn instanceof HTMLButtonElement) ||
    !(clearBtn instanceof HTMLButtonElement) ||
    !(backBtn instanceof HTMLButtonElement) ||
    !(labBtn instanceof HTMLButtonElement) ||
    !(securityTestBtn instanceof HTMLButtonElement) ||
    !(securitySummary instanceof HTMLElement) ||
    !(securityResults instanceof HTMLElement)
  ) {
    console.error('[QR LAB] Required HTML elements are missing');
    return;
  }

  const labSection = section;
  const labCanvas = canvas;
  const labData = data;
  const labStatus = status;
  const labLogs = logs;
  const labProgressBar = progressBar;
  const labSecuritySummary = securitySummary;
  const labSecurityResults = securityResults;

  let timer: ReturnType<typeof createQRTimer> | null = null;

  // Actualiser les logs
  function refreshLogs(): void {
    labLogs.textContent = getLogs()
      .map(entry =>
        `${entry.timestamp} | ${entry.event} | ${JSON.stringify(entry.details ?? '')}`
      )
      .join('\n');
  }

  let currentLabPayload: QRPayload | null = null;

  // Générer un QR synthétique LAB1
  async function generateSyntheticQR(): Promise<void> {
    currentLabPayload = await createPayload();

    await renderQRCode(labCanvas, currentLabPayload);

    labProgressBar.style.width = '0%';
    labData.textContent = serializePayload(currentLabPayload);

    labStatus.textContent =
      `QR generated — expires at ${
        new Date(currentLabPayload.expiresAt * 1000).toLocaleTimeString()
      }`;

    logEvent('synthetic_qr_generated', {
      sessionId: currentLabPayload.sessionId,
      tokenId: currentLabPayload.tokenId,
      expiresAt: currentLabPayload.expiresAt
    });

    refreshLogs();
  }

  // Démarrer la génération automatique
  startBtn.addEventListener('click', () => {
    if (timer?.isRunning()) {
      return;
    }

    timer = createQRTimer({
      intervalMs: 5000,

      onTick: generateSyntheticQR,

      onError: error => {
        logEvent('generation_error', String(error));
        labStatus.textContent = 'Generation error';
        refreshLogs();
      }
    });

    logEvent('timer_started');

    timer.start();

    labStatus.textContent = 'QR Lab running';

    refreshLogs();
  });

  // Arrêter la génération automatique
  stopBtn.addEventListener('click', () => {
    timer?.stop();

    logEvent('timer_stopped');

    labStatus.textContent = 'Refresh stopped';

    refreshLogs();
  });

  // Effacer les logs
  clearBtn.addEventListener('click', () => {
    clearLogs();

    logEvent('logs_cleared');

    refreshLogs();
  });

  securityTestBtn.addEventListener('click', async () => {
    securityTestBtn.disabled = true;
    labSecuritySummary.textContent = 'Running tests...';
    labSecurityResults.textContent = '';

    try {
      if (!currentLabPayload) {
        labSecuritySummary.textContent = 'Generate a QR before running tests.';
        return;
      }

      timer?.stop();

      const payloadToTest: QRPayload = { ...currentLabPayload };
      const results = await runSecurityTests(payloadToTest);

      const passed = results.filter(
        result => result.status === 'PASS'
      ).length;

      const failed = results.length - passed;

      labSecuritySummary.textContent =
        `${passed}/${results.length} tests passed — ${failed} failed`;

      labSecurityResults.textContent = results.map(result =>
        [
          `[${result.status}] ${result.name}`,
          `Duration: ${result.durationMs} ms`,
          result.details
        ].join('\n')
      ).join('\n\n');

      results.forEach(result => {
        logEvent('security_test_result', result);
      });

      refreshLogs();
    } catch (error) {
      labSecuritySummary.textContent = 'Test execution error';
      labSecurityResults.textContent = String(error);

      logEvent('security_test_error', String(error));
      refreshLogs();
    } finally {
      securityTestBtn.disabled = false;
    }
  });

  // Revenir à la configuration
  backBtn.addEventListener('click', () => {
    timer?.stop();

    labSection.style.display = 'none';

    const config = document.getElementById('configSection');

    if (config instanceof HTMLElement) {
      config.style.display = 'block';
    }

    logEvent('lab_closed');

    refreshLogs();
  });

  // Ouvrir le laboratoire
  labBtn.addEventListener('click', () => {
    const config = document.getElementById('configSection');

    if (config instanceof HTMLElement) {
      config.style.display = 'none';
    }

    labSection.style.display = 'flex';

    logEvent('lab_opened');

    refreshLogs();
  });
}

document.addEventListener('DOMContentLoaded', () => {
  setupQRLab();
  const configSection = document.getElementById('configSection') as HTMLDivElement;
  const qrSection = document.getElementById('qrSection') as HTMLDivElement;
  const qrSectionDebug = document.getElementById('qrSectionDebug') as HTMLDivElement;

  const cardNumberInput = document.getElementById('cardNumber') as HTMLInputElement;
  const deviceIdInput = document.getElementById('deviceId') as HTMLInputElement;
  const constantInput = document.getElementById('constant') as HTMLInputElement;

  const generateBtn = document.getElementById('generateBtn') as HTMLButtonElement;
  const debugBtn = document.getElementById('debugBtn') as HTMLButtonElement;
  const closeBtn = document.getElementById('closeBtn') as HTMLButtonElement;
  const helpBtn = document.getElementById('helpBtn') as HTMLButtonElement;
  const feedbackBtn = document.getElementById('feedbackBtn') as HTMLButtonElement;
  const backBtnDebug = document.getElementById('backBtnDebug') as HTMLButtonElement;
  const skipQrBtnDebug = document.getElementById('skipQrBtnDebug') as HTMLButtonElement;
  const qrCardNumberLabel = document.getElementById('qrCardNumber') as HTMLSpanElement;

  // Checks for URL parameters first, then fall back to localStorage
  const urlParams = new URLSearchParams(window.location.search);
  const urlCardNumber = urlParams.get('cardNumber');
  const urlDeviceId = urlParams.get('deviceId');
  const urlConstant = urlParams.get('constant');

  cardNumberInput.value = urlCardNumber || localStorage.getItem(STORAGE_KEYS.CARD_NUMBER) || '';
  deviceIdInput.value = urlDeviceId || localStorage.getItem(STORAGE_KEYS.DEVICE_ID) || '';
  constantInput.value = urlConstant || localStorage.getItem(STORAGE_KEYS.CONSTANT) || '';

  function readForm(): { cardNumber: string; deviceId: string; constant: string } | null {
    const cardNumber = cardNumberInput.value.trim();
    const deviceId = deviceIdInput.value.trim();
    const constant = constantInput.value.trim();

    if (!cardNumber || !deviceId || !constant) {
      alert('Please fill in all fields');
      return null;
    }

    localStorage.setItem(STORAGE_KEYS.CARD_NUMBER, cardNumber);
    localStorage.setItem(STORAGE_KEYS.DEVICE_ID, deviceId);
    localStorage.setItem(STORAGE_KEYS.CONSTANT, constant);

    return { cardNumber, deviceId, constant };
  }

  function showConfig() {
    stopQRRefresh();
    qrSection.style.display = 'none';
    qrSectionDebug.style.display = 'none';
    configSection.style.display = 'block';
  }

  generateBtn.addEventListener('click', () => {
    const form = readForm();
    if (!form) return;
    qrCardNumberLabel.textContent = form.cardNumber;
    configSection.style.display = 'none';
    qrSectionDebug.style.display = 'none';
    qrSection.style.display = 'flex';
    startQRRefresh(VIEW_NEW, form.cardNumber, form.constant, form.deviceId);
  });

  debugBtn.addEventListener('click', () => {
    const form = readForm();
    if (!form) return;
    configSection.style.display = 'none';
    qrSection.style.display = 'none';
    qrSectionDebug.style.display = 'flex';
    startQRRefresh(VIEW_DEBUG, form.cardNumber, form.constant, form.deviceId);
  });

  closeBtn.addEventListener('click', showConfig);
  backBtnDebug.addEventListener('click', showConfig);

  helpBtn.addEventListener('click', () => {
    // Stubbed per design — wire up a real help flow when ready.
  });

  feedbackBtn.addEventListener('click', () => {
    // Stubbed per design — wire up a real feedback flow when ready.
  });

  skipQrBtnDebug.addEventListener('click', () => {
    const form = readForm();
    if (!form) return;
    skipToNextQR(VIEW_DEBUG, form.cardNumber, form.constant, form.deviceId);
  });
});