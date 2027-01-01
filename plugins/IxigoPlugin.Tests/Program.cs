using System.Text.Json;
using IxigoPlugin;

// The rotation of the maps in the vote. Each test prints its name; one that fails says what it found.
var failed = 0;
void Test(string name, Action test)
{
    try { test(); Console.WriteLine($"ok   {name}"); }
    catch (Exception e) { failed++; Console.WriteLine($"FAIL {name}: {e.Message}"); }
}
void Same<T>(T expected, T found, string what) { if (!Equals(expected, found)) throw new Exception($"{what}: {found}, not {expected}"); }

List<VoteMap> Maps(int count) => Enumerable.Range(0, count).Select(i => new VoteMap($"tile {i}", $"map_{i}")).ToList();
var evening = new DateTime(2027, 1, 11, 19, 30, 0, DateTimeKind.Utc);

Test("ten different maps, in the group's order, without the one being played", () =>
{
    for (var seed = 0; seed < 200; seed++)
    {
        var chosen = new MapRotation().Next(Maps(72), "map_5", evening, new Random(seed));
        Same(10, chosen.Distinct().Count(), "maps");
        Same(false, chosen.Contains(5), "the map being played offered");
        Same(true, chosen.SequenceEqual(chosen.Order()), "in order");
    }
});

Test("any eight votes in a row offer every map, and any seven none twice", () =>
{
    for (var seed = 0; seed < 50; seed++)
    {
        var (rotation, random) = (new MapRotation(), new Random(seed));
        var votes = Enumerable.Range(0, 60).Select(_ => rotation.Next(Maps(72), "elsewhere", evening, random)).ToList();
        for (var from = 0; from + 8 <= votes.Count; from++)
        {
            Same(70, votes.Skip(from).Take(7).SelectMany(v => v).Distinct().Count(), $"maps in the seven votes from {from}");
            Same(72, votes.Skip(from).Take(8).SelectMany(v => v).Distinct().Count(), $"maps in the eight votes from {from}");
        }
    }
});

Test("on any evening of eight matches every map is offered or played, whatever is played", () =>
{
    for (var seed = 0; seed < 50; seed++)
    {
        var (rotation, random, maps) = (new MapRotation(), new Random(seed), Maps(72));
        for (var week = 0; week < 20; week++)
        {
            // It always begins on the same map; then the vote's choice, or now and then one that somebody picks
            var (now, current, seen) = (evening.AddDays(7 * week), 0, new HashSet<int>());
            for (var match = 0; match < 8; match++, now = now.AddMinutes(25))
            {
                rotation.MarkPlayed($"map_{current}", now);
                seen.Add(current);
                var chosen = rotation.Next(maps, $"map_{current}", now.AddMinutes(20), random);
                Same(false, chosen.Any(i => rotation.Played.TryGetValue($"map_{i}", out var at) && now - at < MapRotation.Evening), "a map of the evening offered");
                seen.UnionWith(chosen);
                current = random.Next(4) == 0 ? random.Next(72) : chosen[random.Next(chosen.Count)];
            }
            Same(72, seen.Count, $"maps in week {week}");
        }
    }
});

Test("no vote has the same ten as another", () =>
{
    var (rotation, random) = (new MapRotation(), new Random(5));
    var votes = Enumerable.Range(0, 80).Select(_ => rotation.Next(Maps(72), "elsewhere", evening, random)).ToList();
    var most = Enumerable.Range(8, 72).Max(v => votes.Take(v).Max(before => before.Intersect(votes[v]).Count()));
    Same(true, most < 10, $"{most} maps of a vote together in another");
});

Test("a map of the evening is not offered, and has its turn another evening", () =>
{
    var (rotation, random, maps) = (new MapRotation(), new Random(1), Maps(72));
    rotation.MarkPlayed("map_7", evening);
    for (var vote = 0; vote < 9; vote++) Same(false, rotation.Next(maps, "map_1", evening.AddMinutes(16 * vote), random).Contains(7), $"offered in vote {vote}");
    Same(true, rotation.Next(maps, "map_1", evening.AddDays(7), random).Contains(7), "offered the week after");
});

