import { describe, it, expect } from "vitest";
import { checkPassword } from "@/lib/password-strength";

describe("checkPassword", () => {
  it("rejects short passwords", () => expect(checkPassword("Ab1!").valid).toBe(false));
  it("rejects passwords without a symbol", () => expect(checkPassword("Abcdefg1").valid).toBe(false));
  it("accepts passwords meeting every rule", () => expect(checkPassword("Abcdef1!").valid).toBe(true));
});
