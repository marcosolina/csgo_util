import { Box, Tooltip, Typography } from "@mui/material";
import { memo, ReactElement, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { IWeapons } from "../../../services/weapons";
import { LANG_BASE_PATH, teamColor } from "../constants";
import { IPlayerPanel } from "../playback/playerPanels";
import { PanelIcon, PanelIconName } from "./PanelIcon";
import { WeaponPicture } from "./WeaponPicture";

/** `full` beside the map on a PC, `small` under it on an upright phone, `narrow` in the column of one held sideways */
export type CardSize = "full" | "small" | "narrow";

interface IPlayerCardProps extends IPlayerPanel {
  weapons: IWeapons | null;
  size: CardSize;
  /** The one the page looks at: the 3D view's open floor follows them, and the picture in the corner is what they see */
  isChosen?: boolean;
  /** Without it the card is only read */
  onChoose?: (player: number) => void;
}

/** The C4's item definition index */
const C4_ITEM = 49;
const BOMB_COLOR = "#ff5252";
const MONEY_COLOR = "#81c784";
const MUTED = "#bdbdbd";
const DEAD_OPACITY = 0.5;

const row = { display: "flex", alignItems: "center", minWidth: 0 } as const;

/** Something of the card with what it is and its value on a hover (a long press on a phone) and to a screen reader */
const Explained: React.FC<{ text: string; testId: string; color?: string; children: ReactNode }> = ({ text, testId, color, children }) => (
  <Tooltip title={text} disableInteractive>
    <Box component="span" role="img" data-testid={testId} aria-label={text} sx={{ ...row, flex: "none", gap: "3px", color, fontVariantNumeric: "tabular-nums" }}>
      {children}
    </Box>
  </Tooltip>
);

/**
 * A player at the moment shown. Drawn again only when something of theirs changes (a memo over plain values), not with
 * every other player's. A part the replay does not hold is left out.
 */
export const PlayerCard: React.FC<IPlayerCardProps> = memo(({ weapons, size, isChosen = false, onChoose, ...p }) => {
  const { t } = useTranslation();
  const text = (key: string) => t(`${LANG_BASE_PATH}.panels.${key}`) as string;
  const color = teamColor(p.side);
  const isFull = size === "full";
  const icon = isFull ? 14 : 11;

  // By its icon, or by a letter where there is less room
  const counted = (name: PanelIconName & ("kills" | "deaths" | "assists"), value: number | null, letter?: string): ReactElement | null =>
    value === null ? null : (
      <Explained text={`${text(name)}: ${value}`} testId={`card-${name}`} color={MUTED}>
        {letter ? <span>{letter}</span> : <PanelIcon name={name} size={12} />}
        <Box component="b" sx={{ color: "#fff" }}>{value}</Box>
      </Explained>
    );

  const weapon = p.alive && (
    <>
      {/* The one part that gives way when the line is full, a smaller picture rather than a number cut off */}
      <Box data-testid="card-weapon" data-item={p.weapon ?? undefined} sx={{ ...row, flex: "0 1 auto" }}>
        <WeaponPicture weapons={weapons} item={p.weapon} height={isFull ? 16 : 11} maxWidth={isFull ? 50 : 28} />
      </Box>
      {p.bullets !== null && (
        <Explained text={`${text("bullets")}: ${p.bullets}`} testId="card-bullets" color={p.bullets === 0 ? BOMB_COLOR : MUTED}>
          {isFull && <PanelIcon name="bullets" size={11} />}
          {p.bullets}
        </Explained>
      )}
    </>
  );
  const armor = p.armor !== null && p.armor > 0 && (
    <Explained text={`${text(p.helmet ? "armorAndHelmet" : "armor")}: ${p.armor}`} testId="card-armor" color={MUTED}>
      <PanelIcon name={p.helmet ? "helmet" : "armor"} size={icon} />
      {isFull && p.armor}
    </Explained>
  );
  const carried = (
    <>
      {p.grenades.length > 0 && (
        <Box data-testid="card-grenades" data-items={p.grenades.join()} sx={{ ...row, flex: "none", gap: isFull ? "4px" : "2px" }}>
          {p.grenades.map((item, i) => (
            <WeaponPicture key={i} weapons={weapons} item={item} height={icon} maxWidth={icon} color="#e0e0e0" />
          ))}
        </Box>
      )}
      {p.kit && (
        <Explained text={text("kit")} testId="card-kit" color="#4dd0e1">
          <PanelIcon name="kit" size={icon} />
        </Explained>
      )}
      {p.bomb && (
        <Explained text={text("bomb")} testId="card-bomb">
          <WeaponPicture weapons={weapons} item={C4_ITEM} height={icon} maxWidth={icon + 1} color={BOMB_COLOR} />
        </Explained>
      )}
    </>
  );
  const money = p.money !== null && (
    <Box component="span" data-testid="card-money" sx={{ color: MONEY_COLOR, flex: "none", fontVariantNumeric: "tabular-nums" }}>
      ${p.money}
    </Box>
  );
  const asButton = onChoose && {
    component: "button" as const,
    type: "button" as const,
    "data-keeps-space": true,
    "aria-pressed": isChosen,
    "aria-label": t(`${LANG_BASE_PATH}.panels.choose`, { name: p.name, interpolation: { escapeValue: false } }) as string,
  };
  const name = (
    <Tooltip title={p.name} disableInteractive>
      <Typography component="span" {...asButton} noWrap data-testid="card-name" sx={{ flex: 1, minWidth: 0, fontSize: "inherit", lineHeight: "inherit", fontWeight: 700, ...(onChoose ? { p: 0, border: 0, background: "none", color: "inherit", fontFamily: "inherit", textAlign: "left", cursor: "pointer" } : {}) }}>
        {p.name}
      </Typography>
    </Tooltip>
  );
  const dead = <span>{text("dead")}</span>;
  const frame = {
    borderLeft: `${isFull ? 4 : 3}px solid ${p.alive ? color : "#616161"}`,
    borderRadius: "4px",
    opacity: p.alive ? 1 : DEAD_OPACITY,
    minWidth: 0,
    overflow: "hidden",
  };
  const data = { "data-testid": "player-card", "data-player": p.player, "data-alive": p.alive };
  // The mouse can press the whole card; the keyboard and a screen reader the name, a button, so that the rest is still read out
  const pressed = onChoose && {
    onClick: (event: React.MouseEvent<HTMLElement>) => {
      // After a click the space bar plays and pauses, as after one on a floor
      if (event.detail > 0 && document.activeElement instanceof HTMLElement && event.currentTarget.contains(document.activeElement)) document.activeElement.blur();
      onChoose(p.player);
    },
  };

  if (isFull) {
    return (
      <Box {...data} {...pressed} sx={{ ...frame, flexShrink: 0, ...(pressed ? { cursor: "pointer", "&:hover": { backgroundColor: "#262626" } } : {}), ...(isChosen ? { boxShadow: "inset 0 0 0 2px #fff" } : {}), backgroundColor: "#1c1c1c", px: 1, py: 0.75, display: "flex", flexDirection: "column", gap: "5px", fontSize: 13, lineHeight: "18px" }}>
        <Box sx={{ ...row, gap: 0.75 }}>
          {name}
          {counted("kills", p.kills)}
          {counted("deaths", p.deaths)}
          {counted("assists", p.assists)}
        </Box>
        <Box sx={{ ...row, gap: 0.75, height: 16, fontSize: 13 }}>
          {p.alive ? (
            <>
              <Box component="b" data-testid="card-health" sx={{ width: 24, flex: "none", fontVariantNumeric: "tabular-nums" }}>{p.health}</Box>
              <Box sx={{ flex: 1, height: 10, borderRadius: "3px", backgroundColor: "#383838", overflow: "hidden" }}>
                <Box data-testid="card-health-bar" sx={{ height: "100%", backgroundColor: color }} style={{ width: `${p.health}%` }} />
              </Box>
              {armor}
            </>
          ) : (
            <Box sx={{ flex: 1 }}>{text("dead")}</Box>
          )}
          {money}
        </Box>
        <Box sx={{ ...row, gap: 0.75, height: 18, fontSize: 13 }}>
          {weapon}
          <Box sx={{ flex: 1 }} />
          {carried}
        </Box>
      </Box>
    );
  }

  // Low lines, two of them, or three in the narrow column: the health is the card's own background, filled from the left
  const isNarrow = size === "narrow";
  return (
    <Box
      {...data}
      sx={{ ...frame, px: "5px", py: "2px", fontSize: 11, lineHeight: "15px" }}
      style={{ background: `linear-gradient(90deg, ${p.alive ? `${sideTint(p.side)} ${p.health}%, ` : ""}#1c1c1c ${p.health}%)` }}
    >
      <Box sx={{ ...row, gap: "4px" }}>
        {name}
        {!isNarrow && money}
        {p.alive ? <b data-testid="card-health">{p.health}</b> : dead}
      </Box>
      <Box sx={{ ...row, gap: "4px", height: 14 }}>
        {weapon}
        {!isNarrow && armor}
        {!isNarrow && carried}
        <Box sx={{ flex: 1 }} />
        {!isNarrow && counted("kills", p.kills, text("killsLetter"))}
        {!isNarrow && counted("deaths", p.deaths, text("deathsLetter"))}
        {isNarrow && money}
      </Box>
      {isNarrow && (
        <Box sx={{ ...row, gap: "4px", height: 13 }}>
          {armor}
          {carried}
        </Box>
      )}
    </Box>
  );
});
PlayerCard.displayName = "PlayerCard";

/** The side's colour, faint enough for the text over it */
const sideTint = (side: number): string => (side === 2 ? "rgba(255, 165, 0, 0.26)" : "rgba(144, 202, 249, 0.24)");
