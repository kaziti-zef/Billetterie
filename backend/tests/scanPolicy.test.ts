import { describe, expect, it } from "vitest";
import {
  calculateScanResult,
  type ScanPolicyInput,
} from "../src/modules/scans/scanPolicy";

const now = new Date("2026-12-20T20:00:00.000Z");
const baseInput: ScanPolicyInput = {
  payloadValid: true,
  ticketFound: true,
  ticketEventId: "event-1",
  eventId: "event-1",
  eventStatus: "OUVERT",
  ticketStatus: "VALIDE",
  acceptedScanCount: 0,
  lastScannedAt: null,
  now,
  duplicateWindowMinutes: 3,
  maxEntriesPerTicket: null,
};

describe("scan verdict ordering", () => {
  it("uses the documented priority for unknown, cross-event, closed, and cancelled tickets", () => {
    expect(
      calculateScanResult({ ...baseInput, payloadValid: false }).result,
    ).toBe("INCONNU");
    expect(
      calculateScanResult({
        ...baseInput,
        ticketEventId: "event-2",
        eventStatus: "CLOTURE",
        ticketStatus: "ANNULE",
      }).result,
    ).toBe("AUTRE_EVENEMENT");
    expect(
      calculateScanResult({
        ...baseInput,
        eventStatus: "CLOTURE",
        ticketStatus: "ANNULE",
      }).result,
    ).toBe("EVENEMENT_FERME");
    expect(
      calculateScanResult({ ...baseInput, ticketStatus: "ANNULE" }).result,
    ).toBe("ANNULE");
  });

  it("treats recent scans as suspicious regardless of their decision", () => {
    const result = calculateScanResult({
      ...baseInput,
      lastScannedAt: new Date(now.getTime() - 30_000),
    });

    expect(result).toEqual({
      result: "DOUBLON_SUSPECT",
      reason: "SCAN_RAPPROCHE",
    });
    expect(
      calculateScanResult({
        ...baseInput,
        acceptedScanCount: 1,
        lastScannedAt: new Date(now.getTime() - 30_000),
        maxEntriesPerTicket: 1,
      }).reason,
    ).toBe("SCAN_RAPPROCHE");
  });

  it("applies entry limits before distinguishing first entry from re-entry", () => {
    expect(
      calculateScanResult({
        ...baseInput,
        acceptedScanCount: 1,
        maxEntriesPerTicket: 1,
      }),
    ).toEqual({ result: "DOUBLON_SUSPECT", reason: "MAX_ENTREES_ATTEINT" });

    expect(calculateScanResult(baseInput)).toEqual({
      result: "PREMIERE_ENTREE",
      reason: null,
    });
    expect(calculateScanResult({ ...baseInput, acceptedScanCount: 1 })).toEqual(
      { result: "REENTREE", reason: null },
    );
  });
});
