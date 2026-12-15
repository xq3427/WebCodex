import { runXjbUpdateRunner } from './xjb-updater-runtime.js';
await runXjbUpdateRunner(process.argv[2] ?? '').catch(() => { process.exitCode = 1; });
