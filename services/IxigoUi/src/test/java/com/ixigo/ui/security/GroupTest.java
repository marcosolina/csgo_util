package com.ixigo.ui.security;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.junit.jupiter.api.Test;

class GroupTest {
	private Instant now = Instant.parse("2026-12-30T20:00:00Z");
	private Map<String, String> links = Map.of("1", "One");
	private boolean isDown;
	private int times;
	private final Group group = new Group(() -> {
		times++;
		if (isDown) {
			throw new IllegalStateException("off");
		}
		return links;
	}, Set.of("9"), new Clock() {
		@Override
		public ZoneId getZone() {
			return ZoneOffset.UTC;
		}

		@Override
		public Clock withZone(ZoneId zone) {
			return this;
		}

		@Override
		public Instant instant() {
			return now;
		}
	});

	private void later(long seconds) {
		now = now.plusSeconds(seconds);
	}

	@Test
	void whoIsLinkedIsInIt() {
		assertEquals(Optional.of(true), group.has("1"));
		assertEquals(Optional.of(false), group.has("2"));
		assertEquals(Optional.of("One"), group.nameOf("1"));
		assertEquals(Optional.empty(), group.nameOf("2"));
		assertEquals(1, times, "asked once");
	}

	@Test
	void aLinkMadeOrTakenAwayHoldsAfterFiveMinutes() {
		group.has("1");
		links = Map.of("2", "Two");
		later(299);
		assertEquals(Optional.of(true), group.has("1"));
		later(1);
		assertEquals(Optional.of(false), group.has("1"));
		assertEquals(Optional.of(true), group.has("2"));
	}

	@Test
	void theLastListHoldsADayWhileTheBotIsDown() {
		group.has("1");
		isDown = true;
		later(600);
		assertEquals(Optional.of(true), group.has("1"));
		assertEquals(Optional.of(false), group.has("2"));
		later(24 * 3600);
		assertEquals(Optional.empty(), group.has("1"), "nobody can say any more");
	}

	@Test
	void aBotThatIsDownIsNotAskedAtEveryCall() {
		isDown = true;
		assertEquals(Optional.empty(), group.has("1"));
		group.has("1");
		later(19);
		group.has("1");
		assertEquals(1, times);
		isDown = false;
		later(1);
		assertEquals(Optional.of(true), group.has("1"));
	}

	@Test
	void someAreAlwaysInIt() {
		isDown = true;
		assertEquals(Optional.of(true), group.has("9"));
	}

	@Test
	void anAnswerWithoutAListIsNotAnEmptyGroup() {
		links = null;
		assertEquals(Optional.empty(), group.has("1"));
	}
}
