import { describe, expect, it } from "vitest";
import { createEventSchema } from "../src/modules/events/events.schemas";
import { createUserSchema } from "../src/modules/users/users.schemas";
import { layoutSchema } from "../src/modules/templates/layout.schema";
import { createTicketSchema } from "../src/modules/tickets/tickets.schemas";
import {
  generateQrToken,
  generateTicketReference,
  qrPayload,
} from "../src/lib/token";

describe("domain input schemas", () => {
  it("normalizes names and email when creating accounts and tickets", () => {
    const user = createUserSchema.parse({
      email: "  AGENT@Example.com ",
      firstName: "  Awa   Marie ",
      lastName: "Ngono",
      role: "AGENT",
      temporaryPassword: "SecurePass1",
    });
    const ticket = createTicketSchema.parse({
      firstName: " Jean   Paul ",
      lastName: "Mbarga",
      phone: "690000000",
    });

    expect(user).toMatchObject({
      email: "agent@example.com",
      firstName: "Awa Marie",
    });
    expect(ticket).toMatchObject({ firstName: "Jean Paul", force: false });
  });

  it("requires event end dates to follow start dates", () => {
    expect(
      createEventSchema.safeParse({
        name: "Concert",
        startsAt: "2026-12-20T20:00:00Z",
        endsAt: "2026-12-20T19:00:00Z",
      }).success,
    ).toBe(false);
  });

  it("requires exactly one QR field in a ticket layout", () => {
    const qr = {
      key: "qr",
      x: 0,
      y: 0,
      size: 200,
      margin: 0,
      darkColor: "#000000",
      lightColor: "#FFFFFF",
    };

    expect(
      layoutSchema.safeParse({ schemaVersion: 1, fields: [qr] }).success,
    ).toBe(true);
    expect(
      layoutSchema.safeParse({ schemaVersion: 1, fields: [] }).success,
    ).toBe(false);
    expect(
      layoutSchema.safeParse({ schemaVersion: 1, fields: [qr, qr] }).success,
    ).toBe(false);
  });

  it("generates opaque QR tokens and references in the documented format", () => {
    const token = generateQrToken();
    const reference = generateTicketReference();

    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(qrPayload(token)).toBe(`BLT1:${token}`);
    expect(reference).toMatch(
      /^BLT-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/,
    );
  });
});
