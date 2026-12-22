import { Box } from "@mui/material";
import { useTranslation } from "react-i18next";
import { CT_COLOR, LANG_BASE_PATH, T_COLOR } from "../constants";
import { ClockPhase, clockLabelAt } from "../playback/clockLabel";
import { PlaybackClock } from "../playback/PlaybackClock";
import { ReplayIndex } from "../playback/replayIndex";
import { scoreAt } from "../playback/score";
import { useMoment } from "../playback/useMoment";

interface IScoreboardProps {
  index: ReplayIndex;
  clock: PlaybackClock;
  /** `large` in a PC's header */
  size: "large" | "small";
}

const CLOCK_COLOR: Record<ClockPhase, string> = { warmup: "#bdbdbd", freeze: "#80deea", round: "#fff", bomb: "#ff5252" };

/** The score of each side with the round's clock between them, as over the game's own screen */
export const Scoreboard: React.FC<IScoreboardProps> = ({ index, clock, size }) => {
  const { t } = useTranslation();
  const { score, phase, time } = useMoment(clock, ({ tick }) => ({ score: scoreAt(index, tick), ...clockLabelAt(index, tick) }));
  const isLarge = size === "large";
  const cell = { px: isLarge ? 1.75 : 1, py: isLarge ? 0.75 : 0.25 };
  const side = (name: "T" | "CT", value: number) => (
    <Box
      component="span"
      data-testid={`replay-score-${name.toLowerCase()}`}
      role="img"
      aria-label={`${t(`${LANG_BASE_PATH}.panels.${name === "T" ? "terrorists" : "counterTerrorists"}`)}: ${value}`}
      sx={{ ...cell, backgroundColor: name === "T" ? T_COLOR : CT_COLOR, color: "#000" }}
    >
      {value}
    </Box>
  );

  return (
    <Box
      data-testid="replay-scoreboard"
      sx={{ display: "inline-flex", alignItems: "center", borderRadius: "6px", overflow: "hidden", backgroundColor: "#1c1c1c", fontWeight: 700, fontSize: isLarge ? 20 : 14, lineHeight: 1.4, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}
    >
      {side("T", score.t)}
      <Box component="span" data-testid="replay-clock" data-phase={phase} sx={{ ...cell, color: CLOCK_COLOR[phase], textAlign: "center", minWidth: isLarge ? 78 : 50 }}>
        {phase === "freeze" || phase === "bomb" ? `${t(`${LANG_BASE_PATH}.panels.${phase}`)} ${time}` : time}
      </Box>
      {side("CT", score.ct)}
    </Box>
  );
};
