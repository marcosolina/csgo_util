package com.ixigo.library.security;

import java.util.Locale;

/** What a service does with a call that is not signed and asks for a route that is not open */
public enum SecurityMode {
	/** Nothing: for a service started alone on a developer's PC */
	OFF,
	/** Lets it through and writes in the log that it would have been refused */
	WATCH,
	/** Refuses it with 401 */
	REFUSE;

	public static SecurityMode of(String text) {
		try {
			return valueOf(text.trim().toUpperCase(Locale.ROOT));
		} catch (IllegalArgumentException e) {
			// Not the value itself: somebody may have put a key in the wrong setting
			throw new IllegalArgumentException("ixigo.security.mode (IXIGO_SECURITY_MODE) is neither off, watch nor refuse");
		}
	}
}
