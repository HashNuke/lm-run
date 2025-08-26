import { terminal as term } from 'terminal-kit';

/**
 * Basic progress bar with percentage and ETA
 */
export function createBasicProgress(options: {
  title?: string;
  width?: number;
  showPercent?: boolean;
  showEta?: boolean;
}) {
  const progressBar = term.progressBar({
    width: options.width || 80,
    title: options.title || 'Progress: ',
    eta: options.showEta ?? true,
    percent: options.showPercent ?? true,
    titleSize: 12,
    barStyle: term.cyan,
    percentStyle: term.yellow,
    etaStyle: term.blue
  });

  return {
    update: (progress: number) => {
      progressBar.update(progress);
    },
    stop: () => {
      progressBar.stop();
    },
    reset: () => {
      progressBar.reset();
    }
  };
}

/**
 * Item-based progress bar for tracking multiple tasks
 */
export function createItemProgress(options: {
  title?: string;
  totalItems: number;
  width?: number;
}) {
  const progressBar = term.progressBar({
    width: options.width || 80,
    title: options.title || 'Processing: ',
    eta: true,
    percent: true,
    items: options.totalItems,
    titleSize: 15,
    barStyle: term.green,
    percentStyle: term.cyan,
    etaStyle: term.magenta
  });

  return {
    startItem: (itemName: string) => {
      progressBar.startItem(itemName);
    },
    itemDone: (itemName: string) => {
      progressBar.itemDone(itemName);
    },
    update: (progress: number) => {
      progressBar.update(progress);
    },
    stop: () => {
      progressBar.stop();
    },
    reset: () => {
      progressBar.reset();
    }
  };
}

/**
 * Styled progress bar with custom colors and appearance
 */
export function createStyledProgress(options: {
  title?: string;
  width?: number;
  barChar?: string;
  bracketChar?: string;
  colors?: {
    bar?: any;
    percent?: any;
    eta?: any;
    title?: any;
  };
}) {
  const progressBar = term.progressBar({
    width: options.width || 80,
    title: options.title || 'Loading: ',
    eta: true,
    percent: true,
    titleSize: 12,
    barChar: options.barChar || '█',
    barBracketStyle: options.colors?.title || term.white,
    barStyle: options.colors?.bar || term.brightGreen,
    percentStyle: options.colors?.percent || term.brightYellow,
    etaStyle: options.colors?.eta || term.brightBlue
  });

  return {
    update: (progress: number) => {
      progressBar.update(progress);
    },
    stop: () => {
      progressBar.stop();
    },
    reset: () => {
      progressBar.reset();
    }
  };
}

/**
 * Minimal progress bar without ETA or percentage
 */
export function createMinimalProgress(options: {
  title?: string;
  width?: number;
}) {
  const progressBar = term.progressBar({
    width: options.width || 60,
    title: options.title || '',
    eta: false,
    percent: false,
    titleSize: options.title ? options.title.length : 0,
    barStyle: term.brightCyan
  });

  return {
    update: (progress: number) => {
      progressBar.update(progress);
    },
    stop: () => {
      progressBar.stop();
    },
    reset: () => {
      progressBar.reset();
    }
  };
}

/**
 * Thinking spinner that saves/restores cursor position
 */
export function createThinkingSpinner() {
  term.saveCursor();
  const spinner = createSpinner({ animation: 'coloredImpulse' });
  
  return {
    stop: () => {
      spinner.stopAndRestore();
    }
  };
}

/**
 * Custom colored spinner
 */
export function createSpinner(options: {
  animation?: string;
  interval?: number;
}) {
  const interval = options.interval || 120;
  let currentFrame = 0;
  let spinnerInterval: NodeJS.Timeout | null = null;

  // Custom colored impulse animation
  const coloredImpulse = [
    "∙∙∙",
    term.str.colorRgb(234, 179, 8) + "●" + term.str.defaultColor + "∙∙",  // Yellow dot
    "∙" + term.str.colorRgb(20, 184, 166) + "●" + term.str.defaultColor + "∙",  // Teal dot
    "∙∙" + term.str.colorRgb(217, 70, 239) + "●" + term.str.defaultColor,  // Purple dot
    "∙" + term.str.colorRgb(20, 184, 166) + "●" + term.str.defaultColor + "∙",  // Teal dot
    term.str.colorRgb(234, 179, 8) + "●" + term.str.defaultColor + "∙∙",  // Yellow dot
    "∙∙∙",
    "∙∙∙"
  ];

  const frames = options.animation === 'coloredImpulse' ? coloredImpulse : 
                 ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

  const render = () => {
    term.eraseLine();
    term.column(1);
    
    if (options.animation === 'coloredImpulse') {
      // Simple colored dot animation
      if (currentFrame === 0 || currentFrame === 6 || currentFrame === 7) {
        term("∙∙∙");
      } else if (currentFrame === 1 || currentFrame === 5) { // Yellow
        if (currentFrame === 1) {
          term.colorRgb(234, 179, 8)("●");
          term("∙∙");
        } else {
          term.colorRgb(234, 179, 8)("●");
          term("∙∙");
        }
      } else if (currentFrame === 2 || currentFrame === 4) { // Teal
        term("∙");
        term.colorRgb(20, 184, 166)("●");
        term("∙");
      } else if (currentFrame === 3) { // Purple
        term("∙∙");
        term.colorRgb(217, 70, 239)("●");
      }
    } else {
      term(frames[currentFrame]);
    }
    currentFrame = (currentFrame + 1) % frames.length;
  };

  // Start the spinner
  spinnerInterval = setInterval(render, interval);

  return {
    stop: () => {
      if (spinnerInterval) {
        clearInterval(spinnerInterval);
        spinnerInterval = null;
      }
      term.eraseLine();
      term.column(1);
    },
    stopAndRestore: () => {
      if (spinnerInterval) {
        clearInterval(spinnerInterval);
        spinnerInterval = null;
      }
      term.restoreCursor();
    }
  };
}

