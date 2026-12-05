CREATE TABLE IF NOT EXISTS document_summaries (
    id BIGSERIAL PRIMARY KEY,
    document_id VARCHAR(100) NOT NULL,
    job_id VARCHAR(150) NOT NULL UNIQUE,
    summary TEXT NOT NULL,
    chunks_processed INTEGER NOT NULL,
    provider VARCHAR(50) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'completed',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_document_summaries_document_id
    ON document_summaries(document_id);
