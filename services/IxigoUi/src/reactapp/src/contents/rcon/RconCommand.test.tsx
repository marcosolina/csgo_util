import { fireEvent, render, screen } from "@testing-library/react";
import RconCommand from "./RconCommand";
import { RCON_BOTS } from "./commands";
import { RCON_GAME } from "./commands/game";

const mockSendCommand = jest.fn();
const mockSetRequest = jest.fn();

jest.mock("./useRconContentProvider", () => ({
  useRconContentProvider: () => ({ sendCommand: mockSendCommand, setRequest: mockSetRequest }),
}));

describe("RconCommand", () => {
  beforeEach(() => {
    mockSendCommand.mockClear();
    mockSetRequest.mockClear();
  });

  it("sends only the command: rcon-api adds the game server's address and password", () => {
    render(<RconCommand cmd="host_workshop_map 3070596702" label="Cache" />);
    fireEvent.click(screen.getByTestId("rcon-command"));
    expect(mockSendCommand).toHaveBeenCalledTimes(1);
    expect(mockSendCommand).toHaveBeenCalledWith({ rcon_command: "host_workshop_map 3070596702" });
    expect(mockSetRequest).toHaveBeenCalledWith({ rcon_command: "host_workshop_map 3070596702" });
  });

  it("offers only commands CS2 has, none of the CSGO plugins'", () => {
    const commands = [...RCON_BOTS.cmds, ...RCON_GAME.cmds].map((c) => c.cmd);
    expect(commands.filter((c) => c.startsWith("sm_"))).toEqual([]);
    expect(commands).toContain("status");
    expect(commands).toContain("mp_pause_match");
    expect(commands).toContain("mp_unpause_match");
  });
});
