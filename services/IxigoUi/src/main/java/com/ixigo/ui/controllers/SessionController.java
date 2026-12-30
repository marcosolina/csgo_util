package com.ixigo.ui.controllers;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

import javax.servlet.http.HttpServletRequest;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.ixigo.library.security.SecurityMode;
import com.ixigo.ui.security.Group;
import com.ixigo.ui.security.SiteAddresses;
import com.ixigo.ui.security.SiteSession;
import com.ixigo.ui.security.SteamSignIn;

/** Who is signed in, signing in through Steam and signing out */
@RestController
@RequestMapping(SessionController.PATH)
public class SessionController {
	private static final Logger LOGGER = LoggerFactory.getLogger(SessionController.class);
	public static final String PATH = "/session";
	/** Ties who comes back from Steam to who was sent there: "{state}.{page to go back to, in Base64}" */
	private static final String ON_THE_WAY = "ixigo-sign-in";
	private static final Duration LONGEST_WAY = Duration.ofMinutes(10);
	/** Added to the page's address when it did not go well, for it to say so */
	private static final String FAILED = "signin=failed";

	private final SecureRandom random = new SecureRandom();

	@Autowired
	private Optional<SiteSession> session;
	@Autowired
	private SteamSignIn steam;
	@Autowired
	private SiteAddresses addresses;
	@Autowired
	private Group group;
	@Autowired
	private SecurityMode mode;

	@GetMapping
	public ResponseEntity<Map<String, Object>> whoIsIt(HttpServletRequest request) {
		Optional<String> steamId = session.flatMap(s -> s.steamIdOf(request));
		Map<String, Object> answer = new LinkedHashMap<>();
		answer.put("can_sign_in", session.isPresent());
		// Whether what is for the group is refused to others already, or only noted
		answer.put("is_asked", mode == SecurityMode.REFUSE);
		answer.put("steam_id", steamId.orElse(null));
		answer.put("name", steamId.flatMap(group::nameOf).orElse(null));
		answer.put("in_group", steamId.flatMap(group::has).orElse(null));
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(answer);
	}

	@GetMapping("/steam")
	public ResponseEntity<Void> toSteam(HttpServletRequest request, @RequestParam(name = "from", required = false) String from) {
		String address = addresses.forHost(request.getHeader(HttpHeaders.HOST));
		if (session.isEmpty()) {
			return goTo(address + "/", null);
		}
		byte[] bytes = new byte[24];
		random.nextBytes(bytes);
		String state = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
		String page = isOurPage(from, request.getContextPath()) ? from : request.getContextPath() + "/";
		String onTheWay = state + "." + Base64.getUrlEncoder().withoutPadding().encodeToString(page.getBytes(StandardCharsets.UTF_8));
		return goTo(steam.addressFor(address, returnTo(address, state)), session.get().cookie(ON_THE_WAY, onTheWay, LONGEST_WAY, isSecure(address)).toString());
	}

	@GetMapping("/steam/back")
	public ResponseEntity<Void> fromSteam(HttpServletRequest request, @RequestParam Map<String, String> answer) {
		String address = addresses.forHost(request.getHeader(HttpHeaders.HOST));
		String home = request.getContextPath() + "/";
		if (session.isEmpty()) {
			return goTo(address + "/", null);
		}
		String[] onTheWay = SiteSession.valueOf(request, ON_THE_WAY).orElse("").split("\\.", 2);
		String page = onTheWay.length == 2 ? pageOf(onTheWay[1], request.getContextPath(), home) : home;
		String clear = session.get().cookie(ON_THE_WAY, "", Duration.ZERO, isSecure(address)).toString();
		Optional<String> steamId = Optional.empty();
		// Without the state of who was sent, it may be somebody who was given another's way back
		if (onTheWay.length == 2 && !onTheWay[0].isEmpty() && onTheWay[0].equals(answer.get("state"))) {
			try {
				steamId = steam.accountOf(answer, returnTo(address, onTheWay[0]));
			} catch (IOException e) {
				LOGGER.error("Steam could not be asked: {}", e.getMessage());
			} catch (InterruptedException e) {
				Thread.currentThread().interrupt();
			}
		}
		String to = SiteAddresses.originOf(address) + page;
		if (steamId.isEmpty()) {
			return goTo(to + (page.contains("?") ? "&" : "?") + FAILED, clear);
		}
		LOGGER.info("Somebody signed in through Steam ({})", group.has(steamId.get()).map(isIn -> isIn ? "in the group" : "not in the group").orElse("the group is not known now"));
		return goTo(to, clear, session.get().start(steamId.get(), isSecure(address)).toString());
	}

	@PostMapping("/end")
	public ResponseEntity<Void> end(HttpServletRequest request) {
		String origin = request.getHeader(HttpHeaders.ORIGIN);
		if (session.isEmpty() || (origin != null && !addresses.isOrigin(origin))) {
			return new ResponseEntity<>(HttpStatus.FORBIDDEN);
		}
		return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, session.get().end(isSecure(addresses.forHost(request.getHeader(HttpHeaders.HOST)))).toString()).build();
	}

	private static String returnTo(String address, String state) {
		return address + PATH + "/steam/back?state=" + URLEncoder.encode(state, StandardCharsets.UTF_8);
	}

	private static boolean isSecure(String address) {
		return address.startsWith("https:");
	}

	private static ResponseEntity<Void> goTo(String address, String... cookies) {
		HttpHeaders headers = new HttpHeaders();
		headers.setLocation(URI.create(address));
		headers.setCacheControl(CacheControl.noStore());
		if (cookies != null) {
			for (String cookie : cookies) {
				if (cookie != null) {
					headers.add(HttpHeaders.SET_COOKIE, cookie);
				}
			}
		}
		return new ResponseEntity<>(headers, HttpStatus.FOUND);
	}

	private static String pageOf(String encoded, String contextPath, String home) {
		try {
			String page = new String(Base64.getUrlDecoder().decode(encoded), StandardCharsets.UTF_8);
			return isOurPage(page, contextPath) ? page : home;
		} catch (IllegalArgumentException e) {
			return home;
		}
	}

	/** A page of this site and nothing that a browser could take for another one's address */
	private static boolean isOurPage(String page, String contextPath) {
		return page != null && page.length() < 1000 && page.startsWith(contextPath + "/") && page.matches("[A-Za-z0-9/?&=%@._~:+-]+") && !page.contains("//") && !page.contains("..");
	}
}
