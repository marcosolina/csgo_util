package com.ixigo.rconapi.rcon;

import java.util.regex.Pattern;

/**
 * Masks the IPv4 addresses in a game server's answer before it leaves rcon-api (Marco's choice of 2026-12-18): the route
 * is open to whoever reaches the UI or the public gateway (IX-085), and `status` lists every player's address and the
 * server's public one. Every run of four numbers joined by dots is masked, whatever surrounds it (glued to a word,
 * after or before other dotted numbers, followed by a slash, a dot or a port, zero padded): masking a number that is no
 * address costs nothing, leaving an address readable does. Ports stay ("x.x.x.x:27005"). The one exception is a number
 * right after the word "version" (the whole word), as in CS2's "version  : 1.42.0.2/14202" and "Exe version 1.42.0.2".
 */
public final class AddressMask {
	public static final String MASK = "x.x.x.x";

	private static final String GROUP = "\\d+";
	// four whole numbers (never the end of a longer one), not right after the word "version"
	private static final Pattern IPV4 = Pattern.compile(
			"(?<!\\d)(?<!\\bversion[\\s:]{1,6})" + GROUP + "(?:\\." + GROUP + "){3}",
			Pattern.CASE_INSENSITIVE);

	private AddressMask() {
	}

	public static String mask(String answer) {
		return answer == null ? null : IPV4.matcher(answer).replaceAll(MASK);
	}
}
