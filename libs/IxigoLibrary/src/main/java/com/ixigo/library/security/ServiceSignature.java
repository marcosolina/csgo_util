package com.ixigo.library.security;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * How our programs recognise each other: each call carries the time and a signature of it made with a key that only they
 * have, never the key. It holds for five minutes, so one that is read on its way is worth little.
 *
 * <pre>
 * X-Ixigo-Signature: {seconds since 1970}.{HMAC-SHA256 of "ixigo-service:{those seconds}", in hex}[.{the same with another key}]
 * </pre>
 *
 * A program with several keys signs with each of them, and one that is called accepts any of its own: the services at home
 * have a key of theirs and the one of the game server in the cloud, which has only its own. The same is written in
 * TypeScript in parsers/MapBuilderCS2 (src/serviceSignature.ts) and in the scripts that call us: change them together.
 */
public class ServiceSignature {
	public static final String HEADER = "X-Ixigo-Signature";
	/** How far the caller's clock may be from ours */
	public static final Duration HOLDS_FOR = Duration.ofMinutes(5);
	/** A key that somebody could guess is no key */
	public static final int SHORTEST_KEY = 32;
	private static final int MOST_SIGNATURES = 8;
	private static final String ALGORITHM = "HmacSHA256";

	private final List<byte[]> keys;
	private final Clock clock;

	/** @param keys the keys, separated by commas; empty when there is none */
	public ServiceSignature(String keys, Clock clock) {
		List<String> all = keys == null ? Collections.emptyList() : Stream.of(keys.split(",")).map(String::trim).filter(k -> !k.isEmpty()).collect(Collectors.toList());
		if (all.stream().anyMatch(k -> k.length() < SHORTEST_KEY)) {
			throw new IllegalArgumentException("ixigo.security.keys (IXIGO_SECURITY_KEYS) has a key of fewer than " + SHORTEST_KEY + " characters");
		}
		this.keys = all.stream().map(k -> k.getBytes(StandardCharsets.UTF_8)).collect(Collectors.toList());
		this.clock = clock;
	}

	public boolean hasKeys() {
		return !keys.isEmpty();
	}

	/** The header's value for a call made now */
	public String sign() {
		long now = clock.instant().getEpochSecond();
		return now + keys.stream().map(key -> "." + signatureOf(key, now)).collect(Collectors.joining());
	}

	/** Whether the header's value was made with one of our keys, just now */
	public boolean isOurs(String value) {
		if (value == null || keys.isEmpty()) {
			return false;
		}
		String[] parts = value.split("\\.", -1);
		if (parts.length < 2 || parts.length > MOST_SIGNATURES + 1 || !parts[0].matches("[0-9]{1,12}")) {
			return false;
		}
		long at = Long.parseLong(parts[0]);
		if (Math.abs(clock.instant().getEpochSecond() - at) > HOLDS_FOR.getSeconds()) {
			return false;
		}
		List<byte[]> expected = new ArrayList<>();
		keys.forEach(key -> expected.add(signatureOf(key, at).getBytes(StandardCharsets.UTF_8)));
		boolean isOurs = false;
		for (int i = 1; i < parts.length; i++) {
			byte[] given = parts[i].getBytes(StandardCharsets.UTF_8);
			for (byte[] one : expected) {
				// Always all of them, each in the same time whatever it holds
				isOurs |= MessageDigest.isEqual(one, given);
			}
		}
		return isOurs;
	}

	/** A key for another use, which says nothing about ours: the site signs its visitors' sessions with one */
	public byte[] keyFor(String use) {
		if (keys.isEmpty()) {
			throw new IllegalStateException("There is no key: set ixigo.security.keys (IXIGO_SECURITY_KEYS)");
		}
		return hmac(keys.get(0), "ixigo-" + use);
	}

	private static String signatureOf(byte[] key, long at) {
		StringBuilder hex = new StringBuilder();
		for (byte b : hmac(key, "ixigo-service:" + at)) {
			hex.append(String.format("%02x", b));
		}
		return hex.toString();
	}

	private static byte[] hmac(byte[] key, String text) {
		try {
			Mac mac = Mac.getInstance(ALGORITHM);
			mac.init(new SecretKeySpec(key, ALGORITHM));
			return mac.doFinal(text.getBytes(StandardCharsets.UTF_8));
		} catch (GeneralSecurityException e) {
			throw new IllegalStateException(ALGORITHM + " is not there", e);
		}
	}
}
