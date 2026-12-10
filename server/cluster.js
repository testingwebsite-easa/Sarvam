import './env.js';
import cluster from 'node:cluster';
import os from 'node:os';
import { getStoredContent, seedAdminIfEmpty } from './db.js';
import { defaultEventsCatalog, defaultScheduleData } from './validation.js';

// Force explicit round-robin distribution across all platforms including Windows
cluster.schedulingPolicy = cluster.SCHED_RR;

const WORKER_COUNT = Math.max(
  2,
  Math.min(8, Number(process.env.CLUSTER_WORKERS || Math.min(4, os.cpus().length || 2)))
);

if (cluster.isPrimary) {
  await seedAdminIfEmpty(
    process.env.ADMIN_USERNAME || 'admin',
    process.env.ADMIN_PASSWORD || 'sarvam2027admin'
  );
  await getStoredContent('events', defaultEventsCatalog.events);
  await getStoredContent('schedule', defaultScheduleData);

  console.log(
    `[SARVAM-CLUSTER] Primary PID ${process.pid} spawning ${WORKER_COUNT} workers (round-robin)...`
  );

  for (let i = 0; i < WORKER_COUNT; i++) {
    cluster.fork({
      ...process.env,
      CLUSTER_MODE: 'true',
      WORKER_ID: `cluster-${i + 1}`,
    });
  }

  let shuttingDown = false;

  cluster.on('exit', (worker, code, signal) => {
    if (shuttingDown) return;
    console.warn(
      `[SARVAM-CLUSTER] Worker PID ${worker.process.pid} exited (code=${code}, signal=${signal}); restarting...`
    );
    cluster.fork({
      ...process.env,
      CLUSTER_MODE: 'true',
      WORKER_ID: `cluster-reborn-${worker.id}`,
    });
  });

  const shutdown = (sig) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[SARVAM-CLUSTER] ${sig} received, shutting down workers...`);
    for (const id in cluster.workers) {
      cluster.workers[id]?.process.kill('SIGTERM');
    }
    setTimeout(() => process.exit(0), 1500).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
} else {
  await import('./index.js');
}
