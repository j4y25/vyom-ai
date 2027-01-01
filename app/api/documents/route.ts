import { currentUser, fail, sameOrigin } from "@/lib/auth";
import { makeId } from "@/lib/db";
import { extractDocumentContent } from "@/lib/documents";

export const maxDuration = 30;

export async function POST(req: Request) {
  const userId = await currentUser();
  if (!userId || !sameOrigin(req)) return fail("Authentication required.", 401);

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return fail("Attach a valid document file (.pdf, .txt, .md, .csv, .json, or code).");
  }

  try {
    const arrayBuffer = await file.arrayBuffer();
    const bytes = Buffer.from(arrayBuffer);
    const parsed = await extractDocumentContent({
      filename: file.name || "document.txt",
      mimeType: file.type || "text/plain",
      bytes,
    });

    return Response.json({
      document: {
        id: makeId(),
        name: file.name || "document.txt",
        mime: file.type || "text/plain",
        sizeBytes: bytes.length,
        charCount: parsed.text.length,
        pageEstimate: parsed.pageEstimate,
        text: parsed.text,
        extractor: parsed.extractor,
      },
      notice:
        "Processed locally on server memory without retaining uploaded files on disk.",
    });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Could not extract document content.");
  }
}
