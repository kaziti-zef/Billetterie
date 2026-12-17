import type { Request, RequestHandler } from "express";
import { AppError } from "../../lib/errors";
import { asyncHandler } from "../../middlewares/asyncHandler";
import { listScansQuerySchema } from "./scans.schemas";
import {
  decideScan,
  listEventScans,
  listMyEventScans,
  scanByReference,
  scanQr,
} from "./scans.service";

function requireUser(req: Request) {
  if (!req.user) {
    throw new AppError(401, "UNAUTHORIZED", "Authentification requise.");
  }
  return req.user;
}

export const scanController: RequestHandler = asyncHandler(async (req, res) => {
  const data = await scanQr(requireUser(req), req.body);
  res.status(200).json({ data });
});

export const scanByReferenceController: RequestHandler = asyncHandler(
  async (req, res) => {
    const data = await scanByReference(requireUser(req), req.body);
    res.status(200).json({ data });
  },
);

export const decideScanController: RequestHandler = asyncHandler(
  async (req, res) => {
    const data = await decideScan(requireUser(req), req.params.id, req.body);
    res.status(200).json({ data });
  },
);

export const listEventScansController: RequestHandler = asyncHandler(
  async (req, res) => {
    const data = await listEventScans(
      req.params.eventId,
      listScansQuerySchema.parse(req.query),
    );
    res.status(200).json(data);
  },
);

export const listMyEventScansController: RequestHandler = asyncHandler(
  async (req, res) => {
    const data = await listMyEventScans(
      requireUser(req).id,
      req.params.eventId,
    );
    res.status(200).json({ data });
  },
);
