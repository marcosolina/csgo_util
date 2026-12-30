package com.ixigo.library.security;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.net.URI;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import org.junit.jupiter.api.Test;

class ServiceSignatureTest {
	private static final String HOME = "home-key-for-the-tests-0123456789abcdef";
	private static final String CLOUD = "cloud-key-for-the-tests-0123456789abcde";
	private static final Instant NOW = Instant.ofEpochSecond(1_800_000_000L);

	private static ServiceSignature at(String keys, long secondsLater) {
		return new ServiceSignature(keys, Clock.fixed(NOW.plusSeconds(secondsLater), ZoneOffset.UTC));
	}

	@Test
	void whatOneSignsAnotherWithTheSameKeyTakes() {
		assertTrue(at(HOME, 0).isOurs(at(HOME, 0).sign()));
	}

	/** Computed with openssl, as the scripts do: printf 'ixigo-service:1800000000' | openssl dgst -sha256 -hmac "$KEY" */
	@Test
	void theSignatureIsTheOneTheScriptsMake() {
		assertEquals("1800000000.bc74621991f55963804645ad72c7599bb69c0b76e447c9c74e25ef9dfa2b774e", at(HOME, 0).sign());
	}

	@Test
	void itHoldsForFiveMinutesEitherWay() {
		String signed = at(HOME, 0).sign();
		assertTrue(at(HOME, 300).isOurs(signed));
		assertFalse(at(HOME, 301).isOurs(signed));
		assertTrue(at(HOME, -300).isOurs(signed));
		assertFalse(at(HOME, -301).isOurs(signed));
	}

	@Test
	void anotherKeyIsNotTaken() {
		assertFalse(at(HOME, 0).isOurs(at(CLOUD, 0).sign()));
	}

	/** The game server in the cloud has its own key alone; the services at home have both */
	@Test
	void homeAndCloudUnderstandEachOther() {
		assertTrue(at(CLOUD, 0).isOurs(at(HOME + "," + CLOUD, 0).sign()));
		assertTrue(at(HOME + ", " + CLOUD, 0).isOurs(at(CLOUD, 0).sign()));
	}

	@Test
	void anotherTimeUnderTheSameSignatureIsNotTaken() {
		String signed = at(HOME, -1000).sign();
		assertFalse(at(HOME, 0).isOurs(NOW.getEpochSecond() + signed.substring(signed.indexOf('.'))));
	}

	@Test
	void whatIsNoSignatureIsRefusedWithoutFailing() {
		long now = NOW.getEpochSecond();
		String good = at(HOME, 0).sign();
		for (String bad : new String[] { null, "", ".", "a.b", String.valueOf(now), now + ".", now + "..", "-" + good, good.toUpperCase(), " " + good, "99999999999999999999.aa", good.substring(0, good.length() - 1), now + ".aa".repeat(9), "+" + good }) {
			assertFalse(at(HOME, 0).isOurs(bad), String.valueOf(bad));
		}
	}

	@Test
	void withoutAKeyNobodyIsOurs() {
		ServiceSignature none = at("", 0);
		assertFalse(none.hasKeys());
		assertFalse(none.isOurs(none.sign()));
		assertFalse(at(null, 0).isOurs(at(HOME, 0).sign()));
		assertThrows(IllegalStateException.class, () -> none.keyFor("session"));
	}

	@Test
	void aKeyThatCouldBeGuessedStopsTheService() {
		String message = assertThrows(IllegalArgumentException.class, () -> at("too-short", 0)).getMessage();
		assertFalse(message.contains("too-short"), "the key is not in the message");
	}

	@Test
	void aKeyForAnotherUseIsNotTheKey() {
		assertArrayEquals(at(HOME, 0).keyFor("session"), at(HOME, 99).keyFor("session"));
		assertFalse(java.util.Arrays.equals(at(HOME, 0).keyFor("session"), at(HOME, 0).keyFor("other")));
	}

	@Test
	void onlyOurOwnHostsAreOurs() {
		OwnAddresses ours = new OwnAddresses("http://192.168.1.24:8763/ixigoproxy", "https://site.example/ixigoproxy", "", null, "no address");
		assertTrue(ours.has(URI.create("http://192.168.1.24:8763/ixigoproxy/a/b?c=d")));
		assertTrue(ours.has("https://SITE.example:443/x"));
		for (String other : new String[] { "http://192.168.1.24:8764/", "http://192.168.1.24/", "http://site.example/", "https://api.telegram.org/bot", "http://192.168.1.24:8763@other.example/", "http://x@192.168.1.24:8763/", "http://192.168.1.24.example:8763/", "ftp://192.168.1.24:8763/", "file:///etc/passwd", "//192.168.1.24:8763/", "", "http://" }) {
			assertFalse(ours.has(other), other);
		}
	}
}
