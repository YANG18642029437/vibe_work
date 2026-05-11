import type { FastifyInstance } from "fastify";
import type { AgentDialogGatewayConfig } from "../config";
import { buildProviderCatalog } from "../providers/provider-catalog";

export interface ProviderRouteOptions {
  gateway?: AgentDialogGatewayConfig;
}

export async function registerProviderRoutes(app: FastifyInstance, options: ProviderRouteOptions = {}) {
  app.get("/v1/providers", async () => buildProviderCatalog({ gateway: options.gateway }));
}
