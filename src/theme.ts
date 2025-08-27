import { terminal as term } from 'terminal-kit';

/**
 * Centralized theme colors for the application
 * Using hex format for easier customization
 */
export const theme = {
  // Assistant label color (🤖 Assistant:)
  assistantLabel: '#f59e0b',   // amber-500

  // Prompt symbol color (>>)
  promptSymbol: '#f472b6',     // pink-400

  // Tool name color
  toolName: '#fb923c',         // orange-400

  // Reasoning text color
  reasoning: '#a8a29e',        // stone-400 (gray for reasoning)

  // Spinner animation colors
  spinnerColor1: '#fde047',    // yellow-300
  spinnerColor2: '#5eead4',    // teal-300
  spinnerColor3: '#f0abfc',    // fuchsia-300

  // User interrupted message color
  userInterrupted: '#ef4444'   // red-500
};

/**
 * Helper function to convert hex color to RGB values
 */
function hexToRgb(hex: string): { r: number, g: number, b: number } {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16)
  } : { r: 255, g: 255, b: 255 };
}

/**
 * Helper functions to apply theme colors
 */
export const applyColor = {
  assistantLabel: (text: string) => {
    const rgb = hexToRgb(theme.assistantLabel);
    term.bold.colorRgb(rgb.r, rgb.g, rgb.b)(text);
    term.defaultColor();
  },

  promptSymbol: (text: string) => {
    const rgb = hexToRgb(theme.promptSymbol);
    term.colorRgb(rgb.r, rgb.g, rgb.b)(text);
    term.defaultColor();
  },

  toolName: (text: string) => {
    const rgb = hexToRgb(theme.toolName);
    term.bold.colorRgb(rgb.r, rgb.g, rgb.b)(text);
    term.defaultColor();
  },

  spinnerColor1: (text: string) => {
    const rgb = hexToRgb(theme.spinnerColor1);
    term.colorRgb(rgb.r, rgb.g, rgb.b)(text);
    term.defaultColor();
  },

  spinnerColor2: (text: string) => {
    const rgb = hexToRgb(theme.spinnerColor2);
    term.colorRgb(rgb.r, rgb.g, rgb.b)(text);
    term.defaultColor();
  },

  spinnerColor3: (text: string) => {
    const rgb = hexToRgb(theme.spinnerColor3);
    term.colorRgb(rgb.r, rgb.g, rgb.b)(text);
    term.defaultColor();
  },

  reasoning: (text: string) => {
    const rgb = hexToRgb(theme.reasoning);
    term.colorRgb(rgb.r, rgb.g, rgb.b)(text);
    term.defaultColor();
  },

  userInterrupted: (text: string) => {
    const rgb = hexToRgb(theme.userInterrupted);
    term.colorRgb(rgb.r, rgb.g, rgb.b)(text);
    term.defaultColor();
  }
};

/**
 * Helper function to get hex color as ANSI escape sequence
 */
export function getAnsiColor(hexColor: string): string {
  const rgb = hexToRgb(hexColor);
  return `\x1b[38;2;${rgb.r};${rgb.g};${rgb.b}m`;
}
