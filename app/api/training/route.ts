import { db, makeId, validId } from "@/lib/db";
import { currentUserProfile, fail, sameOrigin } from "@/lib/auth";
import { chunkKnowledgeDoc, toFineTuneJsonl } from "@/lib/training";
import type { TrainingItem } from "@/lib/types";

export async function GET(req: Request) {
  const user = await currentUserProfile();
  if (!user) return fail("Sign in", 401);
  const d = await db();
  const items = await d
    .collection<TrainingItem>("training")
    .find({ userId: user._id })
    .sort({ updatedAt: -1 })
    .limit(200)
    .toArray();

  const format = new URL(req.url).searchParams.get("format");
  if (format === "jsonl") {
    const jsonl = toFineTuneJsonl(items, "You are VYOM, an independent multilingual AI assistant.");
    return new Response(jsonl, {
      headers: {
        "content-type": "application/x-ndjson; charset=utf-8",
        "content-disposition": `attachment; filename="vyom-training-dataset.jsonl"`,
      },
    });
  }

  return Response.json({ items });
}

export async function POST(req: Request) {
  const user = await currentUserProfile();
  if (!user || !sameOrigin(req)) return fail("Not allowed", 403);

  const body = (await req.json().catch(() => ({}))) as {
    kind?: "qa" | "doc";
    prompt?: string;
    response?: string;
    title?: string;
    content?: string;
    tags?: string[];
  };

  const d = await db();
  const col = d.collection<TrainingItem>("training");
  const now = new Date().toISOString();
  const tags = Array.isArray(body.tags)
    ? body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 8)
    : [];

  if (body.kind === "doc") {
    const title = String(body.title ?? "").trim();
    const content = String(body.content ?? "").trim();
    if (!title || !content) return fail("Title and knowledge content are required.");
    const chunks = chunkKnowledgeDoc(title, content);
    const created: TrainingItem[] = [];
    for (const chunk of chunks) {
      const item: TrainingItem = {
        _id: makeId(),
        userId: user._id,
        kind: "doc",
        prompt: chunk.prompt,
        response: chunk.response,
        tags,
        createdAt: now,
        updatedAt: now,
      };
      await col.insertOne(item);
      created.push(item);
    }
    return Response.json({ ok: true, items: created });
  }

  const prompt = String(body.prompt ?? "").trim();
  const response = String(body.response ?? "").trim();
  if (!prompt || !response) return fail("Prompt and ideal response are required.");

  // If updating same exact prompt for this user, overwrite cleanly
  const existing = await col.find({ userId: user._id, kind: "qa" }).toArray();
  const dup = existing.find((x) => x.prompt.toLowerCase() === prompt.toLowerCase());
  if (dup) {
    await col.updateOne(
      { _id: dup._id, userId: user._id },
      { $set: { response, tags, updatedAt: now } }
    );
    return Response.json({ ok: true, items: [{ ...dup, response, tags, updatedAt: now }] });
  }

  const item: TrainingItem = {
    _id: makeId(),
    userId: user._id,
    kind: "qa",
    prompt: prompt.slice(0, 1200),
    response: response.slice(0, 8000),
    tags,
    createdAt: now,
    updatedAt: now,
  };
  await col.insertOne(item);
  return Response.json({ ok: true, items: [item] });
}

export async function PATCH(req: Request) {
  const user = await currentUserProfile();
  if (!user || !sameOrigin(req)) return fail("Not allowed", 403);
  const body = (await req.json().catch(() => ({}))) as {
    id?: string;
    prompt?: string;
    response?: string;
    tags?: string[];
  };
  if (!validId(body.id)) return fail("Invalid id", 404);
  const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
  if (typeof body.prompt === "string" && body.prompt.trim()) patch.prompt = body.prompt.trim();
  if (typeof body.response === "string" && body.response.trim()) patch.response = body.response.trim();
  if (Array.isArray(body.tags)) patch.tags = body.tags.map((t) => String(t).trim()).filter(Boolean);

  const res = await (await db())
    .collection("training")
    .updateOne({ _id: body.id, userId: user._id }, { $set: patch });
  if (!res.matchedCount) return fail("Training item not found", 404);
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  const user = await currentUserProfile();
  if (!user || !sameOrigin(req)) return fail("Not allowed", 403);
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!validId(id)) return fail("Invalid id", 404);
  await (await db()).collection("training").deleteOne({ _id: id, userId: user._id });
  return Response.json({ ok: true });
}
