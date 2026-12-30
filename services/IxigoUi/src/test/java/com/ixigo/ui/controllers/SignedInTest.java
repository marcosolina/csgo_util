package com.ixigo.ui.controllers;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

import java.time.Clock;
import java.time.Duration;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import javax.servlet.http.Cookie;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import com.ixigo.library.mediators.web.interfaces.WebMediator;
import com.ixigo.library.messages.IxigoMessageResource;
import com.ixigo.library.security.SecurityMode;
import com.ixigo.ui.config.filters.StandardIxigoErrors;
import com.ixigo.ui.security.Group;
import com.ixigo.ui.security.SiteAddresses;
import com.ixigo.ui.security.SiteCalls;
import com.ixigo.ui.security.SiteGate;
import com.ixigo.ui.security.SiteSession;
import com.ixigo.ui.security.SteamSignIn;

import reactor.core.publisher.Mono;

/** The way through Steam and what being signed in lets somebody do, as the browser sees them */
class SignedInTest {
	private static final byte[] KEY = "a-key-for-the-tests-0123456789abcdefghij".getBytes();
	private static final String MEMBER = "76561197960287930";
	private static final String STRANGER = "76561197960287999";
	private static final String BOT = "/ixigoui/services/ixigo-discord-bot/discordbot/config";
	private static final String RCON = "/ixigoui/services/ixigo-rcon-api/rcon/cmd";
	private static final String SITE = "https://site.example/ixigoui";

	private final SteamSignIn steam = mock(SteamSignIn.class);
	private final WebMediator services = mock(WebMediator.class);
	private final SiteSession session = new SiteSession(KEY, Clock.systemUTC(), "/ixigoui");
	private boolean isBotDown;
	private int passedOn;
	private MockMvc site;

	@BeforeEach
	void start() {
		site = siteThat(SecurityMode.REFUSE, session);
		when(steam.addressFor(any(), any())).thenAnswer(call -> "https://steam.example/?realm=" + call.getArgument(0) + "&back=" + call.getArgument(1).toString().replace("?", "%3F"));
		when(services.send(any())).thenAnswer(call -> {
			passedOn++;
			return Mono.just(new ResponseEntity<Object>("passed on", org.springframework.http.HttpStatus.OK));
		});
	}

	private MockMvc siteThat(SecurityMode mode, SiteSession sessions) {
		var addresses = new SiteAddresses(SITE + ", http://192.168.1.25:8086/ixigoui/");
		var group = new Group(() -> isBotDown ? null : Map.of(MEMBER, "Member"), Set.of(), Clock.systemUTC());
		var messages = mock(IxigoMessageResource.class);
		when(messages.getMessage(any())).thenAnswer(call -> "message of " + call.getArgument(0));
		var gate = new SiteGate(new SiteCalls(), sessions, group, addresses, mode, messages);
		var forward = new Forward();
		ReflectionTestUtils.setField(forward, "mediator", services);
		ReflectionTestUtils.setField(forward, "gate", gate);
		var controller = new SessionController();
		ReflectionTestUtils.setField(controller, "session", Optional.ofNullable(sessions));
		ReflectionTestUtils.setField(controller, "steam", steam);
		ReflectionTestUtils.setField(controller, "addresses", addresses);
		ReflectionTestUtils.setField(controller, "group", group);
		ReflectionTestUtils.setField(controller, "mode", mode);
		return MockMvcBuilders.standaloneSetup(forward, controller).setControllerAdvice(new StandardIxigoErrors(messages)).addFilters(gate).build();
	}

	private MockHttpServletResponse ask(MockHttpServletRequestBuilder builder) throws Exception {
		return site.perform(builder.contextPath("/ixigoui").header("Host", "site.example")).andReturn().getResponse();
	}

	private Cookie as(String steamId) {
		return new Cookie(SiteSession.COOKIE, session.start(steamId, true).getValue());
	}

