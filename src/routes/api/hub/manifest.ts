import { createFileRoute } from "@tanstack/react-router";
import { HUB_MANIFEST } from "@/lib/hub-manifest";

/** Öffentlich: beschreibt, welche Ereignisse Cool Joule an den Berger Labs Hub sendet */
export const Route = createFileRoute("/api/hub/manifest")({
  server: {
    handlers: {
      GET: async () => Response.json(HUB_MANIFEST, { headers: { "cache-control": "no-store" } }),
    },
  },
});
