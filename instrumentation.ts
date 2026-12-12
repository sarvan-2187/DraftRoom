// Next.js calls register() once on server start. Node-only work lives in instrumentation.node.ts
// so the Edge compile of this file never sees `fs`.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./instrumentation.node");
  }
}
