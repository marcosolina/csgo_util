// Runs the replay builder's tests with Node's own test runner (node:test), compiled by ts-node as
// dem-manager runs the builder: npm test, or npx ts-node --transpile-only replay/test/run.ts
import "./rounds.test";
import "./players.test";
import "./events.test";
import "./timeline.test";
import "./grenades.test";
import "./bomb.test";
import "./demoFile.test";
import "./aim.test";
