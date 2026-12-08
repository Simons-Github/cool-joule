import { describe, expect, it } from "vitest";
import {
  aiKeySuffix,
  normalizeAiApiKey,
  toAiProvider,
  toAiKeyStatus,
  validateAiApiKey,
} from "./ai-api-key";

describe("validateAiApiKey", () => {
  it("rejects empty and short keys", () => {
    expect(validateAiApiKey("")).toMatch(/eingeben/i);
    expect(validateAiApiKey("   ")).toMatch(/eingeben/i);
    expect(validateAiApiKey("short")).toMatch(/zu kurz/i);
  });

  it("rejects whitespace and illegal characters", () => {
    expect(validateAiApiKey("AIzaSyExample SecretKeyValue12")).toMatch(/Leerzeichen/);
    expect(validateAiApiKey("AIzaSyExampleSecretKeyValue12!")).toMatch(/ungültige Zeichen/);
  });

  it("accepts Google-style and dotted keys, including surrounding spaces", () => {
    expect(validateAiApiKey("AIzaSyExampleSecretKeyValue12")).toBeNull();
    expect(validateAiApiKey("  AQ.ExampleUserGeminiKeyValue12  ")).toBeNull();
  });
});

describe("normalizeAiApiKey", () => {
  it("trims a valid key", () => {
    expect(normalizeAiApiKey("  AIzaSyExampleSecretKeyValue12  ")).toBe(
      "AIzaSyExampleSecretKeyValue12",
    );
  });

  it("throws for empty input", () => {
    expect(() => normalizeAiApiKey("")).toThrow(/eingeben/i);
    expect(() => normalizeAiApiKey(null)).toThrow(/eingeben/i);
  });
});

describe("toAiKeyStatus", () => {
  it("never includes apiKey or ciphertext", () => {
    const empty = toAiKeyStatus(null);
    expect(empty).toEqual({ configured: false, suffix: null, provider: null });
    expect(empty).not.toHaveProperty("apiKey");
    expect(empty).not.toHaveProperty("ciphertext");

    const configured = toAiKeyStatus({ key_suffix: "ab12", provider: "groq" });
    expect(configured).toEqual({ configured: true, suffix: "ab12", provider: "groq" });
    expect(configured).not.toHaveProperty("apiKey");
    expect(configured).not.toHaveProperty("ciphertext");
  });
});

describe("aiKeySuffix", () => {
  it("returns the last four characters", () => {
    expect(aiKeySuffix("AIzaSyExampleSecretKeyValue12")).toBe("ue12");
  });
});

describe("toAiProvider", () => {
  it("accepts only the supported providers", () => {
    expect(toAiProvider("gemini")).toBe("gemini");
    expect(toAiProvider("groq")).toBe("groq");
    expect(() => toAiProvider("openai")).toThrow(/Anbieter/);
  });
});
