import {terminal as term} from 'terminal-kit';

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Save cursor position
term.saveCursor();

// Write some lines
term('Line 1\n');
term('Line 2\n');
term('Line 3\n');

await sleep(2000);

// Restore cursor to saved position
term.restoreCursor();

// Erase everything below the cursor
term.eraseDisplayBelow();

// You can also erase the current line
term.eraseLine();

// Write again at the restored position
term('Overwritten Line A\n');
term('Overwritten Line B\n');
