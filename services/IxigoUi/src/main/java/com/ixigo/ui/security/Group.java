package com.ixigo.ui.security;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Supplier;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Our group: who is on our Discord server and linked to a Steam account on the bot's page. Asked again after five
 * minutes, so linking somebody lets them in and taking the link away shuts them out. While the bot does not answer, its
 * last list holds for a day.
 */
public class Group {
	private static final Logger LOGGER = LoggerFactory.getLogger(Group.class);
	private static final Duration FRESH_FOR = Duration.ofMinutes(5);
	private static final Duration HOLDS_FOR = Duration.ofDays(1);
	private static final Duration ASK_AGAIN_AFTER = Duration.ofSeconds(20);

	private final Supplier<Map<String, String>> bot;
	private final Set<String> always;
	private final Clock clock;

	private Map<String, String> names;
	private Instant askedWell;
	private Instant asked;

	/**
	 * @param bot    asks the bot for the Steam IDs with their names; throws, or gives null, when it does not answer
	 * @param always Steam IDs that are in it whatever the bot says, so that its page cannot shut everybody out
	 */
	public Group(Supplier<Map<String, String>> bot, Set<String> always, Clock clock) {
		this.bot = bot;
		this.always = always;
		this.clock = clock;
	}

	/** Whether this Steam account is in the group; empty when nobody can say */
	public Optional<Boolean> has(String steamId) {
		if (always.contains(steamId)) {
			return Optional.of(true);
		}
		return list().map(all -> all.containsKey(steamId));
	}

	public Optional<String> nameOf(String steamId) {
		return list().map(all -> all.get(steamId)).filter(name -> !name.isBlank());
	}

	/** Forgets the list, as after somebody has changed the links */
	public synchronized void askAgain() {
		asked = null;
	}

	private synchronized Optional<Map<String, String>> list() {
		Instant now = clock.instant();
		boolean isFresh = asked != null && asked.equals(askedWell) && now.isBefore(asked.plus(FRESH_FOR));
		boolean isTooSoon = asked != null && now.isBefore(asked.plus(ASK_AGAIN_AFTER));
		if (!isFresh && !isTooSoon) {
			asked = now;
			try {
				Map<String, String> said = bot.get();
				if (said != null) {
					names = said;
					askedWell = now;
				}
			} catch (RuntimeException e) {
				LOGGER.warn("The Discord bot does not say who is in the group: {}", e.getMessage());
			}
		}
		return askedWell != null && now.isBefore(askedWell.plus(HOLDS_FOR)) ? Optional.of(names) : Optional.empty();
	}
}
