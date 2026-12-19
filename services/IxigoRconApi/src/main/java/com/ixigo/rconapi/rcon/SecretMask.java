package com.ixigo.rconapi.rcon;

import java.util.regex.Pattern;

/**
 * Masks the passwords in a game server's answer before it leaves rcon-api (iteration 11, round 3 of its evaluation):
 * the route is open to whoever reaches the UI (IX-085), and CS2 prints a cvar's value on request, `cvarlist` among
 * others, so `rcon_password` (the password rcon-api logs in with) and `sv_password` (the players' join password) came
 * back in clear. Two layers: rcon-api's own RCON password wherever it appears, whatever printed it; and the value of
 * every cvar whose name holds "password", in the forms CS2 prints a cvar: `name : value : flags : text` (cvarlist),
 * `name = value` and `"name" = "value"` (a query, help), and a table's row `name  value  default  flags  text` (find).
 */
public final class SecretMask {
	public static final String MASK = "********";

	// the cvar's name and separator, then its value up to a closing quote, the next " : " or the end of the line
	private static final Pattern PASSWORD_CVAR = Pattern.compile(
			"(\\b\\w*password\\w*\"?[ \\t]*[:=][ \\t]*\"?)([^\"\\r\\n]*?)(?=\"|[ \\t]+:[ \\t]|[ \\t]*\\r?$)",
			Pattern.CASE_INSENSITIVE | Pattern.MULTILINE);

	// a table's row (find): the cvar's name first, then its value up to the next gap of two spaces or the line's end
	private static final Pattern PASSWORD_ROW = Pattern.compile(
			"^([ \\t]*\\w*password\\w*[ \\t]+)(?![:=\\s])(\\S(?:.*?\\S)?)(?=[ \\t]{2,}|[ \\t]*\\r?$)",
			Pattern.CASE_INSENSITIVE | Pattern.MULTILINE);

	private SecretMask() {
	}

	public static String mask(String answer, String rconPassword) {
		if (answer == null) {
			return null;
		}
		String masked = rconPassword == null || rconPassword.isEmpty() ? answer : answer.replace(rconPassword, MASK);
		masked = PASSWORD_CVAR.matcher(masked).replaceAll("$1" + MASK);
		return PASSWORD_ROW.matcher(masked).replaceAll("$1" + MASK);
	}
}
