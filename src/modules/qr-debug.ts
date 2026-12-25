
export type DebugEntry = {
  timestamp: string;
  event: string;
  details?: unknown;
};

const entries: DebugEntry[] = [];

export function logEvent(
  event: string,
  details?: unknown
): void {
  const entry: DebugEntry = {
    timestamp: new Date().toISOString(),
    event,
    details
  };

  entries.push(entry);

  console.info('[QR LAB]', entry);
}

export function getLogs(): DebugEntry[] {
  return [...entries];
}

export function clearLogs(): void {
  entries.length = 0;
  console.clear();
}
