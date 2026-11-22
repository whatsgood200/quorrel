import { cardBytes } from "@/lib/card";

// Serves the card whose SHA-256 the Concordium registry entry records. The bytes come only from the id in the path.
export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  const m = /^([0-9]{1,15})\.json$/.exec(file);
  if (!m || !Number.isSafeInteger(Number(m[1]))) {
    return Response.json({ data: null, error: "Cards are served as /cards/base-sepolia/<erc8004 id>.json" }, { status: 404 });
  }
  return new Response(cardBytes(Number(m[1])) as BodyInit, {
    headers: {
      "content-type": "application/json",
      "cache-control": "public, max-age=3600, immutable",
      "access-control-allow-origin": "*",
      "x-content-type-options": "nosniff",
    },
  });
}
