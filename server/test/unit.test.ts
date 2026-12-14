// @ts-nocheck
import assert from "node:assert/strict";
import { test } from "node:test";
import { AssignmentService } from "../src/services/assignmentService.js";
import { validateCredentials } from "../src/validators/authValidator.js";

test("credential validation normalizes email and full name", () => {
  assert.deepEqual(validateCredentials({
    email: "  STUDENT@example.com ",
    password: "password-123",
    fullName: "  Nguyễn   An  ",
    role: "STUDENT",
    confirmPassword: "password-123",
  }, true), {
    email: "student@example.com",
    password: "password-123",
    fullName: "Nguyễn An",
    role: "STUDENT",
  });
});

test("credential validation reports every invalid registration field", () => {
  assert.throws(
    () => validateCredentials({
      email: "invalid",
      password: "short",
      fullName: " ",
      role: "ADMIN",
      confirmPassword: "different",
    }, true),
    (error) => {
      assert.equal(error.statusCode, 400);
      assert.deepEqual(Object.keys(error.errors).sort(), [
        "confirmPassword",
        "email",
        "fullName",
        "password",
        "role",
      ]);
      return true;
    },
  );
});

test("credential validation enforces the password byte limit", () => {
  assert.throws(
    () => validateCredentials({ email: "student@example.com", password: "é".repeat(37) }),
    (error) => error.statusCode === 400 && Boolean(error.errors.password),
  );
});

test("assignment class access requires the matching teacher or an active student membership", async () => {
  const service = new AssignmentService({
    findActiveClass: async () => ({ rows: [{ class_id: "7", teacher_id: "10" }] }),
    findActiveMember: async (_classId, userId) => ({ rowCount: userId === "20" ? 1 : 0 }),
  }, {});
  const classroom = await service.classAccess({}, { userId: "10", role: "TEACHER" }, "7", true);
  assert.equal(classroom.teacher_id, "10");
  assert.equal((await service.classAccess({}, { userId: "20", role: "STUDENT" }, "7")).class_id, "7");

  await assert.rejects(
    service.classAccess({}, { userId: "10", role: "STUDENT" }, "7", true),
    (error) => error.statusCode === 403,
  );
  await assert.rejects(
    service.classAccess({}, { userId: "21", role: "STUDENT" }, "7"),
    (error) => error.statusCode === 404,
  );
});

test("assignment class access rejects malformed IDs before querying the repository", async () => {
  let lookupCount = 0;
  const service = new AssignmentService({
    findActiveClass: async () => {
      lookupCount += 1;
      return { rows: [] };
    },
  }, {});

  await assert.rejects(
    service.classAccess({}, { userId: "10", role: "TEACHER" }, "0", true),
    (error) => error.statusCode === 404,
  );
  assert.equal(lookupCount, 0);
});
