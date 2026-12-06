import { defineConfig, loadEnv } from "vite";
import { nodePolyfills } from "vite-plugin-node-polyfills";

export default defineConfig(({ mode }) => {
  // Loads .env files. KOIOS_TOKEN has no VITE_ prefix, so it is only used here
  // on the dev/preview server and is never bundled into browser JavaScript.
  const env = loadEnv(mode, process.cwd(), "");

  // Koios' POST responses don't include CORS headers, so browsers block direct
  // calls. The app calls /koios/... on its own origin and this proxy forwards
  // the request to Koios Preprod.
  const koiosProxy = {
    "/koios": {
      target: "https://preprod.koios.rest",
      changeOrigin: true,
      rewrite: (path) => path.replace(/^\/koios/, "/api/v1"),
      configure: (proxy) => {
        proxy.on("proxyReq", (proxyReq) => {
          proxyReq.removeHeader("authorization");
          proxyReq.removeHeader("origin");
          if (env.KOIOS_TOKEN) proxyReq.setHeader("authorization", `Bearer ${env.KOIOS_TOKEN}`);
        });
      },
    },
  };

  return {
    plugins: [
      // Mesh SDK depends on Node.js built-ins (Buffer, process, stream...).
      // Browsers don't have them, so this plugin provides browser versions.
      nodePolyfills({
        include: ["buffer", "process", "events", "stream", "util", "crypto"],
        globals: { Buffer: true, global: true, process: true },
      }),
    ],
    server: {
      // The Aiken blueprint (../plutus.json) lives one folder above this app.
      fs: { allow: [".."] },
      proxy: koiosProxy,
    },
    preview: { proxy: koiosProxy },
  };
});
