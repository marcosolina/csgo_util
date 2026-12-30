package com.ixigo.library.security;

import java.net.URI;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * The hosts, with their ports, that are ours: calls to them are signed, and calls to anybody else (Telegram, the dynamic
 * DNS) never are.
 */
public class OwnAddresses {
	private final Set<String> hosts;

	/** @param urls addresses on those hosts; what is empty or no address is left out */
	public OwnAddresses(String... urls) {
		this.hosts = Stream.of(urls).filter(Objects::nonNull).map(String::trim).filter(u -> !u.isEmpty()).map(OwnAddresses::hostOf).filter(Objects::nonNull).collect(Collectors.toSet());
	}

	public boolean has(URI uri) {
		String host = hostOf(uri);
		return host != null && hosts.contains(host);
	}

	/** Whether the text is an http address on one of our hosts */
	public boolean has(String url) {
		String host = hostOf(url);
		return host != null && hosts.contains(host);
	}

	private static String hostOf(String url) {
		try {
			return hostOf(URI.create(url));
		} catch (IllegalArgumentException e) {
			return null;
		}
	}

	private static String hostOf(URI uri) {
		boolean isHttps = "https".equalsIgnoreCase(uri.getScheme());
		// A name before the host (http://ours@theirs/) is a way to look like us
		if (uri.getHost() == null || uri.getRawUserInfo() != null || !(isHttps || "http".equalsIgnoreCase(uri.getScheme()))) {
			return null;
		}
		int port = uri.getPort() >= 0 ? uri.getPort() : isHttps ? 443 : 80;
		return uri.getHost().toLowerCase(java.util.Locale.ROOT) + ":" + port;
	}
}
