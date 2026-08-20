import { z } from "zod";
import { getStore } from "@/lib/store";
import { getConfig } from "@/lib/config";
import { ok, fail } from "@/lib/api";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ projectId: string }> };

/**
 * A memory key is a slug bd uses verbatim on the command line, so it is
 * constrained here rather than trusted: no whitespace, no leading dash that
 * could be read as a flag.
 */
const writeSchema = z.object({
  key: z
    .string()
    .trim()
    .min(1, "key is required")
    .max(120)
    .regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, "key must be a slug: letters, digits, . _ -"),
  content: z.string().min(1, "content is required"),
});

const deleteSchema = z.object({ key: z.string().trim().min(1) });

export async function GET(_req: Request, { params }: Ctx) {
  try {
    const { projectId } = await params;
    const store = await getStore(projectId);
    return ok({ memories: await store.memories() });
  } catch (e) {
    return fail(e);
  }
}

/** Create or update — `bd remember --key` updates in place when the key exists. */
export async function PUT(req: Request, { params }: Ctx) {
  try {
    const { projectId } = await params;
    const store = await getStore(projectId);
    const { key, content } = writeSchema.parse(await req.json());
    await store.remember(key, content, getConfig().humanActor);
    return ok({ memories: await store.memories() });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req: Request, { params }: Ctx) {
  try {
    const { projectId } = await params;
    const store = await getStore(projectId);
    const { key } = deleteSchema.parse(await req.json());
    await store.forget(key, getConfig().humanActor);
    return ok({ memories: await store.memories() });
  } catch (e) {
    return fail(e);
  }
}
