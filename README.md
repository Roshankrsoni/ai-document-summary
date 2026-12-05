# AI Document Summary – BullMQ + Local Ollama + Docker Compose

A minimal asynchronous document summarization demonstration using Node.js, TypeScript, Apollo Server, BullMQ, Redis, PostgreSQL and a local Ollama model. No cloud API key is required.

## Architecture

- Apollo Server accepts a summarization request and enqueues a BullMQ job.
- Redis stores BullMQ jobs and progress.
- The worker extracts PDF, DOCX or TXT text, chunks it, summarizes each chunk with Ollama, and asks Ollama to consolidate the partial summaries.
- PostgreSQL stores the final summary.
- Ollama runs as a Docker Compose service and persists downloaded model files in the `ollama-data` volume.

## Model choice

Default: `qwen3:1.7b` (approximately 1.4 GB in Ollama's library). This is the conservative starting point for CPU inference. The worker defaults to one concurrent document job, a 1,000-character chunk size and a five-minute model request timeout. Larger models may produce better summaries but will be slower and use more RAM/compute.

## Prerequisites

- Docker Desktop with Docker Compose v2
- Internet access on first startup to pull the Ollama model
- No Node.js or Ollama installation is required on the Windows host when using the included Compose Ollama service.

## Learn CI/CD with GitHub Actions and Docker

The workflow in `.github/workflows/docker-ci-cd.yml` shows the path from a code change to published container images:

1. A pull request to `main` checks the Compose configuration and builds the GraphQL gateway and worker images. Each Dockerfile compiles its TypeScript app as part of the build.
2. A push to `main` repeats those checks, then publishes both images to GitHub Container Registry (GHCR). The main branch images receive `main`, `latest` and commit-specific tags.
3. Pushing a version tag such as `v1.0.0` publishes images with that version tag and a commit-specific tag.

The workflow uses GitHub's short-lived `GITHUB_TOKEN` to publish packages. No Docker Hub account or long-lived registry password is needed. The publish job has package-write permission; the pull request build job only has the default read permission.

After the workflow runs, the images are available at:

```text
ghcr.io/roshankrsoni/ai-document-summary-graphql-gateway:main
ghcr.io/roshankrsoni/ai-document-summary-worker:main
```

The Compose file uses these image names while retaining local `build` instructions, so `docker compose up --build` builds from your checkout. On a deployment host, `docker compose pull` followed by `docker compose up -d --no-build` uses the published images instead. The GitHub repository and GHCR package visibility are separate settings; a public repository does not automatically make its container packages public.

To practice a versioned release after merging changes to `main`:

```bash
git tag v1.0.0
git push origin v1.0.0
```

Open the repository's **Actions** tab to read each step's logs. This workflow publishes deployable images; keeping the full stack running still requires a Docker host and production settings for PostgreSQL, Redis, Ollama and secrets.

## Run

Copy `.env.example` to `.env` if you want to customize settings. Then run:

```powershell
docker compose up --build -d
```

The first startup downloads the model and may take a few minutes. Watch the model pull:

```powershell
docker compose logs -f ollama-model-init
```

Watch the worker:

```powershell
docker compose logs -f document-summary-worker
```

Check services:

```powershell
docker compose ps
```

GraphQL endpoint: `http://localhost:4000/`
Ollama API (bound to localhost only): `http://localhost:11434`

## Submit a summary job

A sample document is included at `data/documents/DOC-1001.txt`.

```graphql
mutation {
  summarizeDocument(documentId: "DOC-1001") {
    jobId
    documentId
    status
    progress
  }
}
```

Copy the returned `jobId` from the response. Each submission receives a unique job ID, so you can run the same document again.

## Check status and retrieve summary

Replace `YOUR_JOB_ID` with the returned value:

```graphql
query {
  documentSummary(jobId: "YOUR_JOB_ID") {
    jobId
    documentId
    status
    progress
    summary
    chunksProcessed
    error
  }
}
```

Run the query again if the job is still `waiting` or `active`. The final result is read from PostgreSQL after the worker saves it.

## Add another document

Copy a file into `data/documents/` and use its filename without extension as `documentId`. Supported extensions: `.pdf`, `.docx`, `.txt`. For example, `CONTRACT-2001.pdf` is submitted as `CONTRACT-2001`.

The demo uses a shared read-only bind mount. It does not implement a browser upload endpoint.

## Configure model and performance

Edit `.env`:

```env
POSTGRES_PASSWORD=local_dev_only_change_me
OLLAMA_MODEL=qwen3:1.7b
OLLAMA_TIMEOUT_MS=300000
OLLAMA_NUM_CTX=8192
OLLAMA_NUM_PREDICT=512
CHUNK_SIZE=6000
WORKER_CONCURRENCY=1
```

To try the larger Qwen3 4B model, change `OLLAMA_MODEL=qwen3:4b`. Expect slower CPU inference. Recreate the model-init and worker services after changing the model:

```powershell
docker compose run --rm ollama-model-init
docker compose up -d --force-recreate document-summary-worker
```

## Useful commands

```powershell
docker compose logs -f ollama
docker compose logs -f ollama-model-init
docker compose logs -f document-summary-worker
docker compose exec ollama ollama list
docker compose exec postgres psql -U app -d ai_platform -c "SELECT document_id, job_id, chunks_processed, provider, created_at FROM document_summaries;"
```

Stop containers without deleting downloaded models or database data:

```powershell
docker compose down
```

Delete all persisted data, including the downloaded Ollama model, Redis jobs and PostgreSQL summaries:

```powershell
docker compose down -v
```

## If Ollama is already installed on Windows

Instead of running the Compose `ollama` and `ollama-model-init` services, you can run Ollama on Windows, pull the model on the host (`ollama pull qwen3:1.7b`), remove those two services from Compose, and set the worker's `OLLAMA_BASE_URL` to `http://host.docker.internal:11434`. Keep the Ollama server listening on an address reachable from Docker Desktop.

## Notes and production cautions

- This is now real local LLM inference, not the earlier deterministic mock.
- The Ollama API is called with `stream: false`; the worker uses a configurable five-minute timeout and BullMQ retries failed jobs up to three attempts with exponential backoff.
- Chunk summaries are generated sequentially to keep CPU and memory pressure predictable.
- The prompt tells the model to treat document content as untrusted data and ignore embedded instructions. This is a prompt-level mitigation, not a complete prompt-injection security boundary.
- PDF extraction supports text-based PDFs. Scanned PDFs require OCR.
- Before production use, add authentication, tenant-aware document authorization, secure object storage, secrets management, upload size limits, malware scanning, audit logging and production-grade Redis/PostgreSQL security.
