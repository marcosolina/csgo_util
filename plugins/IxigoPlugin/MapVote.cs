using System.Text.Json;
using System.Text.RegularExpressions;
using CounterStrikeSharp.API;
using CounterStrikeSharp.API.Core;
using CounterStrikeSharp.API.Modules.Cvars;
using CounterStrikeSharp.API.Modules.Timers;
using Microsoft.Extensions.Logging;

namespace IxigoPlugin;

/// <summary>
/// The game's own vote for the next map, on the screen at the end of a match, with our maps (ADR-013). The game fills it at
/// random from the server's map group; this writes our choice in its place (<see cref="MapRotation"/>), and loads the winner
/// when it is a Workshop map, which the game does not do by itself. Whatever it cannot do it leaves to the game.
/// </summary>
public class MapVote
{
    /// <summary>The map group of gamemodes_server.txt that is made from our list, and that the server is started with</summary>
    private const string Group = "mg_ixigo";

    /// <summary>The winner is known some 22 seconds after the screen opens, or 27 when several maps are level; at 31 the game goes on</summary>
    private const float LookFrom = 20, LookUntil = 31, LookEvery = 0.5f;

    /// <summary>For the players to see which map has won</summary>
    private const float LoadAfter = 2.5f;

    private readonly BasePlugin _plugin;
    private readonly ILogger _logger;
    private readonly IReadOnlyList<VoteMap> _maps;
    private readonly string _file;
    private readonly MapRotation _rotation;

    private MapVote(BasePlugin plugin, ILogger logger, IReadOnlyList<VoteMap> maps, string file)
    {
        (_plugin, _logger, _maps, _file) = (plugin, logger, maps, file);
        _rotation = MapRotation.Load(file);
    }

    /// <summary>Null, with a line in the log, on a server whose map group is not ours</summary>
    public static MapVote? Create(BasePlugin plugin, ILogger logger)
    {
        try
        {
            var maps = JsonSerializer.Deserialize<List<VoteMap>>(File.ReadAllText(Path.Combine(plugin.ModuleDirectory, "maps.json")))!;
            var modes = Path.Combine(Server.GameDirectory, "csgo", "gamemodes_server.txt");
            if (!File.ReadAllText("/proc/self/cmdline").Split('\0').Contains(Group) || !File.Exists(modes))
            {
                logger.LogInformation("Map vote: left to the game, the server was not started with the map group {Group}", Group);
                return null;
            }
            // The game counts the choices by their place in the group, so the two lists must be the same
            if (!InGroup(File.ReadAllText(modes)).SequenceEqual(maps.Select(m => m.Tile)))
            {
                logger.LogWarning("Map vote: left to the game, the maps of {File} are not those of maps.json", modes);
                return null;
            }
            logger.LogInformation("Map vote: {Count} maps in rotation", maps.Count);
            return new MapVote(plugin, logger, maps, Path.GetFullPath(Path.Combine(plugin.ModuleDirectory, "..", "..", "configs", "plugins", "IxigoPlugin", "map-rotation.json")));
        }
        catch (Exception e)
        {
            logger.LogError(e, "Map vote: left to the game");
            return null;
        }
    }

    private static IEnumerable<string> InGroup(string modes)
    {
        var maps = Regex.Match(modes, $"\"{Group}\"\\s*\\{{[^{{}}]*\"maps\"\\s*\\{{([^{{}}]*)\\}}");
        return Regex.Matches(maps.Groups[1].Value, "\"([^\"]+)\"\\s*\"[^\"]*\"").Select(m => m.Groups[1].Value);
    }

    /// <summary>A match has begun on this map: it is not offered again this evening</summary>
    public void OnMatchStart() => LeaveToTheGameOnError(() =>
    {
        _rotation.MarkPlayed(Server.MapName, DateTime.UtcNow);
        Remember();
    });

    /// <summary>The screen opens, and the game has just filled its vote</summary>
    public void OnMatchEnd() => LeaveToTheGameOnError(() =>
    {
        if (Rules() is not { } rules) return;
        var types = rules.EndMatchMapGroupVoteTypes;
        var places = rules.EndMatchMapGroupVoteOptions;
        // No vote, or a group that is not ours any more
        if (ConVar.Find("mp_endmatch_votenextmap")?.GetPrimitiveValue<bool>() == false || types[0] != 0 || places.ToArray().Any(p => p >= _maps.Count))
        {
            _logger.LogInformation("Map vote: left to the game, which has put {Places} in it", string.Join(",", places.ToArray()));
            return;
        }

        var chosen = _rotation.Next(_maps, Server.MapName, DateTime.UtcNow, Random.Shared);
        for (var i = 0; i < types.Length; i++)
        {
            types[i] = i < chosen.Count ? 0 : -1;
            places[i] = i < chosen.Count ? chosen[i] : -1;
        }
        // Still the last vote's when the map has not changed since
        rules.EndMatchMapVoteWinner = -1;
        Utilities.SetStateChanged(Proxy()!, "CCSGameRulesProxy", "m_pGameRules");
        _logger.LogInformation("Map vote: {Maps}", string.Join(", ", chosen.Select(i => _maps[i].Map)));

        for (var at = LookFrom; at <= LookUntil; at += LookEvery) _plugin.AddTimer(at, LookForWinner, TimerFlags.STOP_ON_MAPCHANGE);
        _loading = false;
        Remember();
    });

    /// <summary>The vote goes on without it: until the server's next start the rotation is in memory all the same</summary>
    private void Remember()
    {
        try
        {
            _rotation.Save(_file);
        }
        catch (Exception e)
        {
            _logger.LogWarning(e, "Map vote: the rotation could not be saved in {File}", _file);
        }
    }

    private bool _loading;

    private void LookForWinner() => LeaveToTheGameOnError(() =>
    {
        if (_loading || Rules() is not { EndMatchMapVoteWinner: >= 0 and < MapRotation.Choices } rules) return;
        _loading = true;
        var place = rules.EndMatchMapGroupVoteOptions[rules.EndMatchMapVoteWinner];
        if (place < 0 || place >= _maps.Count) return;
        var winner = _maps[place];
        _logger.LogInformation("Map vote: {Map} has won", winner.Map);
        // An official map is loaded by the game
        if (winner.WorkshopId is { } item) _plugin.AddTimer(LoadAfter, () => Server.ExecuteCommand($"host_workshop_map {item}"), TimerFlags.STOP_ON_MAPCHANGE);
    });

    private static CCSGameRulesProxy? Proxy() => Utilities.FindAllEntitiesByDesignerName<CCSGameRulesProxy>("cs_gamerules").FirstOrDefault();

    private static CCSGameRules? Rules() => Proxy()?.GameRules;

    private void LeaveToTheGameOnError(Action action)
    {
        try
        {
            action();
        }
        catch (Exception e)
        {
            _logger.LogError(e, "Map vote: left to the game");
        }
    }
}
