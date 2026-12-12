/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: { instrumentationHook: true },
  // Slim self-contained server for Docker. Vercel builds without it.
  ...(process.env.SELF_HOST_BUILD === "1" ? { output: "standalone" } : {}),
};
