import { Box } from "@mui/material";
import { useTranslation } from "react-i18next";
import { IReplayKill } from "../../../services/dem-manager/replayInterfaces";
import { IWeapons, useGetWeapons } from "../../../services/weapons";
import { LANG_BASE_PATH, teamColor } from "../constants";
import { PlaybackClock } from "../playback/PlaybackClock";
import { ReplayIndex } from "../playback/replayIndex";
import { killFeedAt, WORLD } from "../playback/roundKills";
import { useMoment } from "../playback/useMoment";
import { PanelIcon } from "./PanelIcon";
import { WeaponPicture } from "./WeaponPicture";

/** The kill feed's names whose icon goes by another name in weapons.json */
const ICON_NAMES: Record<string, string> = { inferno: "molotov", planted_c4: "c4" };

interface IKillFeedProps {
  index: ReplayIndex;
  clock: PlaybackClock;
  /** The lines shown at the most */
  most: number;
  size: "large" | "small";
  /** The side of its box the lines keep to */
  align: "left" | "right";
}

/**
 * Who killed whom in the last seconds of the round, as in the game: never in the way of a click. On a PC a long line
 * reaches out of its box; on a phone it keeps inside it, the names cut short.
 */
export const KillFeed: React.FC<IKillFeedProps> = ({ index, clock, most, size, align }) => {
  const kills = useMoment(clock, ({ tick, playing, speed }) => killFeedAt(index, tick, speed, playing, most));
  const { data: weapons } = useGetWeapons();
  const isLarge = size === "large";
  return (
    <Box
      data-testid="replay-kill-feed"
      sx={{ display: "flex", flexDirection: "column", flexShrink: isLarge ? 0 : 1, maxWidth: isLarge ? undefined : "100%", alignItems: align === "right" ? "flex-end" : "flex-start", gap: isLarge ? "4px" : "3px", pointerEvents: "none", fontSize: isLarge ? 13 : 10, lineHeight: 1.4, fontWeight: 600, whiteSpace: "nowrap" }}
    >
      {kills.map((kill) => (
        <KillLine key={`${kill.tick}-${kill.victim}`} index={index} kill={kill} weapons={weapons ?? null} iconHeight={isLarge ? 14 : 9} />
      ))}
    </Box>
  );
};

const KillLine: React.FC<{ index: ReplayIndex; kill: IReplayKill; weapons: IWeapons | null; iconHeight: number }> = ({ index, kill, weapons, iconHeight }) => {
  const { t } = useTranslation();
  const iconName = ICON_NAMES[kill.weapon] ?? kill.weapon;
  const hasIcon = !!weapons?.icons[iconName];
  const player = (which: number, part: string) => (
    <Box component="span" data-testid={`kill-${part}`} sx={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", color: teamColor(index.sideAt(which, kill.tick) ?? 0) }}>
      {index.replay.players[which]?.name}
    </Box>
  );
  // A fall or a suicide names the victim as the killer: the victim alone, after a skull
  const killer = kill.attacker !== null && kill.attacker !== kill.victim ? kill.attacker : null;
  return (
    <Box data-testid="kill-line" data-tick={kill.tick} data-weapon={kill.weapon} sx={{ display: "inline-flex", maxWidth: "100%", alignItems: "center", gap: "6px", borderRadius: "4px", backgroundColor: "rgba(0, 0, 0, 0.7)", px: 1, py: "2px" }}>
      {killer !== null && player(killer, "attacker")}
      {kill.assister !== null && <span>+</span>}
      {kill.assister !== null && player(kill.assister, "assister")}
      {hasIcon ? <WeaponPicture weapons={weapons} name={iconName} height={iconHeight} maxWidth={iconHeight * 3.2} /> : kill.weapon === WORLD || !weapons ? <PanelIcon name="deaths" size={iconHeight} /> : <span>{kill.weapon}</span>}
      {(["headshot", "wallbang", "smoke"] as const)
        .filter((flag) => (flag === "smoke" ? kill.throughSmoke : kill[flag]))
        .map((flag) => (
          <Box key={flag} component="span" data-testid={`kill-${flag}`} aria-label={t(`${LANG_BASE_PATH}.panels.${flag}`) as string}>
            <PanelIcon name={flag} size={iconHeight} />
          </Box>
        ))}
      {player(kill.victim, "victim")}
    </Box>
  );
};
