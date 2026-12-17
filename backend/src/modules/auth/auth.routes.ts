import { Router } from "express";
import rateLimit from "express-rate-limit";
import { authenticate } from "../../middlewares/authenticate";
import { validateBody } from "../../middlewares/validate";
import {
  changePasswordController,
  loginController,
  meController,
} from "./auth.controller";
import { changePasswordSchema, loginSchema } from "./auth.schemas";

export const authRouter = Router();

const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    error: {
      code: "TOO_MANY_REQUESTS",
      message: "Trop de tentatives. Réessayez plus tard.",
    },
  },
});

authRouter.post(
  "/login",
  loginRateLimit,
  validateBody(loginSchema),
  loginController,
);
authRouter.get("/me", authenticate, meController);
authRouter.post(
  "/change-password",
  authenticate,
  validateBody(changePasswordSchema),
  changePasswordController,
);
