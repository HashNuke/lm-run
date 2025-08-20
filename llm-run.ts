#!/usr/bin/env bun

import { parseArgs } from "util";
import * as readline from "readline/promises";

async function runInteractiveChat() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  console.log("Interactive chat mode. Type 'exit', '/exit', or Ctrl+C to quit.");

  while (true) {
    try {
      const input = await rl.question("> ");
      
      // Check for exit commands
      if (input.toLowerCase() === "exit" || input === "/exit") {
        console.log("Goodbye!");
        rl.close();
        break;
      }

      // Echo the input back to the user
      console.log(input);
    } catch (error) {
      // Handle Ctrl+C
      console.log("\nGoodbye!");
      rl.close();
      break;
    }
  }
}

async function main() {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      c: {
        type: "boolean",
        short: "c",
        default: false,
      },
    },
    strict: false,
    allowPositionals: true,
  });

  if (values.c) {
    await runInteractiveChat();
  } else {
    console.error("Usage: llm-run -c");
    process.exit(1);
  }
}

// Handle Ctrl+C gracefully
process.on("SIGINT", () => {
  console.log("\nGoodbye!");
  process.exit(0);
});

main().catch((error) => {
  console.error("Error:", error);
  process.exit(1);
});