/** Runs once when a Next.js server starts. Starts the background worker (emails, reminders). */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startWorker } = await import("./lib/worker");
    startWorker();
  }
}
