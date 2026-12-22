import { ReplayTrack, TEAM_CT, TEAM_T } from "../../../services/dem-manager/replayInterfaces";
import { ReplayIndex } from "./replayIndex";

/** What a player's card shows at a moment; null for what the replay does not say */
export interface IPlayerPanel {
  /** Index into the replay's players */
  player: number;
  name: string;
  side: number;
  alive: boolean;
  health: number;
  armor: number | null;
  helmet: boolean;
  kit: boolean;
  bomb: boolean;
  money: number | null;
  /** The weapon in hand (item definition index) and the bullets left in it; null while dead */
  weapon: number | null;
  bullets: number | null;
  /** The grenades carried, item definition indexes */
  grenades: number[];
  kills: number | null;
  deaths: number | null;
  assists: number | null;
}

const NO_GRENADES: number[] = [];

/**
 * Every player on a side at a tick, always in the same order, the dead included: as of the frame at or before the tick
 * (at a round's start the first one with everybody back), dead from the very tick of the kill. A player who has left, or not joined yet, has no card.
 */
export const playerPanelsAt = (index: ReplayIndex, tick: number): IPlayerPanel[] => {
  const { players, grenadeSets, bombCarrier } = index.replay;
  const frame = Math.floor(index.playersFrameAt(tick));
  const at = (track: ReplayTrack): number | null => track[frame] ?? null;
  return players.flatMap((track, player) => {
    const side = at(track.team);
    if (side !== TEAM_T && side !== TEAM_CT) return [];
    const alive = at(track.alive) === 1 && !index.isKilledBetween(player, index.tickOfFrame(frame), tick);
    return {
      player,
      name: track.name,
      side,
      alive,
      health: alive ? at(track.health) ?? 0 : 0,
      armor: alive ? at(track.armor) : null,
      helmet: alive && at(track.helmet) === 1,
      kit: alive && at(track.kit) === 1,
      bomb: alive && bombCarrier[frame] === player,
      money: at(track.money),
      weapon: alive ? at(track.weapon) : null,
      bullets: alive ? at(track.bullets) : null,
      grenades: alive ? grenadeSets[at(track.grenades) ?? -1] ?? NO_GRENADES : NO_GRENADES,
      kills: at(track.kills),
      deaths: at(track.deaths),
      assists: at(track.assists),
    };
  });
};
