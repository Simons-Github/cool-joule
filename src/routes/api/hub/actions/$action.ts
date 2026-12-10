import { createFileRoute } from "@tanstack/react-router";

/** Signierte Aktionen vom Berger Labs Hub (z. B. Gewicht eintragen) */
export const Route = createFileRoute("/api/hub/actions/$action")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const { handleHubActionRequest } = await import("@/lib/hub-actions.server");
        return handleHubActionRequest(request, params.action);
      },
    },
  },
});
