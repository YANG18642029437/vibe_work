import { describe, expect, it } from "vitest";
import { assertLocalIntranetRequestAllowed } from "../../src/local-intranet/local-intranet-policy";

const allowlist = [{
  id: "orders",
  protocol: "https" as const,
  host: "dev-api.internal",
  port: 443,
  pathPrefix: "/api/orders",
  methods: ["GET", "POST"],
  description: "orders"
}];

describe("local intranet policy", () => {
  it("allows a request that matches protocol host port path and method", () => {
    expect(assertLocalIntranetRequestAllowed({
      allowlist,
      method: "GET",
      url: "https://dev-api.internal/api/orders/123"
    })).toMatchObject({ allowed: true, entryId: "orders" });
  });

  it("rejects unlisted hosts and methods", () => {
    expect(assertLocalIntranetRequestAllowed({
      allowlist,
      method: "DELETE",
      url: "https://dev-api.internal/api/orders/123"
    })).toMatchObject({ allowed: false, reason: "METHOD_NOT_ALLOWED" });

    expect(assertLocalIntranetRequestAllowed({
      allowlist,
      method: "GET",
      url: "https://other.internal/api/orders/123"
    })).toMatchObject({ allowed: false, reason: "URL_NOT_ALLOWED" });
  });

  it("rejects loopback and metadata hosts by default", () => {
    expect(assertLocalIntranetRequestAllowed({
      allowlist: [{ ...allowlist[0], host: "127.0.0.1" }],
      method: "GET",
      url: "https://127.0.0.1/api/orders/123"
    })).toMatchObject({ allowed: false, reason: "SENSITIVE_HOST_BLOCKED" });
  });

  it("normalizes allowlist hosts that were accidentally saved as full URLs", () => {
    expect(assertLocalIntranetRequestAllowed({
      allowlist: [{ ...allowlist[0], host: "https://dev-api.internal/" }],
      method: "GET",
      url: "https://dev-api.internal/api/orders/123"
    })).toMatchObject({ allowed: true, entryId: "orders" });
  });
});
