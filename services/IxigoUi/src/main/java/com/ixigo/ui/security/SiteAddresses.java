package com.ixigo.ui.security;

import java.net.URI;
import java.util.List;
import java.util.Objects;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Where people open the site, from the settings (IXIGO_SITE_ADDRESSES): Steam sends them back to one of these, and takes
 * them for signed in there and nowhere else. Never taken from the request alone: who makes a request writes its Host.
 */
public class SiteAddresses {
	private final List<URI> all;

	/** @param addresses with the context path, such as https://marco.selfip.net/ixigoui, separated by commas; the first is the main one */
	public SiteAddresses(String addresses) {
		this.all = Stream.of(addresses.split(",")).map(a -> a.trim().replaceAll("/+$", "")).filter(a -> !a.isEmpty()).map(URI::create).collect(Collectors.toList());
		if (all.isEmpty() || all.stream().anyMatch(a -> a.getHost() == null || !List.of("http", "https").contains(a.getScheme()))) {
			throw new IllegalArgumentException("ixigo.site.addresses (IXIGO_SITE_ADDRESSES) must name the site's addresses, such as https://example.org/ixigoui");
		}
	}

	/** The one with this Host header, or the main one */
	public String forHost(String host) {
		return all.stream().filter(a -> Objects.equals(a.getAuthority(), host)).findFirst().orElse(all.get(0)).toString();
	}

	/** Whether an address begins with one of ours */
	public boolean has(String url) {
		return url != null && all.stream().anyMatch(a -> url.startsWith(a + "/"));
	}

	/** Whether a page at this Origin is ours */
	public boolean isOrigin(String origin) {
		return all.stream().anyMatch(a -> (a.getScheme() + "://" + a.getAuthority()).equalsIgnoreCase(origin));
	}

	/** The address's scheme and host, before which a path goes */
	public static String originOf(String address) {
		URI uri = URI.create(address);
		return uri.getScheme() + "://" + uri.getAuthority();
	}
}
