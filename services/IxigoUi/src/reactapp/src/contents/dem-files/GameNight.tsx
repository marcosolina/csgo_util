import { Accordion, AccordionDetails, AccordionSummary, Box, Collapse, List, ListItem, ListItemButton, listItemButtonClasses, ListItemText, Stack, SxProps, Typography } from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { memo, RefObject, useCallback, useEffect, useState } from "react";
import { IRestFileInfo } from "../../services/dem-manager";
import { WatchReplayButton } from "../replay";
import { isCs2DemFileName } from "../replay/WatchReplayButton";
import DownloadDemFileButton from "./DownloadDemFileButton";
import { IGamingNight } from "./interfaces";
import { useNightSteps } from "./useNightSteps";

interface IDemoRowProps {
  demo: IRestFileInfo;
  isWatched?: boolean;
  rowRef?: RefObject<HTMLLIElement>;
  onWatch: (fileName: string, button: HTMLElement) => void;
  /** The names of the row and of its Watch button for the automated tests; none on the row nobody sees */
  testIds?: { row: string; watch: string };
}

const DemoRow: React.FC<IDemoRowProps> = ({ demo, isWatched = false, rowRef, onWatch, testIds = { row: "dem-file", watch: "watch-replay" } }) => (
  <ListItem
    disablePadding
    ref={rowRef}
    data-testid={testIds.row}
    data-file={demo.name}
    // Room for the icons (MUI keeps 48 px), so a long name does not run under them
    sx={{ [`& > .${listItemButtonClasses.root}`]: { pr: isCs2DemFileName(demo.name) ? 16 : 10 } }}
    secondaryAction={
      <Stack direction="row" alignItems="center">
        {isCs2DemFileName(demo.name) && <WatchReplayButton fileName={demo.name} from="demFiles" testId={testIds.watch} onOpen={(button) => onWatch(demo.name, button)} />}
        <DownloadDemFileButton fileName={demo.name} />
      </Stack>
    }
  >
    <ListItemButton selected={isWatched} aria-current={isWatched ? "true" : undefined}>
      <ListItemText primary={demo.map_name} secondary={demo.size} primaryTypographyProps={{ sx: { overflowWrap: "anywhere" } }} secondaryTypographyProps={{ sx: { overflowWrap: "anywhere" } }} />
    </ListItemButton>
  </ListItem>
);

interface IGameNightProps {
  night: IGamingNight;
  expanded: boolean;
  /** The demo watched, when it is one of this night's: its row is marked, and `watchedRow` holds it */
  watched: string | null;
  watchedRow: RefObject<HTMLLIElement>;
  /** None of the three may change between two draws of the page: every night would be drawn again */
  onToggle: (date: string, expanded: boolean) => void;
  /** The night starts to open: its rows are there */
  onOpen: (date: string) => void;
  onWatch: (fileName: string, button: HTMLElement) => void;
}

/**
 * Each night is laid out and painted by itself, and a closed one off the screen not at all: a night's panel slides open
 * or shut in some fifteen steps, and each of them painted all 300 nights again (IX-104). The size is a closed night's.
 */
const BY_ITSELF: SxProps = {
  contain: "layout style paint",
  "&:not(.Mui-expanded)": { contentVisibility: "auto", containIntrinsicSize: "auto 48px" },
  // MUI draws the line between two nights a pixel above the night's box, where it would be cut away
  "&:before": { top: 0 },
};

/** A closed night's panel, in place of an empty one: 300 of those are 1,200 elements */
const NoPanel = () => null;

/**
 * A game night: its date and, only while it is open, its demos. The page holds some 300 nights and 1,500 demos: with
 * every row there and drawn again at each tap, opening a night stopped a phone for up to a second and a half (IX-104).
 */
export const GameNight = memo<IGameNightProps>(({ night, expanded, watched, watchedRow, onToggle, onOpen, onWatch }) => {
  const { date } = night;
  const { hasRows, isOpen, onShut } = useNightSteps(
    expanded,
    useCallback(() => onOpen(date), [onOpen, date])
  );
  return (
    <Accordion
      expanded={isOpen}
      onChange={() => onToggle(date, !expanded)}
      TransitionComponent={hasRows ? Collapse : NoPanel}
      TransitionProps={{ onExited: onShut }}
      sx={BY_ITSELF}
    >
      <AccordionSummary expandIcon={<ExpandMoreIcon />} aria-controls={`night-${date}-content`} id={`night-${date}-header`}>
        <Typography>{date}</Typography>
      </AccordionSummary>
      {/* MUI gives the region around it the id named by aria-controls */}
      <AccordionDetails>
        <List>
          {night.mapsPlayed.map((demo) => (
            <DemoRow key={demo.name} demo={demo} isWatched={demo.name === watched} rowRef={demo.name === watched ? watchedRow : undefined} onWatch={onWatch} />
          ))}
        </List>
      </AccordionDetails>
    </Accordion>
  );
});
GameNight.displayName = "GameNight";

const NO_DEMO: IRestFileInfo = { name: "auto--Counter-Strike_2.dem", map_name: "de_dust2", size: "0.00 MB", url: "" };
const NO_NAMES = { row: "", watch: "" };
const nothing = () => undefined;

/** Laid out but not seen, and no taller than nothing: the rows' letters too are ready at the first tap */
const UNSEEN: SxProps = { position: "absolute", width: "100%", height: 0, overflow: "hidden", visibility: "hidden" };

/**
 * An open night nobody sees, drawn once with the list and taken away. Without it the first tap brings the rows' forty
 * CSS rules, and for new rules the browser works out the style of the whole page again: half of that tap's pause
 * (IX-104). The rules stay when the night goes.
 */
export const OpenNightStyles: React.FC = () => {
  const [isDone, setIsDone] = useState(false);
  useEffect(() => setIsDone(true), []);
  if (isDone) return null;
  return (
    <Box sx={UNSEEN}>
      <Accordion expanded sx={BY_ITSELF}>
        <AccordionSummary />
        <AccordionDetails>
          <List>
            <DemoRow demo={NO_DEMO} onWatch={nothing} testIds={NO_NAMES} />
          </List>
        </AccordionDetails>
      </Accordion>
    </Box>
  );
};
