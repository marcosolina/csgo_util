import { fireEvent, render, screen } from "@testing-library/react";
import RconCommand from "./RconCommand";
import { RCON_BOTS } from "./commands";
import { RCON_GAME } from "./commands/game";

const mockSendCommand = jest.fn();
const mockSetRequest = jest.fn();
let mockPassword = "typed-password";

jest.mock("./useRconContentProvider", () => ({
  useRconContentProvider: () => ({ sendCommand: mockSendCommand, setRequest: mockSetRequest, password: mockPassword }),
}));

describe("RconCommand", () => {
  beforeEach(() => {
    mockSendCommand.mockClear();
    mockSetRequest.mockClear();
    mockPassword = "typed-password";
  });

  it("sends the command; the provider adds the typed password, rcon-api the game server's address", () => {
    render(<RconCommand cmd="host_workshop_map 3070596702" label="Cache" />);
    fireEvent.click(screen.getByTestId("rcon-command"));
    expect(mockSendCommand).toHaveBeenCalledTimes(1);
    expect(mockSendCommand).toHaveBeenCalledWith({ rcon_command: "host_workshop_map 3070596702" });
    expect(mockSetRequest).toHaveBeenCalledWith({ rcon_command: "host_workshop_map 3070596702" });
  });

  it("waits for the RCON password: without it the tile is disabled and sends nothing", () => {
    mockPassword = "";
    render(<RconCommand cmd="status" label="List active players" />);
    const tile = screen.getByTestId("rcon-command");
    expect(tile).toBeDisabled();
    fireEvent.click(tile);
    expect(mockSendCommand).not.toHaveBeenCalled();
  });

  it("offers only commands CS2 has, none of the CSGO plugins'", () => {
    const commands = [...RCON_BOTS.cmds, ...RCON_GAME.cmds].map((c) => c.cmd);
    expect(commands.filter((c) => c.startsWith("sm_"))).toEqual([]);
    expect(commands).toContain("status");
    expect(commands).toContain("mp_pause_match");
    expect(commands).toContain("mp_unpause_match");
  });
});
