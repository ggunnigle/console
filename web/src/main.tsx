import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider, createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { loadConfig } from "@/services/config";
import "./styles.css";

const router = createRouter({ routeTree, defaultPreload: "intent" });

declare module "@tanstack/react-router" {
  interface Register { router: typeof router }
}

// getConfig() is read synchronously from __root.tsx down, so the config
// fetch has to resolve before the router — and everything under it — first
// mounts. A plain async function rather than top-level await: the
// configured build target (vite.config.ts's default browserslist) predates
// top-level await support and esbuild rejects it at build time.
async function main() {
  await loadConfig();

  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
}

void main();
