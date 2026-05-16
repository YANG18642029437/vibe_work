import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { SessionSupervisor } from "../sessions/session-supervisor";
import { MAX_UPLOAD_FILES_PER_REQUEST } from "../uploads/uploaded-file";
import { storeUploadedPart } from "../uploads/upload-service";

export interface UploadRouteOptions {
  supervisor: SessionSupervisor;
}

export async function registerUploadRoutes(app: FastifyInstance, options: UploadRouteOptions) {
  app.post("/v1/sessions/:sessionId/uploads", async (request, reply) => {
    const params = z.object({ sessionId: z.string().min(1) }).parse(request.params);
    let process;
    try {
      process = options.supervisor.requireProcess(params.sessionId);
    } catch (error) {
      const message = error instanceof Error ? error.message : "SESSION_NOT_FOUND";
      return reply.code(404).send({ error: { code: message, message } });
    }

    try {
      const uploads = [];
      for await (const part of request.files()) {
        if (part.type !== "file") {
          continue;
        }
        if (uploads.length >= MAX_UPLOAD_FILES_PER_REQUEST) {
          throw new Error("UPLOAD_TOO_MANY_FILES");
        }
        uploads.push(await storeUploadedPart({
          stateRoot: process.view.stateRoot,
          part
        }));
      }
      if (uploads.length === 0) {
        throw new Error("UPLOAD_FILE_REQUIRED");
      }
      return {
        sessionId: params.sessionId,
        uploads
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "UPLOAD_WRITE_FAILED";
      const statusCode = message === "UPLOAD_WRITE_FAILED" ? 500 : 400;
      return reply.code(statusCode).send({ error: { code: message, message } });
    }
  });
}