	@Test
	void whoIsNotSignedInIsRefusedAndNothingIsPassedOn() throws Exception {
		assertEquals(401, ask(get(BOT)).getStatus());
		assertTrue(ask(get(BOT)).getContentAsString().contains("UI00004"));
		assertEquals(401, ask(request(HttpMethod.PUT, BOT).contentType("application/json").content("{}")).getStatus());
		assertEquals(404, ask(post("/ixigoui/services/ixigo-dem-manager/demmanager/parse/all")).getStatus());
		assertEquals(404, ask(get("/ixigoui/services/")).getStatus());
		var wrongMethod = ask(request(HttpMethod.DELETE, "/ixigoui/services/ixigo-dem-manager/demmanager/files/a.dem"));
		assertEquals(405, wrongMethod.getStatus());
		assertEquals("GET", wrongMethod.getHeader("Allow"));
		assertEquals(0, passedOn);
		assertEquals(200, ask(get("/ixigoui/services/ixigo-dem-manager/demmanager/files")).getStatus());
		assertEquals(1, passedOn);
	}

	@Test
	void theGroupIsLetInAndOthersAreNot() throws Exception {
		assertEquals(200, ask(get(BOT).cookie(as(MEMBER))).getStatus());
		assertEquals(403, ask(get(BOT).cookie(as(STRANGER))).getStatus());
		isBotDown = true;
		site = siteThat(SecurityMode.REFUSE, session);
		assertEquals(503, ask(get(BOT).cookie(as(MEMBER))).getStatus());
		assertEquals(1, passedOn);
	}

	@Test
	void settingTheTeamsAsksForTheGroupTheOtherCommandsDoNot() throws Exception {
		String move = "{\"rcon_command\":\"ixigo_move 1\",\"rcon_passw\":\"x\"}";
		assertEquals(200, ask(post(RCON).contentType("application/json").content("{\"rcon_command\":\"status\",\"rcon_passw\":\"x\"}")).getStatus());
		assertEquals(401, ask(post(RCON).contentType("application/json").content(move)).getStatus());
		assertEquals(403, ask(post(RCON).cookie(as(STRANGER)).contentType("application/json").content(move)).getStatus());
		assertEquals(1, passedOn);
		assertEquals(200, ask(post(RCON).cookie(as(MEMBER)).contentType("application/json").content(move)).getStatus());
	}

	@Test
	void anotherSitesPageCannotUseWhoIsSignedIn() throws Exception {
		assertEquals(401, ask(get(BOT).cookie(as(MEMBER)).header("Origin", "https://elsewhere.example")).getStatus());
		assertEquals(200, ask(get(BOT).cookie(as(MEMBER)).header("Origin", "https://site.example")).getStatus());
		assertEquals(403, ask(post("/ixigoui/session/end").cookie(as(MEMBER)).header("Origin", "https://elsewhere.example")).getStatus());
	}

	@Test
	void aSessionThatIsNotOursIsNone() throws Exception {
		var otherKey = new SiteSession("another-key-for-the-tests-0123456789abc".getBytes(), Clock.systemUTC(), "/ixigoui").start(MEMBER, true).getValue();
		var old = new SiteSession(KEY, Clock.offset(Clock.systemUTC(), Duration.ofDays(-31)), "/ixigoui").start(MEMBER, true).getValue();
		String good = as(MEMBER).getValue();
		String unsigned = "eyJhbGciOiJub25lIn0." + good.split("\\.")[1] + ".";
		for (String value : new String[] { otherKey, old, unsigned, good.substring(0, good.length() - 2), good.split("\\.")[1], MEMBER, "x" }) {
			assertEquals(401, ask(get(BOT).cookie(new Cookie(SiteSession.COOKIE, value))).getStatus(), value);
		}
	}

	@Test
	void whatIsTooLongIsRefused() throws Exception {
		assertEquals(413, ask(post(RCON).contentType("application/json").content("{\"rcon_command\":\"" + "x".repeat(100_000) + "\"}")).getStatus());
		assertEquals(0, passedOn);
	}

	@Test
	void whileItWatchesEverythingGoesOn() throws Exception {
		site = siteThat(SecurityMode.WATCH, session);
		assertEquals(200, ask(get(BOT)).getStatus());
		assertEquals(200, ask(post("/ixigoui/services/ixigo-dem-manager/demmanager/parse/all")).getStatus());
		assertEquals(2, passedOn);
	}

	/** Goes to Steam, and gives the state it was sent with and the cookie that ties the browser to it */
	private String[] sent(String from) throws Exception {
		var response = ask(get("/ixigoui/session/steam").param("from", from));
		assertEquals(302, response.getStatus());
		String location = response.getHeader("Location");
		return new String[] { location.replaceAll(".*state=", ""), response.getCookie("ixigo-sign-in").getValue(), location };
	}

