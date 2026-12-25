package com.ixigo.demmanager.realmaps;

import java.util.Optional;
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

	/** Of what a demo's header says: its map, and its addons, which can name an item that is not the map's */
	public static Optional<RealMapName> ofDemo(String map, String addons) {
		String first = addons == null ? "" : addons.split(",")[0].trim();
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
