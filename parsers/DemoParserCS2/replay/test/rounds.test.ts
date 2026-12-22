import { test } from "node:test";
import assert from "node:assert/strict";
import { addMissingFreezeEnds, addScores, addTimeLimits, buildRounds, findMatchStartTick, RoundEvent, toReason, toSide } from "../rounds";
import { columnsFromRows, FREEZE_PROP, ROUND_TIME_PROP } from "../players";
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

test("a round's time limit is the one it is played with, and changes as a hostage is taken", () => {
  const rounds = buildRounds(
    [roundStart(100, true), ev("round_freeze_end", 110), ev("round_end", 190, { winner: "T" }), roundStart(200, true), ev("round_freeze_end", 210), ev("round_end", 290, { winner: "CT" })],
    100
  );
  // The second round's first frame still holds the first's limit
  const limits: Array<[number, number | null]> = [[100, 115], [110, 115], [150, 175], [190, 175], [200, 175], [208, 115], [216, 115], [290, 115], [300, 60]];
  addTimeLimits(rounds, columnsFromRows(limits.flatMap(([tick, seconds]) => [1, 2].map((user_id) => ({ tick, user_id, [ROUND_TIME_PROP]: seconds })))));
  assert.deepEqual(rounds[0].timeLimits, [{ tick: 100, seconds: 115 }, { tick: 150, seconds: 175 }]);
  assert.deepEqual(rounds[1].timeLimits, [{ tick: 200, seconds: 115 }]);
});

test("a freeze time whose end the demo does not hold ends at the first frame out of it", () => {
  const rounds = buildRounds(
    [roundStart(100, true), ev("round_freeze_end", 110), ev("round_end", 190, { winner: "T" }), roundStart(200, true), ev("round_end", 290, { winner: "CT" }), roundStart(300, true), ev("round_end", 390, { winner: "CT" })],
    100
  );
  // The second round's first frame is still of the first; the third round never freezes
  const frozen: Array<[number, boolean]> = [[100, true], [120, false], [200, false], [208, true], [216, true], [224, false], [232, false], [300, false], [308, false]];
  addMissingFreezeEnds(rounds, columnsFromRows(frozen.flatMap(([tick, isFrozen]) => [1, 2].map((user_id) => ({ tick, user_id, [FREEZE_PROP]: isFrozen })))));
  assert.deepEqual(rounds.map((round) => round.freezeEndTick), [110, 224, null]);
});

test("a demo without the time limit gives none", () => {
  const rounds = buildRounds([roundStart(100, true), ev("round_end", 190, { winner: "T" })], 100);
  addTimeLimits(rounds, columnsFromRows([{ tick: 100, user_id: 1 }, { tick: 190, user_id: 1 }]));
  assert.deepEqual(rounds[0].timeLimits, []);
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
