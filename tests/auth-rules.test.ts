import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isValidEmail,
  logInFailure,
  newPasswordFailure,
  passwordProblem,
  resetFailure,
  signUpFailure,
} from "../src/lib/auth-rules.ts";

test("email: accepts a normal address and trims spaces", () => {
  assert.equal(isValidEmail(" someone@example.com "), true);
});

test("email: rejects missing @ or domain", () => {
  assert.equal(isValidEmail("someone.example.com"), false);
  assert.equal(isValidEmail("someone@"), false);
  assert.equal(isValidEmail("a b@example.com"), false);
});

test("password: needs at least 8 characters", () => {
  assert.notEqual(passwordProblem("1234567"), null);
  assert.equal(passwordProblem("12345678"), null);
});

test("log in: wrong email and wrong password get the same message", () => {
  assert.equal(logInFailure({ message: "Invalid login credentials", status: 400 }), "Email or password is incorrect.");
});

test("log in: unconfirmed email explains what to do", () => {
  assert.match(logInFailure({ message: "Email not confirmed" }), /Confirm your email/);
});

test("log in: rate limit and offline get their own messages", () => {
  assert.match(logInFailure({ status: 429 }), /Too many tries/);
  assert.match(logInFailure({ name: "AuthRetryableFetchError" }), /Couldn't reach todaze/);
});

test("sign up: existing account points to log in", () => {
  assert.match(signUpFailure({ message: "User already registered" }), /Log in instead/);
});

test("reset: generic failure message", () => {
  assert.equal(resetFailure({ message: "boom" }), "We couldn't send the email. Please try again.");
});

test("new password: expired session asks for a new link", () => {
  assert.match(newPasswordFailure({ message: "Auth session missing!" }), /expired/);
});
