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
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import PauseIcon from "@mui/icons-material/Pause";
import { ReactNode, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { CT_COLOR, LANG_BASE_PATH, SPEEDS, T_COLOR } from "./constants";
import { PlaybackClock } from "./playback/PlaybackClock";
import { ReplayIndex } from "./playback/replayIndex";
import { clockLabelAt } from "./playback/clockLabel";
import { usePlaybackState } from "./playback/usePlaybackState";
import { ShareButton, useShare } from "./share/ShareButton";

/** The page's way back, which the header shows, or the column on a phone held sideways */
export interface IBackAction {
  label: string;
  onClick: () => void;
}

interface IPlaybackControlsProps {
  index: ReplayIndex;
  clock: PlaybackClock;
  /** Rows under the map (upright phones, tablets and PCs), or a column beside it on a phone held sideways (IX-062) */
  layout?: "rows" | "column";
  /** The column's top: the way back, the title and a note (the walked area's); in rows the page's header shows the first two, and the viewer the note above the map */
  back?: IBackAction;
  title?: string;
  /** The title's full text (the map and the demo file), in a tooltip on a long press or a hover */
  fullTitle?: string;
  note?: ReactNode;
}

// Grid sizes, as on the other pages. On a phone (xs): play and round, then the clock, on one line;
// the timeline, the speeds and the rounds each on a line of their own. From sm up: one line, the
// timeline taking what the others leave.
const XS_FULL = 12;
const XS_HALF = 6;
const SM_FIT = "auto";
const SM_GROW = true;

/** The column's width on a phone held sideways: the five speeds side by side, and five round buttons a line */
const COLUMN_WIDTH = 210;
const ROUNDS_A_LINE = 5;

const PlaybackControls: React.FC<IPlaybackControlsProps> = ({
  index,
  clock,
  layout = "rows",
  back,
  title,
  fullTitle,
  note,
}) => {
  const { t } = useTranslation();
  const { tick, playing, speed } = usePlaybackState(clock);
  const share = useShare(index, clock);
  const column = layout === "column";
  const roundIndex = index.roundIndexAt(tick);
  const roundsRef = useRef<HTMLDivElement>(null);

  // In the column a long game's rounds scroll: keep the round shown in view as the replay goes from one to the next
  useEffect(() => {
    const box = roundsRef.current;
    const button = column && box && roundIndex >= 0 ? (box.children[roundIndex] as HTMLElement | undefined) : undefined;
    if (!box || !button) return;
    const boxRect = box.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();
    if (buttonRect.top < boxRect.top) box.scrollTop -= boxRect.top - buttonRect.top;
    else if (buttonRect.bottom > boxRect.bottom) box.scrollTop += buttonRect.bottom - boxRect.bottom;
  }, [column, roundIndex]);
  const round = roundIndex >= 0 ? index.rounds[roundIndex] : null;
  const span =
    roundIndex >= 0
      ? index.roundSpan(roundIndex)
      : { start: index.firstTick, end: index.lastTick };

  const label = clockLabelAt(index, tick);
  const clockLabel = label.freezeTime
    ? `${t(`${LANG_BASE_PATH}.controls.freezeTime`)} ${label.time}`
    : label.time;

  const playButton = (
    <Tooltip
      // Not interactive: an open tooltip would sit over the round buttons and take their click
      disableInteractive
      title={
        t(`${LANG_BASE_PATH}.controls.${playing ? "pause" : "play"}`) as string
      }
    >
      <IconButton
        data-testid="replay-play"
        color="primary"
        onClick={() => clock.toggle()}
        size={column ? "medium" : "large"}
      >
        {playing ? <PauseIcon /> : <PlayArrowIcon />}
      </IconButton>
    </Tooltip>
  );

  const roundText = round
    ? t(`${LANG_BASE_PATH}.controls.round`, { number: round.number })
    : t(`${LANG_BASE_PATH}.controls.warmup`);

  const timeline = (
    <Slider
      data-testid="replay-timeline"
      aria-label={t(`${LANG_BASE_PATH}.controls.timeline`) as string}
      size={column ? "small" : "medium"}
      min={span.start}
      max={Math.max(span.end, span.start + 1)}
      step={1}
      value={Math.min(Math.max(tick, span.start), span.end)}
      onChange={(_, value) => clock.seek(value as number)}
      valueLabelDisplay="off"
    />
  );

  const speeds = (
    <ToggleButtonGroup
      size="small"
      exclusive
      fullWidth={column}
      value={speed}
      onChange={(_, value) => value !== null && clock.setSpeed(value as number)}
      aria-label={t(`${LANG_BASE_PATH}.controls.speed`) as string}
    >
      {SPEEDS.map((s) => (
        <ToggleButton key={s} value={s} data-testid={`replay-speed-${s}`} sx={{ textTransform: "none", ...(column && { px: 0 }) }}>
          {s}x
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );

  const roundButtons = index.rounds.map((r, i) => {
    const color =
      r.winner === "CT" ? CT_COLOR : r.winner === "T" ? T_COLOR : "#757575";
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
            minWidth: column ? 0 : 36,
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
  });

  // The dialog first, in the same place in both arrangements: turning the phone keeps it open
  if (column) {
    return (
      <>
        {share.dialog}
        <Box
          data-testid="replay-controls-column"
          sx={{ width: COLUMN_WIDTH, flexShrink: 0, minHeight: 0, display: "flex", flexDirection: "column", gap: 0.5 }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
            {back && (
              <IconButton data-testid="replay-back" color="primary" size="small" aria-label={back.label} onClick={back.onClick}>
                <ArrowBackIcon />
              </IconButton>
            )}
            {/* The file's name only here: a phone shows a tooltip on a long press, never a title attribute */}
            <Tooltip title={fullTitle ?? ""} enterTouchDelay={500} disableInteractive>
              <Typography data-testid="replay-title" noWrap sx={{ flex: 1, minWidth: 0 }}>
                {title}
              </Typography>
            </Tooltip>
            <ShareButton onClick={share.open} size="small" />
          </Box>
          {note}
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
            {playButton}
            <Box sx={{ minWidth: 0 }}>
              <Typography data-testid="replay-round-label" variant="body2" noWrap>
                {roundText}
              </Typography>
              <Typography data-testid="replay-clock" variant="body2" noWrap sx={{ fontVariantNumeric: "tabular-nums" }}>
                {clockLabel}
              </Typography>
            </Box>
          </Box>
          <Box sx={{ px: 1.5, display: "flex" }}>{timeline}</Box>
          {speeds}
          {/* The rounds below, shrunk to the room left and scrolling inside the column when a long game's do not fit */}
          <Box
            ref={roundsRef}
            data-testid="replay-rounds"
            sx={{ display: "grid", gridTemplateColumns: `repeat(${ROUNDS_A_LINE}, 1fr)`, gap: 0.5, alignContent: "start", minHeight: 0, overflowY: "auto", pt: 0.5 }}
          >
            {roundButtons}
          </Box>
        </Box>
      </>
    );
  }

  return (
    <>
      {share.dialog}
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
          {playButton}
          <Typography
            data-testid="replay-round-label"
            sx={{ minWidth: { sm: 90 } }}
          >
            {roundText}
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
          {timeline}
        </Grid>
        <Grid
          item
          xs={XS_FULL}
          sm={SM_FIT}
          sx={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 1 }}
        >
          {speeds}
          <ShareButton onClick={share.open} />
        </Grid>
        <Grid item xs={XS_FULL}>
          <Box
            data-testid="replay-rounds"
            sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}
          >
            {roundButtons}
          </Box>
        </Grid>
      </Grid>
    </>
  );
};

export default PlaybackControls;
