import { IServerPlayer, pickPlayers, readServerPlayers } from "./serverPlayers";

const line = (steam_id: string, team: string, user_name: string) => JSON.stringify({ steam_id, team, user_name });
const player = (steam_id: string, team: IServerPlayer["team"]): IServerPlayer => ({ steam_id, team, user_name: `p${steam_id}` });

describe("the server's players", () => {
  it("are read whatever their names and the game's own lines between them", () => {
    const answer = ["[Server] a line", "ixigo_players 2", line("1", "T", 'a "b" 50%'), "{ not json", '{"steam_id":"2","team":"CT","user_name":"\\u00E8\\u0025"}', ""].join("\r\n");
    expect(readServerPlayers(answer)).toEqual([
      { steam_id: "1", team: "T", user_name: 'a "b" 50%' },
      { steam_id: "2", team: "CT", user_name: "è%" },
    ]);
    expect(readServerPlayers("ixigo_players 0\n")).toEqual([]);
  });

  it("are none when the answer is not the whole list", () => {
    for (const answer of ["", "Unknown command 'ixigo_players'!", line("1", "T", "a"), `ixigo_players 2\n${line("1", "T", "a")}`]) {
      expect(readServerPlayers(answer)).toBeNull();
    }
  });

  it("are picked but for spectators and those the statistics do not have", () => {
    const { picked, unknown } = pickPlayers([player("1", "T"), player("2", "CT"), player("3", "SPECTATOR"), player("4", "NONE"), player("5", "CT")], ["1", "2", "3", "4"]);
    expect(picked.map((p) => p.steam_id)).toEqual(["1", "2", "4"]);
    expect(unknown.map((p) => p.steam_id)).toEqual(["5"]);
  });

  it("are playing or not, whoever the statistics have", () => {
    expect(pickPlayers([], ["1"]).isAnybodyPlaying).toBe(false);
    expect(pickPlayers([player("1", "SPECTATOR")], ["1"]).isAnybodyPlaying).toBe(false);
    expect(pickPlayers([player("2", "NONE")], ["1"]).isAnybodyPlaying).toBe(true);
  });
});
