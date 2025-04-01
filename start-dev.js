import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

// Setup __dirname equivalent for ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Create api directory if it doesn't exist
const apiDir = path.join(__dirname, 'api', 'openai');
if (!fs.existsSync(apiDir)) {
  fs.mkdirSync(apiDir, { recursive: true });
}

// Function to start a process
function startProcess(command, args, name) {
  console.log(`Starting ${name}...`);
  
  const proc = spawn(command, args, {
    stdio: 'pipe',
    shell: true
  });
  
  proc.stdout.on('data', (data) => {
    console.log(`[${name}] ${data.toString().trim()}`);
  });
  
  proc.stderr.on('data', (data) => {
    console.error(`[${name}] ${data.toString().trim()}`);
  });
  
  proc.on('close', (code) => {
    console.log(`${name} process exited with code ${code}`);
  });
  
  return proc;
}

// Start both servers
const frontendServer = startProcess('npm', ['run', 'dev'], 'Frontend');
const backendServer = startProcess('node', ['--experimental-modules', 'server.js'], 'Backend');

// Handle process termination
process.on('SIGINT', () => {
  console.log('Shutting down servers...');
  frontendServer.kill();
  backendServer.kill();
  process.exit(0);
}); 