import { describe, expect, it } from "vitest";
import {
  changePasswordSchema,
  loginSchema,
} from "../src/modules/auth/auth.schemas";
import { formatZodIssue } from "../src/middlewares/validate";

describe("auth input schemas", () => {
  it("normalizes login email to lowercase", () => {
    expect(
      loginSchema.parse({ email: "  ADMIN@Example.com ", password: "pass" }),
    ).toEqual({
      email: "admin@example.com",
      password: "pass",
    });
  });

  it("requires a password with at least eight characters, a letter, and a digit", () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "oldPassword1",
        newPassword: "Nouvelle1",
      }).success,
    ).toBe(true);

    for (const password of ["Short1", "12345678", "PasswordOnly"]) {
      expect(
        changePasswordSchema.safeParse({
          currentPassword: "oldPassword1",
          newPassword: password,
        }).success,
      ).toBe(false);
    }
  });

  it("formats validation details in French", () => {
    const result = loginSchema.safeParse({
      email: "invalid",
      password: "pass",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(formatZodIssue(result.error.issues[0])).toBe(
        "Adresse email invalide.",
      );
    }
  });
});
