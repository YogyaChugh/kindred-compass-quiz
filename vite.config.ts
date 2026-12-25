import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

/**
 * Runs the site's server functions (api/*.ts) under `npm run dev`, as Vercel does live, with
 * the settings from .env.local. Only this computer can use them, since they spend real money.
 */
const localApi = (mode: string): Plugin => ({
  name: "local-api",
  apply: "serve",
  configureServer(server) {
    for (const [k, v] of Object.entries(loadEnv(mode, __dirname, ""))) process.env[k] ??= v;
    server.middlewares.use(async (req, res, next) => {
      const path = req.url?.split("?")[0];
      if (path !== "/api/pattern" && path !== "/api/lead") return next();
      const from = req.socket.remoteAddress ?? "";
      if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(from)) {
        res.statusCode = 403;
        return res.end();
      }
      try {
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(c as Buffer);
        const mod = await server.ssrLoadModule(`${path}.ts`);
        const headers = new Headers();
        for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
        headers.delete("x-real-ip");
        const request = new Request(`http://${req.headers.host}${req.url}`, {
          method: req.method,
          headers,
          body: req.method === "POST" ? Buffer.concat(chunks) : undefined,
        });
        const out: Response = await (req.method === "POST" ? mod.POST(request) : mod.GET(request));
        res.statusCode = out.status;
        out.headers.forEach((v, k) => res.setHeader(k, v));
        res.end(await out.text());
      } catch (e) {
        next(e);
      }
    });
  },
});

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [react(), localApi(mode), mode === "development" && componentTagger()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime"],
  },
}));
