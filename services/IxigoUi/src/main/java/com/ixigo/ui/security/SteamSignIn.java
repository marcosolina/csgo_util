package com.ixigo.ui.security;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * "Sign in through Steam" (OpenID 2.0, https://steamcommunity.com/dev): the browser goes to Steam's own page and comes
 * back with a statement of whose account it is, which we ask Steam to confirm. We never see a password, and Steam tells
 * nothing but the Steam ID.
 */
public class SteamSignIn {
	private static final Logger LOGGER = LoggerFactory.getLogger(SteamSignIn.class);
	public static final String STEAM = "https://steamcommunity.com/openid/login";
	private static final String SPEC = "http://specs.openid.net/auth/2.0";
	private static final Pattern ACCOUNT = Pattern.compile("https?://steamcommunity\\.com/openid/id/(7656[0-9]{13})");
	/** What Steam must have put its signature on, or it could have been changed on the way */
	private static final List<String> SIGNED = List.of("op_endpoint", "claimed_id", "identity", "return_to", "response_nonce", "assoc_handle");

	private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).followRedirects(HttpClient.Redirect.NEVER).build();
	/** Where Steam is asked: always Steam itself but in the tests */
	private final String steam;

	public SteamSignIn() {
		this(STEAM);
	}

	SteamSignIn(String steam) {
		this.steam = steam;
	}

	/** Where to send the browser. Steam shows the realm to the person, and only sends them back under it */
	public String addressFor(String realm, String returnTo) {
		Map<String, String> asked = new LinkedHashMap<>();
		asked.put("openid.ns", SPEC);
		asked.put("openid.mode", "checkid_setup");
		asked.put("openid.return_to", returnTo);
		asked.put("openid.realm", realm);
		asked.put("openid.identity", SPEC + "/identifier_select");
		asked.put("openid.claimed_id", SPEC + "/identifier_select");
		return STEAM + "?" + form(asked);
	}

	/**
	 * The Steam ID of who came back, once Steam has confirmed it.
	 *
	 * @param answer   what the browser came back with
	 * @param returnTo the address we sent Steam: a statement made for another site is not one for us
	 */
	public Optional<String> accountOf(Map<String, String> answer, String returnTo) throws IOException, InterruptedException {
		Matcher account = ACCOUNT.matcher(answer.getOrDefault("openid.claimed_id", ""));
		List<String> signed = Arrays.asList(answer.getOrDefault("openid.signed", "").split(","));
		// @formatter:off
		boolean isForUs = SPEC.equals(answer.get("openid.ns"))
				&& "id_res".equals(answer.get("openid.mode"))
				&& STEAM.equals(answer.get("openid.op_endpoint"))
				&& returnTo.equals(answer.get("openid.return_to"))
				&& account.matches()
				&& answer.get("openid.claimed_id").equals(answer.get("openid.identity"))
				&& signed.containsAll(SIGNED);
		// @formatter:on
		if (!isForUs) {
			LOGGER.warn("Somebody came back from Steam with a statement that is not one for us (mode {})", "id_res".equals(answer.get("openid.mode")) ? "id_res" : "another");
			return Optional.empty();
		}
		Map<String, String> question = answer.entrySet().stream().filter(e -> e.getKey().startsWith("openid.")).collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue, (a, b) -> a, LinkedHashMap::new));
		question.put("openid.mode", "check_authentication");
		// Steam says yes once: a statement that was used is not taken again
		HttpResponse<String> said = http.send(HttpRequest.newBuilder(URI.create(steam)).timeout(Duration.ofSeconds(15)).header("Content-Type", "application/x-www-form-urlencoded")
				.POST(HttpRequest.BodyPublishers.ofString(form(question))).build(), HttpResponse.BodyHandlers.ofString());
		if (said.statusCode() != 200) {
			throw new IOException("Steam answered " + said.statusCode());
		}
		boolean isValid = said.body().lines().map(String::trim).anyMatch("is_valid:true"::equals);
		if (!isValid) {
			LOGGER.warn("Steam did not confirm a sign in");
		}
		return isValid ? Optional.of(account.group(1)) : Optional.empty();
	}

	private static String form(Map<String, String> values) {
		return values.entrySet().stream().map(e -> URLEncoder.encode(e.getKey(), StandardCharsets.UTF_8) + "=" + URLEncoder.encode(e.getValue(), StandardCharsets.UTF_8)).collect(Collectors.joining("&"));
	}
}
