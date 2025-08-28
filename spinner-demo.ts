#!/usr/bin/env bun

/**
 * Demo script for the spinner implementation
 * Run with: bun spinner-demo.ts
 */

import { createSpinner } from './src/spinner';

async function spinnerDemo() {
  console.log('🎯 Spinner Demo');
  console.log('===============\n');

  console.log('Creating spinner...');
  const spinner = createSpinner();
  
  console.log('Starting spinner for 5 seconds:');
  process.stdout.write('Loading: ');
  spinner.start();
  
  await new Promise(resolve => setTimeout(resolve, 5000));
  
  spinner.stop();
  console.log(' ✅ Complete!\n');

  console.log('Testing multiple spinners:');
  
  const spinner1 = createSpinner();
  const spinner2 = createSpinner();
  
  process.stdout.write('Task 1: ');
  spinner1.start();
  
  await new Promise(resolve => setTimeout(resolve, 2000));
  
  process.stdout.write('\nTask 2: ');
  spinner2.start();
  
  await new Promise(resolve => setTimeout(resolve, 2000));
  
  spinner1.stop();
  console.log(' ✅ Task 1 done!');
  
  await new Promise(resolve => setTimeout(resolve, 1000));
  
  spinner2.stop();
  console.log(' ✅ Task 2 done!\n');
  
  console.log('Demo completed! 🎉');
}

// Run demo
spinnerDemo().catch(console.error);