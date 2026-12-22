import { test } from "node:test";
import assert from "node:assert/strict";
import { CYCLE, PEAK_T, phaseAt, rowBoneLengthsOk, rowMetrics, rowPose } from "./demo3d/row.ts";
import { dist, twoBoneIK, type V3 } from "./demo3d/pose.ts";

test("IK dua tulang menjaga panjang tulang", () => {
  const root: V3 = [0, 1, 0];
  const mid = twoBoneIK(root, [0.3, 0.6, 0.1], 0.3, 0.28, [1, 0, 0]);
  assert.ok(Math.abs(dist(root, mid) - 0.3) < 1e-6);
  assert.ok(Math.abs(dist(mid, [0.3, 0.6, 0.1]) - 0.28) < 1e-6);
});

test("row: siku hampir lurus di bawah, menekuk ~90° di puncak, lengan dekat badan", () => {
  const bottom = rowMetrics(rowPose(0));
  const top = rowMetrics(rowPose(PEAK_T));
  assert.ok(bottom.elbow > 160, `bawah ${bottom.elbow}`);
  assert.ok(top.elbow > 80 && top.elbow < 105, `puncak ${top.elbow}`);
  assert.ok(top.upperArmTorso < 30, `lengan vs badan ${top.upperArmTorso}`);
  assert.ok(bottom.upperArmTorso > 50);
  assert.equal(phaseAt(PEAK_T).key, "tahan");
  for (let t = 0; t < CYCLE; t += 0.1) assert.ok(rowBoneLengthsOk(rowPose(t)));
});
