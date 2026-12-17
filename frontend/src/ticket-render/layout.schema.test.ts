import { describe, expect, it } from "vitest";
import { defaultTemplate } from "./defaultTemplate";
import { layoutSchema } from "./layout.schema";

describe("layoutSchema", () => {
  it("accepts the built-in default layout", () => {
    expect(layoutSchema.safeParse(defaultTemplate.layout).success).toBe(true);
  });

  it("requires exactly one QR field", () => {
    const withoutQr = {
      ...defaultTemplate.layout,
      fields: defaultTemplate.layout.fields.filter((field) => field.key !== "qr"),
    };
    const duplicatedQr = {
      ...defaultTemplate.layout,
      fields: [
        ...defaultTemplate.layout.fields,
        defaultTemplate.layout.fields.find((field) => field.key === "qr"),
      ],
    };

    expect(layoutSchema.safeParse(withoutQr).success).toBe(false);
    expect(layoutSchema.safeParse(duplicatedQr).success).toBe(false);
  });

  it("requires custom text only on custom text fields", () => {
    const customText = {
      schemaVersion: 1 as const,
      fields: [
        {
          key: "customText" as const,
          x: 0,
          y: 0,
          width: 100,
          height: 40,
          fontFamily: "Inter" as const,
          fontWeight: 400 as const,
          fontSize: 20,
          minFontSize: 12,
          color: "#111827",
          align: "center" as const,
          uppercase: false,
        },
        defaultTemplate.layout.fields.find((field) => field.key === "qr"),
      ],
    };

    expect(layoutSchema.safeParse(customText).success).toBe(false);
  });
});
