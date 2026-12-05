import { randomUUID } from "node:crypto";
import { Job } from "bullmq";
import { Pool } from "pg";
import { documentQueue } from "./queue";

const pool = new Pool({
  host: process.env.POSTGRES_HOST ?? "postgres",
  port: Number(process.env.POSTGRES_PORT ?? 5432),
  database: process.env.POSTGRES_DB ?? "ai_platform",
  user: process.env.POSTGRES_USER ?? "app",
  password: process.env.POSTGRES_PASSWORD ?? "local_dev_only_change_me"
});

const documentRoot = process.env.DOCUMENT_ROOT ?? "/data/documents";
const safeDocumentId = /^[a-zA-Z0-9_-]{1,100}$/;

export const resolvers = {
  Query: {
    documentSummary: async (_: unknown, { jobId }: { jobId: string }) => {
      // Prefer durable database result after completion.
      const saved = await pool.query(
        `SELECT document_id, job_id, summary, chunks_processed, status
         FROM document_summaries WHERE job_id = $1`,
        [jobId]
      );

      if (saved.rowCount) {
        const row = saved.rows[0];
        return {
          jobId: row.job_id,
          documentId: row.document_id,
          status: row.status,
          progress: 100,
          summary: row.summary,
          chunksProcessed: row.chunks_processed,
          error: null
        };
      }

      const job = await Job.fromId(documentQueue, jobId);
      if (!job) return null;

      return {
        jobId: job.id,
        documentId: job.data.documentId,
        status: await job.getState(),
        progress: typeof job.progress === "number" ? job.progress : 0,
        summary: null,
        chunksProcessed: null,
        error: job.failedReason ?? null
      };
    }
  },

  Mutation: {
    summarizeDocument: async (
      _: unknown,
      { documentId }: { documentId: string }
    ) => {
      if (!safeDocumentId.test(documentId)) {
        throw new Error("Invalid documentId. Use letters, numbers, _ or - only.");
      }

      // The document is pre-positioned in the shared documents folder.
      const fs = await import("node:fs/promises");
      const path = await import("node:path");
      const root = path.resolve(documentRoot);
      let exists = false;

      for (const extension of [".pdf", ".docx", ".txt"]) {
        const candidate = path.resolve(root, `${documentId}${extension}`);
        if (!candidate.startsWith(`${root}${path.sep}`)) {
          throw new Error("Invalid document path.");
        }
        try {
          await fs.access(candidate);
          exists = true;
          break;
        } catch {
          // Try the next supported extension.
        }
      }

      if (!exists) {
        throw new Error(`Document ${documentId} was not found in the documents folder.`);
      }

      const job = await documentQueue.add(
        "summarize",
        { documentId },
        { jobId: `summary-${documentId}-${randomUUID()}` }
      );

      return {
        jobId: job.id,
        documentId,
        status: await job.getState(),
        progress: 0,
        summary: null,
        chunksProcessed: null,
        error: null
      };
    }
  }
};
