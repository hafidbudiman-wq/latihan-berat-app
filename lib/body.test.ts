import { test } from "node:test";
import assert from "node:assert/strict";
import { bodyStats } from "./body.ts";

test("bodyStats: pria 75 kg, 175 cm, 30 th, hipertrofi 4 hari", () => {
  const s = bodyStats({ weightKg: 75, heightCm: 175, age: 30, sex: "pria", goal: "Membesarkan otot (hipertrofi)", daysPerWeek: 4 })!;
  assert.equal(s.bmi.toFixed(1), "24.5");
  assert.equal(s.bmiLabel, "Ideal");
  // BMR = 750 + 1093.75 - 150 + 5 = 1698.75; x (1.35 + 0.18) = 2599
  assert.equal(s.maintenance, 2599);
  assert.equal(s.calories, 2599 + 250);
  assert.equal(s.proteinLow, 120);
  assert.equal(s.proteinHigh, 165);
  assert.equal(s.waterL, 2.6);
});

test("bodyStats: data belum lengkap -> null", () => {
  assert.equal(bodyStats({ weightKg: 75 }), null);
});
