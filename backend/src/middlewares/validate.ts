import type { RequestHandler } from "express";
import type { ZodIssue, ZodType } from "zod";
import { AppError } from "../lib/errors";

export function formatZodIssue(issue: ZodIssue): string {
  switch (issue.code) {
    case "invalid_type":
      return issue.received === "undefined"
        ? "Ce champ est obligatoire."
        : "Le type de ce champ est invalide.";
    case "invalid_string":
      return issue.validation === "email"
        ? "Adresse email invalide."
        : "Format invalide.";
    case "invalid_enum_value":
      return "Valeur non autorisée.";
    case "too_small":
      if (issue.type === "string") {
        return `La valeur doit contenir au moins ${issue.minimum} caractère(s).`;
      }
      if (issue.type === "array") {
        return `La liste doit contenir au moins ${issue.minimum} élément(s).`;
      }
      return `La valeur doit être supérieure ou égale à ${issue.minimum}.`;
    case "too_big":
      if (issue.type === "string") {
        return `La valeur ne peut pas dépasser ${issue.maximum} caractère(s).`;
      }
      if (issue.type === "array") {
        return `La liste ne peut pas dépasser ${issue.maximum} élément(s).`;
      }
      return `La valeur doit être inférieure ou égale à ${issue.maximum}.`;
    case "unrecognized_keys":
      return "La requête contient des champs non autorisés.";
    case "custom":
      return issue.message;
    default:
      return "Valeur invalide.";
  }
}

export function validateBody(schema: ZodType): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      next(
        new AppError(
          400,
          "VALIDATION_ERROR",
          "Les données envoyées sont invalides.",
          result.error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: formatZodIssue(issue),
          })),
        ),
      );
      return;
    }

    req.body = result.data;
    next();
  };
}

function validatePart(
  schema: ZodType,
  read: (req: Parameters<RequestHandler>[0]) => unknown,
): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(read(req));

    if (!result.success) {
      next(
        new AppError(
          400,
          "VALIDATION_ERROR",
          "Les paramètres de la requête sont invalides.",
          result.error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: formatZodIssue(issue),
          })),
        ),
      );
      return;
    }

    next();
  };
}

export const validateParams = (schema: ZodType): RequestHandler =>
  validatePart(schema, (req) => req.params);

export const validateQuery = (schema: ZodType): RequestHandler =>
  validatePart(schema, (req) => req.query);
