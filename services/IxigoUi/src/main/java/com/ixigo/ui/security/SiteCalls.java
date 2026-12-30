package com.ixigo.ui.security;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.springframework.http.HttpMethod;

/**
 * Everything the site passes on to our services for a browser: what is not here is not there. The host signs what it
 * passes on, so this list is what the internet can do with IxiGo.
 */
public class SiteCalls {
	public enum Access {
		/** For anybody */
		OPEN,
		/** For who is signed in and in the group */
		GROUP
	}

	/** What was found for a call: who may make it, or, with no access, the methods the address does have (none: no such address) */
	public static final class Answer {
		private final Access access;
		private final Set<HttpMethod> methods;

		private Answer(Access access, Set<HttpMethod> methods) {
			this.access = access;
			this.methods = methods;
		}

		public Access getAccess() {
			return access;
		}

		public Set<HttpMethod> getMethods() {
			return methods;
		}
	}

	private static final class Call {
		private final HttpMethod method;
		private final Pattern path;
		private final Access access;

		private Call(HttpMethod method, String path, Access access) {
			this.method = method;
			this.path = Pattern.compile(path);
			this.access = access;
		}
	}

	/** One part of an address: a name of a demo, of a map, of a table */
	private static final String NAME = "/[A-Za-z0-9][A-Za-z0-9@._-]*";
	private static final String DEM_MANAGER = "/ixigo-dem-manager/demmanager";
	private static final String PLAYERS_MANAGER = "/ixigo-players-manager/playersmanager";
	private static final String DISCORD_BOT = "/ixigo-discord-bot/discordbot";
	private static final String RCON = "/ixigo-rcon-api/rcon/cmd";
	/** Sets the teams on the CS2 server */
	private static final String MOVE = "ixigo_move";

	// @formatter:off
	private static final List<Call> CALLS = List.of(
		// The statistics, the demos and their replays
		new Call(HttpMethod.GET, DEM_MANAGER + "/charts/view" + NAME, Access.OPEN),
		new Call(HttpMethod.GET, DEM_MANAGER + "/demdata/users", Access.OPEN),
		new Call(HttpMethod.GET, DEM_MANAGER + "/files", Access.OPEN),
		new Call(HttpMethod.GET, DEM_MANAGER + "/files" + NAME, Access.OPEN),
		new Call(HttpMethod.GET, DEM_MANAGER + "/replays" + NAME, Access.OPEN),
		new Call(HttpMethod.GET, DEM_MANAGER + "/real-maps" + NAME, Access.OPEN),
		new Call(HttpMethod.GET, DEM_MANAGER + "/real-maps" + NAME + NAME, Access.OPEN),
		// The Teams page works teams out, and changes nothing
		new Call(HttpMethod.GET, PLAYERS_MANAGER + "/teams", Access.OPEN),
		new Call(HttpMethod.GET, PLAYERS_MANAGER + "/teams/scorestype", Access.OPEN),
		// The CS2 server's commands ask for their own password; the one that sets the teams for the group too (below)
		new Call(HttpMethod.POST, RCON, Access.OPEN),
		// The Discord bot's page: its settings and who is who
		new Call(HttpMethod.GET, DISCORD_BOT + "/config", Access.GROUP),
		new Call(HttpMethod.GET, DISCORD_BOT + "/config" + NAME, Access.GROUP),
		new Call(HttpMethod.PUT, DISCORD_BOT + "/config", Access.GROUP),
		new Call(HttpMethod.GET, DISCORD_BOT + "/users/mapping", Access.GROUP),
		new Call(HttpMethod.PUT, DISCORD_BOT + "/users/mapping", Access.GROUP),
		new Call(HttpMethod.GET, DISCORD_BOT + "/users/discord", Access.GROUP),
		new Call(HttpMethod.POST, DISCORD_BOT + "/users/makeTeamsWithUsersInVoiceChannelAndMove", Access.GROUP),
		new Call(HttpMethod.POST, DISCORD_BOT + "/users/moveToGeneralVoiceChannel", Access.GROUP),
		new Call(HttpMethod.POST, "/ixigo-event-dispatcher/eventsdispatcher/event", Access.GROUP)
	);
	// @formatter:on

	/** @param path the address after /services, as the browser sent it: still encoded */
	public Answer of(HttpMethod method, String path, Object body) {
		String plain = plain(path);
		List<Call> there = CALLS.stream().filter(c -> plain != null && c.path.matcher(plain).matches()).collect(Collectors.toList());
		for (Call call : there) {
			if (call.method == method) {
				boolean setsTheTeams = call.path.pattern().equals(RCON) && commandOf(body).contains(MOVE);
				return new Answer(setsTheTeams ? Access.GROUP : call.access, Set.of());
			}
		}
		return new Answer(null, there.stream().map(c -> c.method).collect(Collectors.toSet()));
	}

	/**
	 * The address as the gateway will read it, or null for one that two programs could read differently: with a second
	 * encoding, a way up, an empty part or a ;parameter. The names here need none of them.
	 */
	private static String plain(String path) {
		if (path == null) {
			return null;
		}
		String decoded;
		try {
			decoded = URLDecoder.decode(path.replace("+", "%2B"), StandardCharsets.UTF_8);
		} catch (IllegalArgumentException e) {
			return null;
		}
		return decoded.contains("..") || decoded.contains("//") || !decoded.matches("[A-Za-z0-9@._/-]+") ? null : decoded;
	}

	private static String commandOf(Object body) {
		Object command = body instanceof Map ? ((Map<?, ?>) body).get("rcon_command") : null;
		return command == null ? "" : command.toString().toLowerCase(Locale.ROOT);
	}
}
