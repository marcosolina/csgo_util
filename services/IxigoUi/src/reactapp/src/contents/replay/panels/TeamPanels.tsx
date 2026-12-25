import { Box, Typography } from "@mui/material";
import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { TEAM_CT, TEAM_T } from "../../../services/dem-manager/replayInterfaces";
import { useGetWeapons } from "../../../services/weapons";
import { LANG_BASE_PATH, teamColor } from "../constants";
import { PlaybackClock } from "../playback/PlaybackClock";
import { playerPanelsAt } from "../playback/playerPanels";
import { ReplayIndex } from "../playback/replayIndex";
import { useMoment } from "../playback/useMoment";
import { CardSize, PlayerCard } from "./PlayerCard";

interface ITeamPanelsProps {
  index: ReplayIndex;
  clock: PlaybackClock;
  size: CardSize;
  /** The player whose card is marked, by their index, and what a click on a card does; without it the cards are only read */
  chosen?: number | null;
  onChoose?: (player: number) => void;
  /** Places the two sides' panels on the page */
  children: (terrorists: ReactNode, counterTerrorists: ReactNode) => ReactNode;
}

/** The players of each side at the moment shown, the Terrorists' panel and the Counter-Terrorists' */
export const TeamPanels: React.FC<ITeamPanelsProps> = ({ index, clock, size, chosen = null, onChoose, children }) => {
  const { t } = useTranslation();
  const { data: weapons } = useGetWeapons();
  const players = useMoment(clock, ({ tick }) => playerPanelsAt(index, tick));
  const isFull = size === "full";

  const panel = (side: number) => (
    <Box
      data-testid={`replay-team-${side === TEAM_T ? "t" : "ct"}`}
      sx={{ display: "flex", flexDirection: "column", gap: isFull ? 1 : "3px", minWidth: 0, minHeight: 0, overflowY: isFull ? "auto" : undefined }}
    >
      {isFull && (
        <Typography component="h2" sx={{ flexShrink: 0, color: teamColor(side), fontWeight: 700, fontSize: 14, lineHeight: 1.4 }}>
          {t(`${LANG_BASE_PATH}.panels.${side === TEAM_T ? "terrorists" : "counterTerrorists"}`)}
        </Typography>
      )}
      {players.filter((player) => player.side === side).map((player) => (
        <PlayerCard key={player.player} {...player} weapons={weapons ?? null} size={size} isChosen={player.player === chosen} onChoose={onChoose} />
      ))}
    </Box>
  );

  return <>{children(panel(TEAM_T), panel(TEAM_CT))}</>;
};
