import fs from "node:fs/promises";
import path from "node:path";
import pdf from "pdf-parse";
import mammoth from "mammoth";

export async function extractDocumentText(documentId: string): Promise<string> {
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(documentId)) {
    throw new Error("Invalid document ID");
  }

  const root = path.resolve(process.env.DOCUMENT_ROOT ?? "/data/documents");
  let filePath: string | undefined;

  for (const extension of [".pdf", ".docx", ".txt"]) {
    const candidate = path.resolve(root, `${documentId}${extension}`);
    if (!candidate.startsWith(`${root}${path.sep}`)) {
      throw new Error("Invalid document path");
    }
    try {
      await fs.access(candidate);
      filePath = candidate;
      break;
    } catch {
      // Try next extension.
    }
  }

  if (!filePath) {
    throw new Error(`Document ${documentId} not found`);
  }

  const extension = path.extname(filePath).toLowerCase();

  if (extension === ".pdf") {
    const buffer = await fs.readFile(filePath);
    const parsed = await pdf(buffer);
    return parsed.text;
  }

  if (extension === ".docx") {
    const parsed = await mammoth.extractRawText({ path: filePath });
    return parsed.value;
  }

  return fs.readFile(filePath, "utf8");
}
