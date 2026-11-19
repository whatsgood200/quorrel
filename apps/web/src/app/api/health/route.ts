// Liveness for the deployed skeleton: lets us debug the live demo in seconds.
// Route handlers are not cached by default in Next 16, so this runs per request.

export function GET() {
  return Response.json({
    data: {
      status: "ok",
      service: "quorrel-web",
      adapter: process.env.NEXT_PUBLIC_CHAIN_ADAPTER ?? "mock",
      time: new Date().toISOString(),
    },
    error: null,
  });
}
