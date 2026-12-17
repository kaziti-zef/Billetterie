import multer from "multer";
import { Router, type RequestHandler } from "express";
import { AppError } from "../../lib/errors";
import { requireRole } from "../../middlewares/requireRole";
import { validateParams } from "../../middlewares/validate";
import {
  deleteTemplateController,
  getTemplateBackgroundController,
  getTemplateController,
  saveTemplateController,
} from "./templates.controller";
import { templateEventParamsSchema } from "./templates.schemas";
import { MAX_BACKGROUND_BYTES } from "./templateValidation";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BACKGROUND_BYTES, files: 1, fields: 1, parts: 2 },
}).single("background");

const handleBackgroundUpload: RequestHandler = (req, res, next) => {
  upload(req, res, (error: unknown) => {
    if (!error) {
      next();
      return;
    }

    if (
      error instanceof multer.MulterError &&
      error.code === "LIMIT_FILE_SIZE"
    ) {
      next(
        new AppError(
          413,
          "FILE_TOO_LARGE",
          "L'image de fond dépasse la taille maximale de 5 Mo.",
        ),
      );
      return;
    }

    next(
      new AppError(
        400,
        "VALIDATION_ERROR",
        "Le formulaire d'image est invalide.",
      ),
    );
  });
};

export const templatesRouter = Router({ mergeParams: true });

templatesRouter.get(
  "/",
  validateParams(templateEventParamsSchema),
  getTemplateController,
);
templatesRouter.get(
  "/background",
  validateParams(templateEventParamsSchema),
  getTemplateBackgroundController,
);
templatesRouter.put(
  "/",
  requireRole("SUPER_ADMIN"),
  validateParams(templateEventParamsSchema),
  handleBackgroundUpload,
  saveTemplateController,
);
templatesRouter.delete(
  "/",
  requireRole("SUPER_ADMIN"),
  validateParams(templateEventParamsSchema),
  deleteTemplateController,
);
