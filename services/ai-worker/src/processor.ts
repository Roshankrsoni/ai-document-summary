import { Job } from "bullmq";
import { extractDocumentText } from "./extractor";
import { chunkText } from "./chunker";
import { consolidateSummary, summarizeChunk } from "./llm";
import { saveSummary } from "./database";

export async function processDocument(documentId: string, job: Job) {
  console.log(`Extracting text for ${documentId}`);
  const text = await extractDocumentText(documentId);

  if (!text.trim()) {
    throw new Error("No extractable text found in document");
  }

  await job.updateProgress(10);

  const chunks = chunkText(text, Number(process.env.CHUNK_SIZE ?? 12000));
  if (chunks.length === 0) {
    throw new Error("Document produced no text chunks");
  }

  console.log(`${documentId}: ${chunks.length} chunk(s)`);
  const partialSummaries: string[] = [];

  for (let index = 0; index < chunks.length; index++) {
    const result = await summarizeChunk(chunks[index], index);
    partialSummaries.push(result.summary);

    const progress = 10 + Math.round(((index + 1) / chunks.length) * 75);
    await job.updateProgress(progress);
    console.log(`Summarized chunk ${index + 1}/${chunks.length}`);
  }

  const finalResult = await consolidateSummary(partialSummaries);

  await saveSummary({
    documentId,
    jobId: String(job.id),
    summary: finalResult.summary,
    chunksProcessed: chunks.length,
    provider: finalResult.provider
  });

  await job.updateProgress(100);

  return {
    documentId,
    summary: finalResult.summary,
    chunksProcessed: chunks.length,
    provider: finalResult.provider,
    simulated: false,
    generatedAt: new Date().toISOString()
  };
}
