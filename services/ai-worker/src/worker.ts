import { Worker } from "bullmq";
import IORedis from "ioredis";
import { pool } from "./database";
import { processDocument } from "./processor";

const connection = new IORedis({
  host: process.env.REDIS_HOST ?? "redis",
  port: Number(process.env.REDIS_PORT ?? 6379),
  maxRetriesPerRequest: null
});

const worker = new Worker(
  "document-summary",
  async (job) => processDocument(job.data.documentId, job),
  {
    connection,
    concurrency: Number(process.env.WORKER_CONCURRENCY ?? 2)
  }
);

worker.on("active", (job) => console.log(`Job ${job.id} active`));
worker.on("completed", (job, result) => {
  console.log(`Job ${job.id} completed`, {
    chunksProcessed: result.chunksProcessed,
    provider: result.provider
  });
});
worker.on("failed", (job, error) => {
  console.error(`Job ${job?.id} failed: ${error.message}`);
});
worker.on("error", (error) => console.error("Worker error:", error));

async function shutdown() {
  console.log("Worker shutting down...");
  await worker.close();
  await connection.quit();
  await pool.end();
  process.exit(0);
}

process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);

console.log("Document Summary Worker started");
