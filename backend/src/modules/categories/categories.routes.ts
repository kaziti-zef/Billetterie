import { Router } from "express";
import { requireRole } from "../../middlewares/requireRole";
import { validateBody, validateParams } from "../../middlewares/validate";
import {
  createCategoryController,
  deleteCategoryController,
  listCategoriesController,
  updateCategoryController,
} from "./categories.controller";
import {
  categoryParamsSchema,
  createCategorySchema,
  eventCategoriesParamsSchema,
  updateCategorySchema,
} from "./categories.schemas";

/** Monté sur /api/events/:eventId/categories. */
export const categoriesRouter = Router({ mergeParams: true });

categoriesRouter.get("/", validateParams(eventCategoriesParamsSchema), listCategoriesController);
categoriesRouter.post(
  "/",
  requireRole("SUPER_ADMIN"),
  validateParams(eventCategoriesParamsSchema),
  validateBody(createCategorySchema),
  createCategoryController,
);
categoriesRouter.patch(
  "/:categoryId",
  requireRole("SUPER_ADMIN"),
  validateParams(categoryParamsSchema),
  validateBody(updateCategorySchema),
  updateCategoryController,
);
categoriesRouter.delete(
  "/:categoryId",
  requireRole("SUPER_ADMIN"),
  validateParams(categoryParamsSchema),
  deleteCategoryController,
);
