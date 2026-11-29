import assert from "node:assert/strict";
import { test } from "node:test";
import { PauseTracker } from "../src/main/pause.js";

const MINUTE = 60_000;
const sessions = (...statuses) => statuses.map((status, index) => ({ id: String(index), status }));

function setup(options = {}) {
  let clock = 1_000_000;
  const pause = new PauseTracker({ now: () => clock, ...options });
  return { pause, tick: (minutes) => (clock += minutes * MINUTE) };
}

test("no offer for a few sessions over a short time", () => {
  const { pause, tick } = setup();
  assert.equal(pause.update(sessions("working", "done")), null);
  tick(30);
  assert.equal(pause.update(sessions("working", "done")), null);
});

test("an offer once five sessions are open", () => {
  const { pause } = setup();
  assert.equal(pause.update(sessions("working", "idle", "done", "done")), null);
  assert.deepEqual(pause.update(sessions("working", "idle", "done", "done", "idle")), { reason: "open", open: 5, minutes: 0 });
});

test("an offer after ninety minutes of work without a quiet break", () => {
  const { pause, tick } = setup();
  pause.update(sessions("working"));
  for (let minute = 0; minute < 89; minute++) {
    tick(1);
    assert.equal(pause.update(sessions(minute % 20 < 15 ? "working" : "done")), null);
  }
  tick(1);
  assert.deepEqual(pause.update(sessions("working")), { reason: "busy", open: 1, minutes: 90 });
});

test("a quiet break of ten minutes starts the stretch again", () => {
  const { pause, tick } = setup();
  pause.update(sessions("working"));
  tick(80);
  pause.update(sessions("working"));
  tick(1);
  pause.update(sessions("done"));
  tick(10);
  pause.update(sessions("done"));
  tick(1);
  pause.update(sessions("working"));
  tick(30);
  assert.equal(pause.update(sessions("working")), null);
});

test("no offer while a session needs you", () => {
  const { pause } = setup();
  assert.equal(pause.update(sessions("needs-you", "working", "idle", "done", "done")), null);
  assert.equal(pause.update(sessions("working", "working", "idle", "done", "done")).reason, "open");
});

test("after it is closed, the next offer waits an hour", () => {
  const { pause, tick } = setup();
  const many = sessions("working", "idle", "done", "done", "idle");
  assert.ok(pause.update(many));
  pause.close();
  assert.equal(pause.update(many), null);
  tick(59);
  assert.equal(pause.update(many), null);
  tick(1);
  assert.ok(pause.update(many));
});

test("turned off, it never offers", () => {
  const { pause } = setup({ enabled: false });
  assert.equal(pause.update(sessions("working", "idle", "done", "done", "idle")), null);
  pause.setEnabled(true);
  assert.ok(pause.update(sessions("working", "idle", "done", "done", "idle")));
  pause.setEnabled(false);
  assert.equal(pause.view(), null);
});
