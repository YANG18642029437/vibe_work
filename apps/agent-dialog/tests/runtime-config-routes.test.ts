import { describe, expect, it } from "vitest";
import { buildServer } from "../src/server";

describe("runtime config routes", () => {
  it("returns a structured 404 when listing configs for a missing session", async () => {
    const app = await buildServer();
    try {
      const response = await app.inject({
        method: "GET",
        url: "/v1/sessions/adlg_missing/runtime-configs"
      });

      expect(response.statusCode).toBe(404);
      expect(response.json()).toMatchObject({
        error: {
          code: "SESSION_NOT_FOUND"
        }
      });
    } finally {
      await app.close();
    }
  });
});
