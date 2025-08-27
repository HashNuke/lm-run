import { terminal as term } from 'terminal-kit';
import { applyColor } from './theme';

/**
 * Spinner for showing loading/thinking state
 */
export class Spinner {
  private interval: NodeJS.Timeout | null = null;
  private currentFrame = 0;

  constructor() {}

  /**
   * Start the 3-dot colored spinner animation
   */
  start(): void {
    if (this.interval) return; // Already running

    const intervalMs = 120;

    const render = () => {
      // Move cursor back 3 positions to overwrite the spinner
      process.stdout.write('\b\b\b');

      if (this.currentFrame === 0 || this.currentFrame === 6 || this.currentFrame === 7) {
        process.stdout.write("∙∙∙");
      } else if (this.currentFrame === 1 || this.currentFrame === 5) {
        applyColor.spinnerColor1("●");
        process.stdout.write("∙∙");
      } else if (this.currentFrame === 2 || this.currentFrame === 4) {
        process.stdout.write("∙");
        applyColor.spinnerColor2("●");
        process.stdout.write("∙");
      } else if (this.currentFrame === 3) {
        process.stdout.write("∙∙");
        applyColor.spinnerColor3("●");
      }

      this.currentFrame = (this.currentFrame + 1) % 8;
    };

    // Start with initial spinner
    process.stdout.write("∙∙∙");
    this.interval = setInterval(render, intervalMs);
  }

  /**
   * Stop the spinner and clean up
   */
  stop(): void {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
    // Reset terminal color to prevent color bleed
    term.defaultColor();
  }

  /**
   * Check if spinner is currently running
   */
  isRunning(): boolean {
    return this.interval !== null;
  }
}

/**
 * Create a new spinner instance
 */
export function createSpinner(): Spinner {
  return new Spinner();
}

/**
 * Render a single spinner frame based on elapsed time
 * @param startTime - The time when animation started (from Date.now())
 * @param intervalMs - Frame interval in milliseconds (default: 120)
 */
export function renderSpinnerFrame(startTime: number, intervalMs: number = 120): void {
  const elapsed = Date.now() - startTime;
  const frame = Math.floor(elapsed / intervalMs) % 8;
  
  if (frame === 0 || frame === 6 || frame === 7) {
    process.stdout.write("∙∙∙");
  } else if (frame === 1 || frame === 5) {
    applyColor.spinnerColor1("●");
    process.stdout.write("∙∙");
  } else if (frame === 2 || frame === 4) {
    process.stdout.write("∙");
    applyColor.spinnerColor2("●");
    process.stdout.write("∙");
  } else if (frame === 3) {
    process.stdout.write("∙∙");
    applyColor.spinnerColor3("●");
  }
}