/**
 * Multi-step progress with dynamic title updates
 */
export function createMultiStepProgress(steps: string[]) {
  let currentStep = 0;
  const progressBar = term.progressBar({
    width: 80,
    title: `Step 1/${steps.length}: ${steps[0]}`,
    eta: true,
    percent: true,
    titleSize: 30,
    barStyle: term.brightMagenta,
    percentStyle: term.brightWhite,
    etaStyle: term.brightCyan
  });

  return {
    nextStep: () => {
      if (currentStep < steps.length - 1) {
        currentStep++;
        const progress = currentStep / steps.length;
        progressBar.update({
          progress,
          title: `Step ${currentStep + 1}/${steps.length}: ${steps[currentStep]}`
        });
      }
    },
    updateCurrentStep: (progress: number) => {
      const totalProgress = (currentStep + progress) / steps.length;
      progressBar.update(totalProgress);
    },
    complete: () => {
      progressBar.update(1);
      progressBar.stop();
    },
    stop: () => {
      progressBar.stop();
    }
  };
}

/**
 * Example usage functions for demonstration
 */
export class ProgressExamples {
  /**
   * Simulate basic progress
   */
  static async runBasicExample() {
    const progress = createBasicProgress({
      title: 'Downloading: ',
      width: 80,
      showPercent: true,
      showEta: true
    });

    for (let i = 0; i <= 100; i++) {
      progress.update(i / 100);
      await new Promise(resolve => setTimeout(resolve, 50));
    }

    progress.stop();
    term('\n');
  }

  /**
   * Simulate item-based progress
   */
  static async runItemExample() {
    const items = ['file1.txt', 'file2.txt', 'file3.txt', 'file4.txt', 'file5.txt'];
    const progress = createItemProgress({
      title: 'Processing files: ',
      totalItems: items.length,
      width: 80
    });

    for (const item of items) {
      progress.startItem(item);
      
      // Simulate processing time
      await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 2000));
      
      progress.itemDone(item);
    }

    progress.stop();
    term('\n');
  }

  /**
   * Simulate multi-step progress
   */
  static async runMultiStepExample() {
    const steps = [
      'Initializing...',
      'Loading configuration...',
      'Processing data...',
      'Validating results...',
      'Finalizing...'
    ];

    const progress = createMultiStepProgress(steps);

    for (let step = 0; step < steps.length; step++) {
      // Simulate work within each step
      for (let i = 0; i <= 100; i += 10) {
        progress.updateCurrentStep(i / 100);
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      
      if (step < steps.length - 1) {
        progress.nextStep();
      }
    }

    progress.complete();
    term('\n');
  }

  /**
   * Simulate spinner loading
   */
  static async runSpinnerExample() {
    term('Loading data... ');
    const spinner = createSpinner({ animation: 'dotSpinner' });

    await new Promise(resolve => setTimeout(resolve, 3000));
    
    spinner.stop();
    term.eraseLine();
    term.column(1);
    term('Processing... ');
    const spinner2 = createSpinner({ animation: 'coloredImpulse' });
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    spinner2.stop();
    term.eraseLine();
    term.column(1);
    term('Finalizing... ');
    const spinner3 = createSpinner({ animation: 'dotSpinner' });
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    spinner3.stop();
    term.eraseLine();
    term.column(1);
    term.green('✓ Complete!\n');
  }

  /**
   * Simulate AI thinking pattern
   */
  static async runThinkingExample() {
    term('🤖 Assistant: ');
    const thinkingSpinner = createThinkingSpinner();
    
    // Simulate AI thinking time
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    thinkingSpinner.stop();
    term("I'll compare stream.js and chat.js to understand their differences.\n");
  }

  /**
   * Run spinner example only
   */
  static async runAll() {
    term.cyan('Running Thinking Example:\n');
    await this.runThinkingExample();
    
    term.cyan('\nRunning Spinner Example:\n');
    await this.runSpinnerExample();
    
    term.green('\nAll examples completed!\n');
  }
}

// Run examples if this file is executed directly
if (import.meta.main) {
  ProgressExamples.runAll().catch(console.error);
}