import { Pool } from "pg";

export const pool = new Pool({
  host: process.env.POSTGRES_HOST ?? "postgres",
  port: Number(process.env.POSTGRES_PORT ?? 5432),
  database: process.env.POSTGRES_DB ?? "ai_platform",
  user: process.env.POSTGRES_USER ?? "app",
  password: process.env.POSTGRES_PASSWORD ?? "local_dev_only_change_me",
  max: 5
});

export async function saveSummary(input: {
  documentId: string;
  jobId: string;
  summary: string;
  chunksProcessed: number;
  provider: string;
}) {
  await pool.query(
    `INSERT INTO document_summaries
       (document_id, job_id, summary, chunks_processed, provider, status)
     VALUES ($1, $2, $3, $4, $5, 'completed')
     ON CONFLICT (job_id) DO UPDATE SET
       summary = EXCLUDED.summary,
       chunks_processed = EXCLUDED.chunks_processed,
       provider = EXCLUDED.provider,
       status = 'completed',
       updated_at = CURRENT_TIMESTAMP`,
    [
      input.documentId,
      input.jobId,
      input.summary,
      input.chunksProcessed,
      input.provider
    ]
  );
}
