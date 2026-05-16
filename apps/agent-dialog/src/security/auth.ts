import type { FastifyRequest } from "fastify";

export function assertInternalToken(request: FastifyRequest, token?: string): void {
  if (!token) {
    return;
  }

  const authorization = request.headers.authorization;
  if (authorization !== `Bearer ${token}`) {
    throw new Error("UNAUTHORIZED");
  }
}
