import app from './app';
import { config } from './config';
import { prisma } from './db';
import { startReplyNotifications } from './replyNotifications';

let stopNotifications: (() => Promise<void>) | undefined;
const server = app.listen(config.port, () => {
  const address = server.address();
  console.log(`Speciallyo API is running on port ${typeof address === "object" && address ? address.port : config.port}`);
  stopNotifications = startReplyNotifications();
});

let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  const deadline = setTimeout(() => process.exit(1), 15_000);
  deadline.unref();
  const close = new Promise<void>((resolve) => server.close(() => resolve()));
  void Promise.allSettled([close, stopNotifications?.()]).then(async () => {
    await prisma.$disconnect();
    clearTimeout(deadline);
  }).catch(() => {
    clearTimeout(deadline);
    process.exitCode = 1;
  });
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
