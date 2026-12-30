package com.ixigo.ui.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.sun.net.httpserver.HttpServer;

/** Against a stand-in that answers as Steam does */
public class SteamSignInTest {
	static final String BACK = "https://site.example/ixigoui/session/steam/back?state=abc";
	static final String ID = "76561197960287930";

	private HttpServer server;
	private SteamSignIn steam;
	private String asked;
	private int status = 200;
	private String answer = "ns:http://specs.openid.net/auth/2.0\nis_valid:true\n";

	@BeforeEach
	void start() throws IOException {
		server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
		server.createContext("/", exchange -> {
			asked = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
			byte[] bytes = answer.getBytes(StandardCharsets.UTF_8);
			exchange.sendResponseHeaders(status, bytes.length);
			exchange.getResponseBody().write(bytes);
			exchange.close();
		});
		server.start();
		steam = new SteamSignIn("http://localhost:" + server.getAddress().getPort() + "/openid/login");
	}

	@AfterEach
	void stop() {
		server.stop(0);
	}

	/** What Steam sends the browser back with */
	public static Map<String, String> statement(String returnTo, String id) {
		Map<String, String> said = new HashMap<>();
		said.put("state", "abc");
		said.put("openid.ns", "http://specs.openid.net/auth/2.0");
		said.put("openid.mode", "id_res");
		said.put("openid.op_endpoint", SteamSignIn.STEAM);
		said.put("openid.claimed_id", "https://steamcommunity.com/openid/id/" + id);
		said.put("openid.identity", "https://steamcommunity.com/openid/id/" + id);
		said.put("openid.return_to", returnTo);
		said.put("openid.response_nonce", "2026-12-30T00:00:00Zabcdefg=");
		said.put("openid.assoc_handle", "1234567890");
		said.put("openid.signed", "signed,op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle");
		said.put("openid.sig", "AbC+dEf/123=");
		return said;
	}

	@Test
	void takesWhatSteamConfirms() throws Exception {
		assertEquals(Optional.of(ID), steam.accountOf(statement(BACK, ID), BACK));
		assertTrue(asked.contains("openid.mode=check_authentication"), "Steam is asked, not told");
		assertTrue(asked.contains("openid.sig=AbC%2BdEf%2F123%3D"), "with its own signature, untouched");
		assertTrue(!asked.contains("state="), "and nothing that is ours");
	}

	@Test
	void refusesWhatSteamDoesNotConfirm() throws Exception {
		for (String no : new String[] { "ns:x\nis_valid:false\n", "", "is_valid:trueish", "not is_valid:true", "<html>is_valid:true</html>" }) {
			answer = no;
			assertEquals(Optional.empty(), steam.accountOf(statement(BACK, ID), BACK), no);
		}
	}

	@Test
	void saysWhenSteamIsDown() {
		status = 503;
		assertThrows(IOException.class, () -> steam.accountOf(statement(BACK, ID), BACK));
		server.stop(0);
		assertThrows(IOException.class, () -> steam.accountOf(statement(BACK, ID), BACK));
	}

	/** Each of these is refused before Steam is asked: some of them Steam would confirm */
	@Test
	void refusesAStatementThatIsNotForUs() throws Exception {
		assertEquals(Optional.empty(), steam.accountOf(statement("https://elsewhere.example/back?state=abc", ID), BACK), "made for another site");
		String[][] changes = { { "openid.mode", "cancel" }, { "openid.mode", "check_authentication" }, { "openid.ns", "http://openid.net/signon/1.1" }, { "openid.op_endpoint", "https://elsewhere.example/openid" }, { "openid.claimed_id", "https://steamcommunity.com.elsewhere.example/openid/id/" + ID }, { "openid.claimed_id", "https://elsewhere.example/?https://steamcommunity.com/openid/id/" + ID },
				{ "openid.identity", "https://steamcommunity.com/openid/id/76561197960287931" }, { "openid.signed", "signed,op_endpoint,identity,return_to,response_nonce,assoc_handle" }, { "openid.signed", "" } };
		for (String[] change : changes) {
			Map<String, String> said = statement(BACK, ID);
			said.put(change[0], change[1]);
			assertEquals(Optional.empty(), steam.accountOf(said, BACK), change[0] + " = " + change[1]);
		}
		assertEquals(Optional.empty(), steam.accountOf(statement(BACK, "123"), BACK), "no Steam ID");
		assertEquals(Optional.empty(), steam.accountOf(Map.of(), BACK));
		assertNull(asked, "Steam was never asked");
	}

	@Test
	void sendsTheBrowserToSteamItself() {
		String address = steam.addressFor("https://site.example/ixigoui", BACK);
		assertTrue(address.startsWith("https://steamcommunity.com/openid/login?"));
		assertTrue(address.contains("openid.return_to=https%3A%2F%2Fsite.example%2Fixigoui%2Fsession%2Fsteam%2Fback%3Fstate%3Dabc"));
		assertTrue(address.contains("openid.realm=https%3A%2F%2Fsite.example%2Fixigoui&"));
	}
}
