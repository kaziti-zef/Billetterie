import type { Request, RequestHandler } from "express";
import { AppError } from "../../lib/errors";
import { asyncHandler } from "../../middlewares/asyncHandler";
import { createCategory, deleteCategory, listCategories, updateCategory } from "./categories.service";

function requireUser(req: Request) {
  if (!req.user) {
    throw new AppError(401, "UNAUTHORIZED", "Authentification requise.");
  }
  return req.user;
}

export const listCategoriesController: RequestHandler = asyncHandler(async (req, res) => {
  const data = await listCategories(requireUser(req), req.params.eventId);
  res.status(200).json({ data });
});

export const createCategoryController: RequestHandler = asyncHandler(async (req, res) => {
  const data = await createCategory(req.params.eventId, req.body);
  res.status(201).json({ data });
});

export const updateCategoryController: RequestHandler = asyncHandler(async (req, res) => {
  const data = await updateCategory(req.params.eventId, req.params.categoryId, req.body);
  res.status(200).json({ data });
});

export const deleteCategoryController: RequestHandler = asyncHandler(async (req, res) => {
  await deleteCategory(req.params.eventId, req.params.categoryId);
  res.status(204).end();
});
