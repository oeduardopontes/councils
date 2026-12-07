import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/auth";

describe("password hashing", () => {
  it("verifies the right password and rejects the wrong one", () => {
    const stored = hashPassword("a-long-enough-password");
    expect(stored.startsWith("scrypt$")).toBe(true);
    expect(verifyPassword("a-long-enough-password", stored)).toBe(true);
    expect(verifyPassword("a-long-enough-passworD", stored)).toBe(false);
  });

  it("salts each hash", () => {
    expect(hashPassword("same-password")).not.toBe(hashPassword("same-password"));
  });

  it("rejects malformed stored hashes", () => {
    expect(verifyPassword("x", "not-a-hash")).toBe(false);
  });
});
