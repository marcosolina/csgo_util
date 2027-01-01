using System.Text.Json;
using System.Text.Json.Serialization;

namespace IxigoPlugin;

/// <summary>One line of maps.json, in the order of the map group: the map's name there, which its tile shows, and its Workshop item</summary>
public record VoteMap(
    [property: JsonPropertyName("tile")] string Tile,
    [property: JsonPropertyName("map")] string Map,
    [property: JsonPropertyName("workshop_id")] string? WorkshopId = null);

/// <summary>
/// Which maps a vote offers (ADR-013): the maps stand in a queue, each vote takes the first ten, and those go to its end. So
/// every map has its turn within eight votes, and none comes back before. The map being played and those of the evening are
/// passed over and keep their place. Nothing of the game in here, so that it can be tested without it.
/// </summary>
public class MapRotation
{
    /// <summary>The places the game's screen has</summary>
    public const int Choices = 10;

    /// <summary>A map played less than this ago was played this evening</summary>
    public static readonly TimeSpan Evening = TimeSpan.FromHours(12);

    /// <summary>The maps, the next to be offered first</summary>
    [JsonPropertyName("queue")] public List<string> Queue { get; init; } = new();

    /// <summary>When each map was last played</summary>
    [JsonPropertyName("played")] public Dictionary<string, DateTime> Played { get; init; } = new();

    public void MarkPlayed(string map, DateTime now) => Played[map] = now;

    /// <summary>The places in <paramref name="maps"/> of the next vote's choices, which go to the end of the queue</summary>
    public List<int> Next(IReadOnlyList<VoteMap> maps, string current, DateTime now, Random random)
    {
        Follow(maps, random);
        var others = Queue.Where(m => m != current).ToList();
        var chosen = others.Where(m => !IsOfThisEvening(m, now)).Take(Choices).ToList();
        // A list too short for the evening: what was played the longest ago comes back
        chosen.AddRange(others.Except(chosen).OrderBy(m => Played.GetValueOrDefault(m)).Take(Choices - chosen.Count).ToList());
        Queue.RemoveAll(chosen.Contains);
        // In another order, so that it is not always the same ones that the next round splits off: most of the ten stay together
        Queue.AddRange(chosen.OrderBy(_ => random.Next()));
        return Enumerable.Range(0, maps.Count).Where(i => chosen.Contains(maps[i].Map)).ToList();
    }

    private bool IsOfThisEvening(string map, DateTime now) => Played.TryGetValue(map, out var at) && at <= now && now - at < Evening;

    /// <summary>Forgets what is no longer in the list, and puts what is new in it first in the queue, the whole list at the very start</summary>
    private void Follow(IReadOnlyList<VoteMap> maps, Random random)
    {
        var names = maps.Select(m => m.Map).ToHashSet();
        var seen = new HashSet<string>();
        Queue.RemoveAll(m => !names.Contains(m) || !seen.Add(m));
        foreach (var gone in Played.Keys.Where(m => !names.Contains(m)).ToList()) Played.Remove(gone);
        Queue.InsertRange(0, names.Where(m => !seen.Contains(m)).OrderBy(_ => random.Next()).ToList());
    }

    /// <summary>What was saved; a file that is not there or cannot be read starts the rotation anew</summary>
    public static MapRotation Load(string file)
    {
        try
        {
            return JsonSerializer.Deserialize<MapRotation>(File.ReadAllText(file)) is { Queue: not null, Played: not null } saved ? saved : new MapRotation();
        }
        catch (Exception e) when (e is IOException or JsonException or UnauthorizedAccessException)
        {
            return new MapRotation();
        }
    }

    /// <summary>Written beside the file and moved into its place, so that a server that falls meanwhile leaves a whole one</summary>
    public void Save(string file)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(file)!);
        File.WriteAllText(file + ".new", JsonSerializer.Serialize(this, new JsonSerializerOptions { WriteIndented = true }));
        File.Move(file + ".new", file, true);
    }
}
