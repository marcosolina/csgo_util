import {
  Box,
  Button,
  Grid,
  IconButton,
  Slider,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import PauseIcon from "@mui/icons-material/Pause";
import { useTranslation } from "react-i18next";
import { CT_COLOR, LANG_BASE_PATH, SPEEDS, T_COLOR } from "./constants";
import { PlaybackClock } from "./playback/PlaybackClock";
import { ReplayIndex } from "./playback/replayIndex";
import { usePlaybackState } from "./playback/usePlaybackState";

interface IPlaybackControlsProps {
  index: ReplayIndex;
  clock: PlaybackClock;
}

// Grid sizes, as on the other pages. On a phone (xs): play and round, then the clock, on one line;
// the timeline, the speeds and the rounds each on a line of their own. From sm up: one line, the
// timeline taking what the others leave.
const XS_FULL = 12;
const XS_HALF = 6;
const SM_FIT = "auto";
const SM_GROW = true;

/** m:ss of a number of seconds (always positive) */
export const formatSeconds = (seconds: number): string => {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

const PlaybackControls: React.FC<IPlaybackControlsProps> = ({
  index,
  clock,
}) => {
  const { t } = useTranslation();
  const { tick, playing, speed } = usePlaybackState(clock);
  const tickRate = index.replay.demo.tickRate;
  const roundIndex = index.roundIndexAt(tick);
  const round = roundIndex >= 0 ? index.rounds[roundIndex] : null;
  const span =
    roundIndex >= 0
      ? index.roundSpan(roundIndex)
      : { start: index.firstTick, end: index.lastTick };

  // Before freeze end the buy time counts up; after it, the time played in the round
  const freezeEnd = round?.freezeEndTick ?? span.start;
  const inFreezeTime = round !== null && tick < freezeEnd;
  const clockLabel = inFreezeTime
    ? `${t(`${LANG_BASE_PATH}.controls.freezeTime`)} ${formatSeconds((tick - span.start) / tickRate)}`
    : formatSeconds((tick - freezeEnd) / tickRate);

  return (
    <Grid
      container
      spacing={1}
      alignItems="center"
      sx={{ width: "100%", maxWidth: 1100 }}
    >
      <Grid
        item
        xs={XS_HALF}
        sm={SM_FIT}
        sx={{ display: "flex", alignItems: "center", gap: 1 }}
      >
        <Tooltip
          // Not interactive: an open tooltip would sit over the round buttons and take their click
          disableInteractive
          title={
            t(
              `${LANG_BASE_PATH}.controls.${playing ? "pause" : "play"}`,
            ) as string
          }
        >
          <IconButton
            data-testid="replay-play"
            color="primary"
            onClick={() => clock.toggle()}
            size="large"
          >
            {playing ? <PauseIcon /> : <PlayArrowIcon />}
          </IconButton>
        </Tooltip>
        <Typography
          data-testid="replay-round-label"
          sx={{ minWidth: { sm: 90 } }}
        >
          {round
            ? t(`${LANG_BASE_PATH}.controls.round`, { number: round.number })
            : t(`${LANG_BASE_PATH}.controls.warmup`)}
        </Typography>
      </Grid>
      <Grid
        item
        xs={XS_HALF}
        sm={SM_FIT}
        sx={{ textAlign: { xs: "right", sm: "left" } }}
      >
        <Typography
          data-testid="replay-clock"
          sx={{ minWidth: { sm: 140 }, fontVariantNumeric: "tabular-nums" }}
        >
          {clockLabel}
        </Typography>
      </Grid>
      <Grid item xs={XS_FULL} sm={SM_GROW} sx={{ px: { xs: 1.5, sm: 1 } }}>
        <Slider
          data-testid="replay-timeline"
          aria-label={t(`${LANG_BASE_PATH}.controls.timeline`) as string}
          min={span.start}
          max={Math.max(span.end, span.start + 1)}
          step={1}
          value={Math.min(Math.max(tick, span.start), span.end)}
          onChange={(_, value) => clock.seek(value as number)}
          valueLabelDisplay="off"
        />
      </Grid>
      <Grid
        item
        xs={XS_FULL}
        sm={SM_FIT}
        sx={{ display: "flex", justifyContent: "center" }}
      >
        <ToggleButtonGroup
          size="small"
          exclusive
          value={speed}
          onChange={(_, value) =>
            value !== null && clock.setSpeed(value as number)
          }
          aria-label={t(`${LANG_BASE_PATH}.controls.speed`) as string}
        >
          {SPEEDS.map((s) => (
            <ToggleButton key={s} value={s} data-testid={`replay-speed-${s}`} sx={{ textTransform: "none" }}>
              {s}x
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Grid>
      <Grid item xs={XS_FULL}>
        <Box
          data-testid="replay-rounds"
          sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}
        >
          {index.rounds.map((r, i) => {
            const color =
              r.winner === "CT"
                ? CT_COLOR
                : r.winner === "T"
                  ? T_COLOR
                  : "#757575";
            return (
              <Tooltip
                key={r.number}
                disableInteractive
                title={
                  t(`${LANG_BASE_PATH}.controls.roundWon`, {
                    number: r.number,
                    winner: r.winner ?? "?",
                  }) as string
                }
              >
                <Button
                  size="small"
                  variant={i === roundIndex ? "contained" : "outlined"}
                  onClick={() => clock.seek(r.startTick)}
                  sx={{
                    minWidth: 36,
                    px: 0.5,
                    borderColor: color,
                    color: i === roundIndex ? "#000" : color,
                    backgroundColor: i === roundIndex ? color : undefined,
                    "&:hover": {
                      borderColor: color,
                      backgroundColor: i === roundIndex ? color : undefined,
                    },
                  }}
                >
                  {r.number}
                </Button>
              </Tooltip>
            );
          })}
        </Box>
      </Grid>
    </Grid>
  );
};

export default PlaybackControls;
