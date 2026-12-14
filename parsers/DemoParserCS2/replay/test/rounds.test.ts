import { test } from "node:test";
import assert from "node:assert/strict";
import { addScores, buildRounds, findMatchStartTick, RoundEvent, toReason, toSide } from "../rounds";
import { columnsFromRows } from "../players";
import { TEAM_CT, TEAM_T } from "../format";

const roundStart = (tick: number, started: boolean): RoundEvent => ({ event_name: "round_start", tick, is_match_started: started });
const ev = (event_name: string, tick: number, extra: Partial<RoundEvent> = {}): RoundEvent => ({ event_name, tick, ...extra });

test("the match starts at the last round_start before the match counts as started", () => {
  const events = [roundStart(100, false), roundStart(200, false), roundStart(300, true), roundStart(400, true)];
  assert.equal(findMatchStartTick(events), 200);
});

test("a demo without warmup has no match start (0)", () => {
  assert.equal(findMatchStartTick([roundStart(300, true), roundStart(400, true)]), 0);
  assert.equal(findMatchStartTick([]), 0);
});

test("a restart during the warmup: the match starts at the last one", () => {
  const events = [roundStart(100, false), ev("begin_new_match", 105), roundStart(150, false), ev("begin_new_match", 155), roundStart(300, true)];
  assert.equal(findMatchStartTick(events), 150);
});

test("a restart after three rounds (2025-11-03 de_inferno): the replay starts at the restart", () => {
  const events = [
    roundStart(100, false),
    ev("begin_new_match", 101),
    ev("round_end", 190, { winner: "T" }),
    roundStart(200, true),
    ev("round_end", 290, { winner: "CT" }),
    roundStart(300, true),
    ev("round_end", 390, { winner: "T" }),
    roundStart(400, true),
    roundStart(500, false),
    ev("begin_new_match", 501),
    ev("round_freeze_end", 520),
    ev("round_end", 590, { winner: "CT", reason: "t_killed" }),
    ev("round_officially_ended", 600),
  ];
  const start = findMatchStartTick(events);
  assert.equal(start, 500);
  const rounds = buildRounds(events, start);
  assert.equal(rounds.length, 1);
  assert.deepEqual(
    { number: rounds[0].number, startTick: rounds[0].startTick, freezeEndTick: rounds[0].freezeEndTick, endTick: rounds[0].endTick, officialEndTick: rounds[0].officialEndTick, winner: rounds[0].winner },
    { number: 1, startTick: 500, freezeEndTick: 520, endTick: 590, officialEndTick: 600, winner: "CT" }
  );
});

test("a round whose round_start the demo does not hold starts at the first tick", () => {
  const events = [ev("round_end", 150, { winner: 3, reason: 9 }), roundStart(160, true), ev("round_end", 250, { winner: 2, reason: 8 })];
  const rounds = buildRounds(events, 100);
  assert.equal(rounds.length, 2);
  assert.equal(rounds[0].startTick, 100);
  assert.equal(rounds[0].freezeEndTick, null);
  assert.equal(rounds[0].officialEndTick, null);
  assert.equal(rounds[0].winner, "CT");
  assert.equal(rounds[0].reason, "ct_killed");
  assert.equal(rounds[1].startTick, 160);
  assert.equal(rounds[1].winner, "T");
});

test("winners and reasons from names or numbers", () => {
  assert.equal(toSide("CT"), "CT");
  assert.equal(toSide("2"), "T");
  assert.equal(toSide(null), null);
  assert.equal(toReason(1), "bomb_exploded");
  assert.equal(toReason(99), "other_99");
  assert.equal(toReason("TargetSaved"), "target_saved");
  assert.equal(toReason("t_killed"), "t_killed");
  assert.equal(toReason(""), null);
});

test("scores come from the first player of each side with a score at the round_end tick", () => {
  const rounds = buildRounds([roundStart(100, true), ev("round_end", 190, { winner: "T" })], 100);
  const columns = columnsFromRows([
    { tick: 188, user_id: 1, team_num: TEAM_CT, team_rounds_total: 99 },
    { tick: 190, user_id: 1, team_num: TEAM_CT, team_rounds_total: null },
    { tick: 190, user_id: 2, team_num: TEAM_CT, team_rounds_total: 4 },
    { tick: 190, user_id: 3, team_num: TEAM_T, team_rounds_total: 6 },
    { tick: 190, user_id: 4, team_num: TEAM_T, team_rounds_total: 7 },
  ]);
  addScores(rounds, columns);
  assert.equal(rounds[0].scoreCT, 4);
  assert.equal(rounds[0].scoreT, 6);
});
