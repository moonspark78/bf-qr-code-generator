
export type TimerOptions = {
  intervalMs?: number;
  onTick: () => Promise<void>;
  onError?: (error: unknown) => void;
};

export function createQRTimer(options: TimerOptions) {
  const intervalMs = options.intervalMs ?? 5000;

  let intervalId: ReturnType<typeof setInterval> | null = null;
  let running = false;
  let generating = false;

  async function tick(): Promise<void> {
    if (!running || generating) return;

    generating = true;

    try {
      await options.onTick();
    } catch (error) {
      options.onError?.(error);
    } finally {
      generating = false;
    }
  }

  return {
    start(): void {
      if (running) return;

      running = true;
      void tick();

      intervalId = setInterval(() => {
        void tick();
      }, intervalMs);
    },

    stop(): void {
      running = false;

      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
    },

    isRunning(): boolean {
      return running;
    }
  };
}
