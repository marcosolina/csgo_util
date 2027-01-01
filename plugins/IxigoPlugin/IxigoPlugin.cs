using System.Text.Json;
using CounterStrikeSharp.API;
using CounterStrikeSharp.API.Core;
using CounterStrikeSharp.API.Core.Attributes.Registration;
using CounterStrikeSharp.API.Modules.Commands;
using CounterStrikeSharp.API.Modules.Commands.Targeting;
using CounterStrikeSharp.API.Modules.Utils;
using Microsoft.Extensions.Logging;

namespace IxigoPlugin;

public class IxigoPlugin : BasePlugin
{
    public override string ModuleName => "Ixigo Plugin";

    public override string ModuleVersion => "0.1.0";

    private MapVote? _mapVote;

    public override void Load(bool hotReload)
    {
        Console.WriteLine("Ixigo plugin loaded!");
        _mapVote = MapVote.Create(this, Logger);
    }

    [GameEventHandler]
    public HookResult OnWinPanleMatch(EventCsWinPanelMatch @event, GameEventInfo info)
    {
        Logger.LogInformation("Event triggered: cs_win_panel_match");
        WriteEventToFile("cs_win_panel_match");
        _mapVote?.OnMatchEnd();
        return HookResult.Continue;
    }

    [GameEventHandler]
    public HookResult OnMatchStart(EventRoundAnnounceMatchStart @event, GameEventInfo info)
    {
        _mapVote?.OnMatchStart();
        return HookResult.Continue;
    }

    [GameEventHandler]
    public HookResult OnRoundStart(EventRoundStart @event, GameEventInfo info)
    {
        Logger.LogInformation("Event triggered: round_start");
        WriteEventToFile("round_start");
        return HookResult.Continue;
    }

    [GameEventHandler]
    public HookResult OnRoundEnd(EventRoundEnd @event, GameEventInfo info)
    {
        Logger.LogInformation("Event triggered: round_end");
        WriteEventToFile("round_end");
        return HookResult.Continue;
    }

    [GameEventHandler]
    public HookResult OnRoundAnnounceWarmup(EventRoundAnnounceWarmup @event, GameEventInfo info)
    {
        Logger.LogInformation("Event triggered: round_announce_warmup");
        WriteEventToFile("round_announce_warmup");
        return HookResult.Continue;
    }

    /// <summary>
    /// Lists the humans on the server for the IxiGo services, which cannot get the Steam IDs from CS2's own "status": a line
    /// "ixigo_players N", then N lines, each a JSON object of its own. Other lines of the console can come between them.
    /// </summary>
    [ConsoleCommand("ixigo_players", "List the players on the server, with their Steam IDs and teams.")]
    [CommandHelper(whoCanExecute: CommandUsage.SERVER_ONLY)]
    public void OnPlayersCommand(CCSPlayerController? caller, CommandInfo info)
    {
        var players = Humans();
        info.ReplyToCommand($"ixigo_players {players.Count}");
        players.ForEach(p => info.ReplyToCommand(PlayerLine(p.SteamID.ToString(), TeamName(p.Team), p.PlayerName)));
    }

    /// <summary>
    /// Sets the teams and restarts the game. With one list, its players go to T and everybody else who plays to CT. With two,
    /// the second list's go to CT and who is in neither stays where they are, such as who joined in the meantime. Whoever is
    /// spectating stays a spectator, listed or not.
    /// </summary>
    [ConsoleCommand("ixigo_move", "Move players.")]
    [CommandHelper(1, "<comma separated Steam IDs for T> [<comma separated Steam IDs for CT>]", CommandUsage.SERVER_ONLY)]
    public void OnSwapCommand(CCSPlayerController? caller, CommandInfo info)
    {
        Logger.LogInformation($"Executing ixigo_move: {info.GetArg(1)} {info.GetArg(2)}");

        var terrorists = SteamIds(info.GetArg(1));
        var counterTerrorists = info.ArgCount > 2 ? SteamIds(info.GetArg(2)) : null;
        var moved = 0;

        Humans().Where(p => p.Team != CsTeam.Spectator).ToList().ForEach(p =>
        {
            var steamId = p.SteamID.ToString();
            if (terrorists.Contains(steamId))
            {
                p.ChangeTeam(CsTeam.Terrorist);
                Server.PrintToChatAll(FormatAdminMessage($"{ChatColors.Red}[Plugin] Player {p.PlayerName} moved to T"));
            }
            else if (counterTerrorists == null || counterTerrorists.Contains(steamId))
            {
                p.ChangeTeam(CsTeam.CounterTerrorist);
                Server.PrintToChatAll(FormatAdminMessage($"{ChatColors.Blue}[Plugin] Player {p.PlayerName} moved to CT"));
            }
            else
            {
                return;
            }
            moved++;
        });

        int seconds = 10;
        Server.ExecuteCommand($"mp_restartgame {seconds}");
        Server.PrintToChatAll(FormatAdminMessage($"{ChatColors.Purple}[Plugin] restarting match in {seconds} seconds"));
        info.ReplyToCommand($"ixigo_move {moved}");
    }

    /// <summary>The connected humans; a Steam ID of 0 is a player still being let in</summary>
    private static List<CCSPlayerController> Humans() =>
        Utilities.GetPlayers().Where(p => p is { IsBot: false, IsHLTV: false } && p.SteamID != 0).ToList();

    private static HashSet<string> SteamIds(string list) =>
        list.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToHashSet();

    private static string TeamName(CsTeam team) => team switch
    {
        CsTeam.Terrorist => "T",
        CsTeam.CounterTerrorist => "CT",
        CsTeam.Spectator => "SPECTATOR",
        _ => "NONE",
    };

    private static string PlayerLine(string steamId, string team, string userName) =>
        $"{{\"steam_id\":{Json(steamId)},\"team\":{Json(team)},\"user_name\":{Json(userName)}}}";

    /// <summary>
    /// A JSON string with nothing but ASCII in it. No percent sign, which the game's console could take for a format's, and no
    /// colon or equals sign: rcon-api masks what follows "password:", which in a player's name would cost the whole line.
    /// </summary>
    private static string Json(string value) =>
        JsonSerializer.Serialize(value).Replace("%", "\\u0025").Replace(":", "\\u003a").Replace("=", "\\u003d");

    internal static string FormatMessage(string message) => $" {ChatColors.Lime}[BasicAdmin]{ChatColors.Default} {message}";
    private string FormatAdminMessage(string message) => $" [Admin] {message}";

    private void WriteEventToFile(string eventName)
    {
        // /home/marco/cs2/game/bin/linuxsteamrt64/event.txt
        File.WriteAllText("event.txt", eventName);
    }
}