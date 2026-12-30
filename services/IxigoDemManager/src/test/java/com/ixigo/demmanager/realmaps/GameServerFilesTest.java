package com.ixigo.demmanager.realmaps;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.Optional;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.ixigo.library.security.ServiceSignature;
import com.sun.net.httpserver.HttpServer;

/** What server-helper's answers mean: "I do not know" is never taken for "nobody plays" or "there is no such map" */
class GameServerFilesTest {
	private ServiceSignature signature;
	private final GameServerFiles gameServer = new GameServerFiles(() -> signature);
	private final RealMapName lake = RealMapName.of("de_lake@3219506727").get();
	private HttpServer server;
	private String url;
	private String asked;
	private String signed;
	private int status = 200;
	private String body = "";

	@BeforeEach
	void start() throws IOException {
		server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
		server.createContext("/", exchange -> {
			asked = exchange.getRequestURI().toString();
			signed = exchange.getRequestHeaders().getFirst(ServiceSignature.HEADER);
			byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
			exchange.sendResponseHeaders(status, bytes.length);
			exchange.getResponseBody().write(bytes);
			exchange.close();
		});
		server.start();
		url = "http://localhost:" + server.getAddress().getPort() + "/ixigohelper";
	}

	@AfterEach
	void stop() {
		server.stop(0);
	}

	@Test
	void saysHowManyPlay() throws Exception {
		body = "{\"humans\":3}";
		assertEquals(Optional.of(3), gameServer.humans(url));
		body = "{\"humans\":0}";
		assertEquals(Optional.of(0), gameServer.humans(url));
	}

	@Test
	void signsWhatItAsks() throws Exception {
		body = "{\"humans\":0}";
		gameServer.humans(url);
		assertNull(signed);
		signature = new ServiceSignature("a-key-for-the-tests-0123456789abcdefghij", Clock.systemUTC());
		gameServer.humans(url);
		assertTrue(signature.isOurs(signed));
	}

	@Test
	void doesNotTakeSilenceForNobody() throws Exception {
		body = "{\"humans\":null}";
		assertEquals(Optional.empty(), gameServer.humans(url));
		status = 404;
		body = "{\"status\":404,\"error\":\"Not Found\"}";
		assertThrows(IOException.class, () -> gameServer.humans(url));
		server.stop(0);
		assertThrows(IOException.class, () -> gameServer.humans(url));
	}

	@Test
	void knowsWhichMapsThereAre() throws Exception {
		body = "{\"files\":[]}";
		assertTrue(gameServer.has(url, lake));
		assertEquals("/ixigohelper/gamefiles/map?map=de_lake&workshop=3219506727", asked);
		status = 404;
		body = "{\"error_code\":\"HELP00002\"}";
		assertFalse(gameServer.has(url, lake));
	}

	@Test
	void aServerHelperWithoutTheRoutesSaysNothingOfTheMap() {
		status = 404;
		body = "{\"status\":404,\"error\":\"Not Found\"}";
		assertThrows(IOException.class, () -> gameServer.has(url, lake));
	}
}