	private MockHttpServletResponse back(String state, String cookie) throws Exception {
		var builder = get("/ixigoui/session/steam/back").param("state", state).param("openid.mode", "id_res");
		return ask(cookie == null ? builder : builder.cookie(new Cookie("ixigo-sign-in", cookie)));
	}

	@Test
	void theWayThroughSteamEndsSignedInOnThePageItBeganOn() throws Exception {
		when(steam.accountOf(anyMap(), any())).thenReturn(Optional.of(MEMBER));
		String[] way = sent("/ixigoui/discordbot");
		assertTrue(way[2].contains("realm=" + SITE + "&back=" + SITE + "/session/steam/back"), way[2]);
		var response = back(way[0], way[1]);
		assertEquals("https://site.example/ixigoui/discordbot", response.getHeader("Location"));
		var cookie = response.getHeaders("Set-Cookie").stream().filter(c -> c.startsWith(SiteSession.COOKIE)).findFirst().get();
		for (String part : new String[] { "HttpOnly", "Secure", "SameSite=Lax", "Path=/ixigoui", "Max-Age=2592000" }) {
			assertTrue(cookie.contains(part), cookie.replaceAll("=[^;]{40,}", "=..."));
		}
		var who = ask(get("/ixigoui/session").cookie(new Cookie(SiteSession.COOKIE, response.getCookie(SiteSession.COOKIE).getValue())));
		assertTrue(who.getContentAsString().contains("\"name\":\"Member\"") && who.getContentAsString().contains("\"in_group\":true"), who.getContentAsString());
		assertEquals("no-store", who.getHeader("Cache-Control"));
	}

	@Test
	void whoWasNotSentIsNotTaken() throws Exception {
		when(steam.accountOf(anyMap(), any())).thenReturn(Optional.of(MEMBER));
		String[] way = sent("/ixigoui/teams");
		for (String[] wrong : new String[][] { { way[0], null }, { "another", way[1] }, { way[0], "" }, { way[0], "." }, { "", ".L2l4aWdvdWkv" } }) {
			var response = back(wrong[0], wrong[1]);
			assertNull(response.getCookie(SiteSession.COOKIE));
			assertTrue(response.getHeader("Location").contains("signin=failed"));
		}
	}

	@Test
	void whatSteamDoesNotConfirmSignsNobodyIn() throws Exception {
		when(steam.accountOf(anyMap(), any())).thenReturn(Optional.empty());
		String[] way = sent("/ixigoui/stats?a=b");
		var response = back(way[0], way[1]);
		assertNull(response.getCookie(SiteSession.COOKIE));
		assertEquals("https://site.example/ixigoui/stats?a=b&signin=failed", response.getHeader("Location"));
	}

	@Test
	void itNeverSendsAnybodyToAnotherSite() throws Exception {
		when(steam.accountOf(anyMap(), any())).thenReturn(Optional.of(MEMBER));
		for (String from : new String[] { "https://elsewhere.example/", "//elsewhere.example/ixigoui/", "/ixigoui//elsewhere.example", "/ixigoui/../..", "/ixigoui/\\elsewhere", "/ixigoui/\r\nSet-Cookie: a=b", "/other", "/ixigouix/", "" }) {
			String[] way = sent(from);
			assertEquals("https://site.example/ixigoui/", back(way[0], way[1]).getHeader("Location"), from);
		}
		// A Host that is not ours does not become where Steam sends people back to
		var response = site.perform(get("/ixigoui/session/steam").contextPath("/ixigoui").header("Host", "elsewhere.example")).andReturn().getResponse();
		assertFalse(response.getHeader("Location").contains("elsewhere"));
	}

	@Test
	void signingOutEndsIt() throws Exception {
		var response = ask(post("/ixigoui/session/end").cookie(as(MEMBER)));
		assertEquals(204, response.getStatus());
		assertNotNull(response.getCookie(SiteSession.COOKIE));
		assertEquals(0, response.getCookie(SiteSession.COOKIE).getMaxAge());
	}

	@Test
	void withoutAKeyNobodySignsIn() throws Exception {
		site = siteThat(SecurityMode.WATCH, null);
		assertTrue(ask(get("/ixigoui/session").cookie(as(MEMBER))).getContentAsString().contains("\"can_sign_in\":false"));
		assertEquals(SITE + "/", ask(get("/ixigoui/session/steam")).getHeader("Location"));
	}
}
