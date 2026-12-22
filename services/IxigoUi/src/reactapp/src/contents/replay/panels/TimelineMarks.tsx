import { Box, Tooltip } from "@mui/material";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { LANG_BASE_PATH, teamColor } from "../constants";
import { PlaybackClock } from "../playback/PlaybackClock";
import { ReplayIndex } from "../playback/replayIndex";
import { beforeMark, IRoundMark, roundMarks } from "../playback/roundMarks";

const BOMB_COLORS = { plant: "#ff5252", defuse: "#4dd0e1", explode: "#ff5252" };
const SIZE = 12;
/** A mark answers the mouse; a finger goes through it to the timeline */
const pressable = { "@media (pointer: fine)": { pointerEvents: "auto" } } as const;

interface ITimelineMarksProps {
  index: ReplayIndex;
  clock: PlaybackClock;
  roundIndex: number;
}

/**
 * The round's kills and the bomb's events over its timeline, and where its freeze time ends. With a mouse each says
 * what it is, and a click goes to a little before it; a finger drags the timeline under them, and so does the mouse
 * between two marks. The box it is in is the timeline's, as wide as its rail.
 */
export const TimelineMarks: React.FC<ITimelineMarksProps> = memo(({ index, clock, roundIndex }) => {
  const { t } = useTranslation();
  const round = index.rounds[roundIndex];
  if (!round) return null;
  const { start, end } = index.roundSpan(roundIndex);
  const at = (tick: number) => `${(100 * (tick - start)) / Math.max(end - start, 1)}%`;
  const nameOf = (player: number | null) => (player === null ? "?" : index.replay.players[player]?.name ?? "?");
  const say = (key: string, values = {}) => t(`${LANG_BASE_PATH}.marks.${key}`, { ...values, interpolation: { escapeValue: false } }) as string;
  const textOf = (mark: IRoundMark): string => {
    if (mark.kind !== "kill") return say(mark.kind, { player: nameOf(mark.player) });
    const { attacker, victim } = mark.kill;
    return attacker === null || attacker === victim ? say("death", { victim: nameOf(victim) }) : say("kill", { killer: nameOf(attacker), victim: nameOf(victim) });
  };

  return (
    <Box data-testid="replay-marks" sx={{ position: "absolute", left: 0, right: 0, top: -4, height: SIZE, pointerEvents: "none", "@media (pointer: coarse)": { top: 2 } }}>
      {round.freezeEndTick !== null && (
        <Tooltip title={say("freezeEnd")} disableInteractive>
          <Box data-testid="mark-freeze-end" sx={{ ...pressable, position: "absolute", width: 2, height: SIZE, ml: "-1px", backgroundColor: "#80deea" }} style={{ left: at(round.freezeEndTick) }} />
        </Tooltip>
      )}
      {roundMarks(index, roundIndex).map((mark) => {
        const text = textOf(mark);
        return (
          <Tooltip key={`${mark.kind}-${mark.tick}-${mark.kind === "kill" ? mark.kill.victim : ""}`} title={text} disableInteractive>
            <Box
              component="button"
              type="button"
              data-testid={`mark-${mark.kind}`}
              data-tick={mark.tick}
              aria-label={text}
              onClick={() => clock.seek(beforeMark(index, mark))}
              sx={{ ...pressable, position: "absolute", width: SIZE, height: SIZE, ml: `${-SIZE / 2}px`, p: 0, border: 0, background: "none", cursor: "pointer", color: mark.kind === "kill" ? teamColor(mark.side ?? 0) : BOMB_COLORS[mark.kind] }}
              style={{ left: at(mark.tick) }}
            >
              <MarkShape kind={mark.kind} />
            </Box>
          </Tooltip>
        );
      })}
    </Box>
  );
});
TimelineMarks.displayName = "TimelineMarks";

/** A cross for a kill, as on the map; a square for the plant, a tick for the defuse, a burst for the explosion */
const MarkShape: React.FC<{ kind: IRoundMark["kind"] }> = ({ kind }) => (
  <svg width={SIZE} height={SIZE} viewBox="0 0 12 12" style={{ display: "block" }} aria-hidden>
    {kind === "kill" && <path d="M2 2 10 10M10 2 2 10" stroke="currentColor" strokeWidth="2.200" />}
    {kind === "plant" && <path d="M2 2h8v8H2z" fill="currentColor" />}
    {kind === "defuse" && <path d="M1.500 6.500 4.800 10 10.500 2.500" fill="none" stroke="currentColor" strokeWidth="2.200" />}
    {kind === "explode" && <path d="M6 0 7.500 4.500 12 6 7.500 7.500 6 12 4.500 7.500 0 6 4.500 4.500z" fill="currentColor" />}
  </svg>
);
