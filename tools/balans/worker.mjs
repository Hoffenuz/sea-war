import { parentPort } from 'node:worker_threads';
import { run } from './duel.ts';

parentPort.on('message', ({ job, i }) => parentPort.postMessage({ i, result: run(job) }));
