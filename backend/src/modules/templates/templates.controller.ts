import type { Request, RequestHandler } from "express";
import { AppError } from "../../lib/errors";
import { asyncHandler } from "../../middlewares/asyncHandler";
import {
  deleteTemplate,
  getTemplate,
  getTemplateBackground,
  saveTemplate,
} from "./templates.service";

function requireUser(req: Request) {
  if (!req.user) {
    throw new AppError(401, "UNAUTHORIZED", "Authentification requise.");
  }
  return req.user;
}

export const getTemplateController: RequestHandler = asyncHandler(
  async (req, res) => {
    const data = await getTemplate(requireUser(req), req.params.eventId, req.params.categoryId);
    res.status(200).json({ data });
  },
);

export const getTemplateBackgroundController: RequestHandler = asyncHandler(
  async (req, res) => {
    const template = await getTemplateBackground(
      requireUser(req),
      req.params.eventId,
      req.params.categoryId,
    );
    res.setHeader("ETag", template.etag);
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.setHeader("X-Content-Type-Options", "nosniff");

    const ifNoneMatch = req.header("if-none-match");
    const etagMatches = ifNoneMatch
      ?.split(",")
      .some((value) => value.trim().replace(/^W\//, "") === template.etag);
    if (etagMatches || ifNoneMatch?.trim() === "*") {
      res.status(304).end();
      return;
    }

    // Prisma renvoie un Uint8Array : sans Buffer, Express le sérialiserait en JSON.
    res
      .type(template.backgroundMime)
      .status(200)
      .send(Buffer.from(template.backgroundData));
  },
);

export const saveTemplateController: RequestHandler = asyncHandler(
  async (req, res) => {
    const user = requireUser(req);
    const file = req.file ? { buffer: req.file.buffer } : undefined;
    const data = await saveTemplate(
      req.params.eventId,
      req.params.categoryId,
      user.id,
      req.body.layout,
      file,
    );
    res.status(200).json({ data });
  },
);

export const deleteTemplateController: RequestHandler = asyncHandler(
  async (req, res) => {
    await deleteTemplate(req.params.eventId, req.params.categoryId);
    res.status(204).end();
  },
);
