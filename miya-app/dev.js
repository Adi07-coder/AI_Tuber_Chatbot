import { spawn } from 'node:child_process';
import { ensureLmStudioReady, startBackendServer } from './backend-server.js';

async function main() {
  console.log('======================================================');
  console.log('   🌸 FRIDAY AI VTUBER - CONTINUOUS SYSTEM RUNNER 🌸');
  console.log('======================================================');

  // Step 1: Ensure LM Studio local server and Qwen model are active
  await ensureLmStudioReady();

  // Step 2: Start the continuous streaming backend (port 3001)
  startBackendServer();

  // Step 3: Start Vite Dev Server
  console.log('\n[Vite] Starting Frontend Development Server...');
  const isWindows = process.platform === 'win32';
  const npxCmd = isWindows ? 'npx.cmd' : 'npx';

  const viteProcess = spawn(npxCmd, ['vite', '--host'], {
    stdio: 'inherit',
    shell: true,
  });

  viteProcess.on('error', (err) => {
    console.error('Failed to start Vite:', err);
  });

  const cleanup = () => {
    console.log('\nStopping servers...');
    viteProcess.kill();
    process.exit(0);
  };

  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
