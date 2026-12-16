import { z } from "zod";

export async function parseBody<T extends z.ZodType>(req: Request, schema: T) {
  const json = await req.json().catch(() => undefined);
  const result = schema.safeParse(json);
  if (!result.success) {
    return { error: Response.json({ error: z.prettifyError(result.error) }, { status: 400 }) } as const;
  }
  return { data: result.data as z.infer<T> } as const;
}