Test("the evening is twelve hours, and a clock set back does not keep a map out", () =>
{
    var rotation = new MapRotation();
    rotation.MarkPlayed("map_0", evening);
    var two = Maps(12);
    Same(false, rotation.Next(two, "map_1", evening.AddHours(11.9), new Random(1)).Contains(0), "before");
    Same(true, rotation.Next(two, "map_1", evening.AddHours(12), new Random(1)).Contains(0), "after");
    rotation.MarkPlayed("map_0", evening.AddYears(1));
    Same(true, rotation.Next(Maps(11), "map_1", evening, new Random(1)).Contains(0), "played in the future");
});

Test("with too few maps left, the ones played the longest ago come back, never the one being played", () =>
{
    var (rotation, maps) = (new MapRotation(), Maps(12));
    for (var i = 0; i < 12; i++) rotation.MarkPlayed($"map_{i}", evening.AddMinutes(i));
    var chosen = rotation.Next(maps, "map_0", evening.AddMinutes(20), new Random(1));
    Same("1,2,3,4,5,6,7,8,9,10", string.Join(",", chosen), "maps");
    Same(4, new MapRotation().Next(Maps(5), "map_0", evening, new Random(1)).Count, "of five maps");
    Same(0, new MapRotation().Next(Maps(1), "map_0", evening, new Random(1)).Count, "of the one being played");
});

Test("a map new to the list has its turn as the others do, and one that is gone is forgotten", () =>
{
    var (rotation, random) = (new MapRotation(), new Random(3));
    for (var vote = 0; vote < 36; vote++) rotation.Next(Maps(72), "elsewhere", evening, random);
    var votes = Enumerable.Range(0, 16).Select(_ => rotation.Next(Maps(73), "elsewhere", evening, random).Contains(72)).ToList();
    Same(true, votes[0], "the new map in the first vote");
    Same(true, votes.Count(v => v) is 2 or 3, $"{votes.Count(v => v)} of sixteen votes with the new map, two or three");
    rotation.Next(Maps(72), "elsewhere", evening, random);
    Same(false, rotation.Queue.Contains("map_72"), "still there");
    Same(72, rotation.Queue.Count, "maps in the queue");
});

Test("what is saved is found again, and a spoilt file starts anew", () =>
{
    var file = Path.Combine(Path.GetTempPath(), Path.GetRandomFileName(), "rotation.json");
    var rotation = new MapRotation();
    rotation.MarkPlayed("map_3", evening);
    rotation.Next(Maps(72), "map_3", evening, new Random(1));
    rotation.Save(file);
    rotation.Save(file);
    var again = MapRotation.Load(file);
    Same(JsonSerializer.Serialize(rotation), JsonSerializer.Serialize(again), "read again");
    Same(evening, again.Played["map_3"], "the time");
    foreach (var spoilt in new[] { "{ \"queue\": ", "", "null", "[]", "{ \"queue\": null }", "{ \"played\": null }", "{ \"offered\": { \"map_1\": 3 } }", "{ \"queue\": [\"map_1\", \"map_1\", null] }" })
    {
        File.WriteAllText(file, spoilt);
        Same(10, MapRotation.Load(file).Next(Maps(72), "map_3", evening, new Random(1)).Distinct().Count(), $"maps after '{spoilt}'");
    }
    Same(0, MapRotation.Load(file + ".not").Queue.Count, "of no file");
});

Test("the list written by the maps tool is read, its names as the group takes them", () =>
{
    var maps = JsonSerializer.Deserialize<List<VoteMap>>(File.ReadAllText(args.Length > 0 ? args[0] : "../IxigoPlugin/maps.json"))!;
    Same(true, maps.Count > 50, $"{maps.Count} maps, more than 50");
    Same(maps.Count, maps.Select(m => m.Tile.ToLowerInvariant()).Distinct().Count(), "different names");
    Same(maps.Count, maps.Select(m => m.Map).Distinct().Count(), "different maps");
    Same(new VoteMap("cs_museum", "cs_museum_d", "3276538015"), maps.Single(m => m.Map == "cs_museum_d"), "Museum");
    Same(new VoteMap("cs_rush", "cs_rush_d", "3077752384"), maps.Single(m => m.Tile == "cs_rush"), "Rush, by the name the server gives it");
    Same(null, maps.Single(m => m.Map == "de_dust2").WorkshopId, "Dust II's item");
});

Console.WriteLine(failed == 0 ? "all passed" : $"{failed} failed");
return failed == 0 ? 0 : 1;
