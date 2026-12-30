package com.ixigo.demmanager.misc;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.util.regex.Pattern;

/**
 * The names our demos have, such as auto-20261221-1932-de_assembly-Counter-Strike_2.dem: the second part is the night,
 * whose folder the file is in, the third the time, with seconds in CSGO's (201522). A name that comes from outside is checked before it becomes a path, so that it cannot
 * lead out of that folder.
 */
public final class DemFileNames {
	private static final Pattern NAME = Pattern.compile("[A-Za-z0-9][A-Za-z0-9._-]*\\.dem");
	private static final Pattern TIME = Pattern.compile("([01][0-9]|2[0-3])[0-5][0-9]([0-5][0-9])?");
	private static final int LONGEST = 200;
	private static final DateTimeFormatter NIGHT = DateTimeFormatter.ofPattern("uuuuMMdd").withResolverStyle(ResolverStyle.STRICT);

	private DemFileNames() {
	}

	/** Whether it is a file's name and nothing else: no folder, no way up */
	public static boolean isPlain(String name) {
		return name != null && name.length() <= LONGEST && NAME.matcher(name).matches() && !name.contains("..");
	}

	/**
	 * Whether a demo may come in under it: of a night, and with a time that is on the clock, which the match's date is read
	 * from. One that is there already under another name is still given, and taken off the queue.
	 */
	public static boolean isADemos(String name) {
		return isOfANight(name) && TIME.matcher(name.split("-")[2]).matches();
	}

	/** Whether it leads to a file in a night's folder: plain, with a night that is in the calendar */
	public static boolean isOfANight(String name) {
		if (!isPlain(name)) {
			return false;
		}
		String[] parts = name.split("-");
		if (parts.length < 3 || !parts[1].matches("[0-9]{8}")) {
			return false;
		}
		try {
			LocalDate.parse(parts[1], NIGHT);
			return true;
		} catch (DateTimeParseException e) {
			return false;
		}
	}
}
