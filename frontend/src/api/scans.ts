import { api } from "./client";
import type { MyScanRecord, Page, ScanDecision, ScanLog, ScanResponse } from "./types";

export async function scanToken(input: {
  eventId: string;
  rawToken: string;
  gate?: string;
}): Promise<ScanResponse> {
  const { data } = await api.post<{ data: ScanResponse }>("/scans", input);
  return data.data;
}

export async function scanReference(input: {
  eventId: string;
  reference: string;
  gate?: string;
}): Promise<ScanResponse> {
  const { data } = await api.post<{ data: ScanResponse }>(
    "/scans/by-reference",
    input,
  );
  return data.data;
}

export async function decideScan(
  id: string,
  decision: ScanDecision,
  note?: string,
): Promise<unknown> {
  const { data } = await api.post(`/scans/${id}/decision`, { decision, note });
  return data.data;
}

export async function myScans(eventId: string): Promise<{
  scans: MyScanRecord[];
  today: { accepted: number; refused: number };
}> {
  const { data } = await api.get<{
    data: { scans: MyScanRecord[]; today: { accepted: number; refused: number } };
  }>(`/events/${eventId}/scans/mine`);
  return data.data;
}

export async function eventScans(
  eventId: string,
  params: Record<string, string | number | undefined>,
): Promise<Page<ScanLog>> {
  const { data } = await api.get<Page<ScanLog>>(`/events/${eventId}/scans`, {
    params,
  });
  return data;
}
