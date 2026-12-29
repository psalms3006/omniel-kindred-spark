import { describe, expect, it } from "vitest";
import { PermissionLayer, DEFAULT_PERMISSION_CONFIG, permissionRequestMessage } from "@/lib/agent/permission-layer";
import type { PermissionRequest } from "@/lib/agent/types";

describe("PermissionLayer", () => {
  it("allows autonomous actions", () => {
    const layer = new PermissionLayer(DEFAULT_PERMISSION_CONFIG);
    const result = layer.evaluate("navigate_to_page");
    expect(result.decision).toBe("allowed");
    expect(result.request).toBeUndefined();
  });

  it("requires approval for consequential actions", () => {
    const layer = new PermissionLayer(DEFAULT_PERMISSION_CONFIG);
    const result = layer.evaluate("submit_enquiry");
    expect(result.decision).toBe("requires_approval");
    expect(result.request).toBeDefined();
    if (result.request) {
      expect(result.request.action).toBe("submit_enquiry");
      expect(result.request.approved).toBe(false);
      expect(result.request.denied).toBe(false);
    }
  });

  it("denies hard-prohibited actions", () => {
    const layer = new PermissionLayer(DEFAULT_PERMISSION_CONFIG);
    const result = layer.evaluate("execute_javascript");
    expect(result.decision).toBe("denied");
    expect(result.request).toBeUndefined();
  });

  it("approves and denies pending requests", () => {
    const layer = new PermissionLayer(DEFAULT_PERMISSION_CONFIG);
    const result = layer.evaluate("join_waitlist");
    expect(result.decision).toBe("requires_approval");
    if (!result.request) throw new Error("expected request");

    // Approve
    expect(layer.approve(result.request.id)).toBe(true);
    expect(layer.getRequest(result.request.id)?.approved).toBe(true);

    // Cannot approve again
    expect(layer.approve(result.request.id)).toBe(false);

    // Cannot deny after approval
    expect(layer.deny(result.request.id)).toBe(false);
  });

  it("denies then cannot approve", () => {
    const layer = new PermissionLayer(DEFAULT_PERMISSION_CONFIG);
    const result = layer.evaluate("submit_enquiry");
    if (!result.request) throw new Error("expected request");

    expect(layer.deny(result.request.id)).toBe(true);
    expect(layer.getRequest(result.request.id)?.denied).toBe(true);
    expect(layer.approve(result.request.id)).toBe(false);
  });

  it("lists pending requests", () => {
    const layer = new PermissionLayer(DEFAULT_PERMISSION_CONFIG);
    layer.evaluate("submit_enquiry");
    layer.evaluate("join_waitlist");

    expect(layer.pending().length).toBe(2);
    expect(layer.allRequests().length).toBe(2);
  });

  it("resolves requests", () => {
    const layer = new PermissionLayer(DEFAULT_PERMISSION_CONFIG);
    const result = layer.evaluate("submit_enquiry");
    if (!result.request) throw new Error("expected request");

    layer.approve(result.request.id);
    expect(layer.resolve(result.request.id)).toBe(true);
    expect(layer.pending().length).toBe(0);
    expect(layer.resolve(result.request.id)).toBe(false);
  });

  it("supports custom requireApproval and denied lists", () => {
    const layer = new PermissionLayer({
      ...DEFAULT_PERMISSION_CONFIG,
      requireApproval: ["custom_action"],
      denied: ["forbidden_action"],
    });

    expect(layer.evaluate("custom_action").decision).toBe("requires_approval");
    expect(layer.evaluate("forbidden_action").decision).toBe("denied");
    expect(layer.evaluate("navigate_to_page").decision).toBe("allowed");
  });
});

describe("permissionRequestMessage", () => {
  it("builds a human-readable request", () => {
    const request: PermissionRequest = {
      id: "req-1",
      action: "submit_enquiry",
      description: "submit an enquiry to OMNIEL",
      reason: "This will send your details by email.",
      approved: false,
      denied: false,
    };
    const msg = permissionRequestMessage(request);
    expect(msg).toContain("submit an enquiry to OMNIEL");
    expect(msg).toContain("This will send your details by email.");
    expect(msg).toContain("Shall I go ahead?");
  });
});
