package com.ixigo.demmanager.realmaps;

import java.util.Arrays;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * A map by its name and, when it comes from the Steam Workshop, its item: "de_nuke", "de_lake@3219506727"
 *
 * @author marco
 *
 */
public final class RealMapName {
	/** Nothing that can leave the maps' folder */
	private static final Pattern NAME = Pattern.compile("([A-Za-z0-9][A-Za-z0-9_-]{0,63})(?:@(\\d{1,20}))?");

	/** The Workshop items our server gives the players beside the map's own: the pack of the Quake sounds (ixi_go, docker/quake-sounds) */
	private static final Set<String> NOT_MAPS = Set.of("3461824328");

	private final String map;
	private final String workshopId;

	private RealMapName(String map, String workshopId) {
		this.map = map;
		this.workshopId = workshopId;
	}

	public static Optional<RealMapName> of(String name) {
		Matcher matcher = NAME.matcher(name == null ? "" : name);
		return matcher.matches() ? Optional.of(new RealMapName(matcher.group(1), matcher.group(2))) : Optional.empty();
	}

	/**
	 * Of what a demo's header says: its map, and its addons, the map's own item first when it has one. They can name an item
	 * that is not the map's; the ones known not to be a map are passed over.
	 */
	public static Optional<RealMapName> ofDemo(String map, String addons) {
		String first = Arrays.stream((addons == null ? "" : addons).split(",")).map(String::trim).filter(a -> !NOT_MAPS.contains(a)).findFirst().orElse("");
		return first.matches("\\d{1,20}") ? of(map + "@" + first) : of(map);
	}

	public String getMap() {
		return map;
	}

	/** Null for the game's own maps */
	public String getWorkshopId() {
		return workshopId;
	}

	/** The same map without its Workshop item */
	public RealMapName official() {
		return new RealMapName(map, null);
	}

	@Override
	public String toString() {
		return workshopId == null ? map : map + "@" + workshopId;
	}

	@Override
	public boolean equals(Object other) {
		return other instanceof RealMapName && toString().equals(other.toString());
	}

	@Override
	public int hashCode() {
		return toString().hashCode();
	}
}
