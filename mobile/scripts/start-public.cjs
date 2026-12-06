const { spawn } = require('node:child_process');

// Remove stale proxy variables only for Expo/ngrok. Keep the user's global
// environment unchanged for other tools.
const env = { ...process.env };
for (const key of [
  'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY',
  'http_proxy', 'https_proxy', 'all_proxy',
]) delete env[key];

// Use Expo's current account-signed tunnel for Expo Go QR links. The legacy
// bundled ngrok agent is no longer accepted by the ngrok service.
env.EXPO_UNSTABLE_TUNNEL_V2 = '1';

// Keep the public launcher deterministic even when a developer has a stale
// .env.local pointing at an unavailable tunnel. These flags are consumed here
// and never forwarded to Expo's argument parser.
const launchArgs = process.argv.slice(2);
const demoIndex = launchArgs.indexOf('--demo');
if (demoIndex !== -1) {
  launchArgs.splice(demoIndex, 1);
  env.EXPO_PUBLIC_DEMO_MODE = '1';
  env.EXPO_PUBLIC_API_URL = '';
}
const auditIndex = launchArgs.indexOf('--audit');
if (auditIndex !== -1) {
  launchArgs.splice(auditIndex, 1);
  env.EXPO_PUBLIC_AUDIT_MODE = '1';
}
const apiArgIndex = launchArgs.findIndex((arg) => arg === '--api-url' || arg.startsWith('--api-url='));
if (apiArgIndex !== -1) {
  const apiArg = launchArgs[apiArgIndex];
  const apiUrl = apiArg === '--api-url' ? launchArgs[apiArgIndex + 1] : apiArg.slice('--api-url='.length);
  launchArgs.splice(apiArgIndex, apiArg === '--api-url' ? 2 : 1);
  if (!apiUrl) throw new Error('--api-url requires a URL or an empty value');
  env.EXPO_PUBLIC_API_URL = apiUrl;
  env.EXPO_PUBLIC_DEMO_MODE = '0';
}

const expoCli = require.resolve('expo/bin/cli');
const child = spawn(process.execPath, [expoCli, 'start', '--tunnel', '--go', ...launchArgs], {
  cwd: process.cwd(),
  env,
  stdio: 'inherit',
});

child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 1);
});
