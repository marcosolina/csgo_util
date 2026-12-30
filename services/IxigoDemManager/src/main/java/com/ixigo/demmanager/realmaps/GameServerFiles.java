package com.ixigo.demmanager.realmaps;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Optional;
import java.util.function.Supplier;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ixigo.library.security.ServiceSignature;

/**
 * Asks server-helper, beside the game server, what its game has and whether anybody plays. The builder fetches the
 * files themselves.
 *
 * @author marco
 *
 */
public class GameServerFiles {
	private static final Duration TIMEOUT = Duration.ofSeconds(15);
	/** What server-helper answers for a map it does not have; a 404 without it is of one that lacks these routes */
	private static final String NO_SUCH_FILE = "HELP00002";

	private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).version(HttpClient.Version.HTTP_1_1).build();
	private final ObjectMapper json = new ObjectMapper();
	private final Supplier<ServiceSignature> signature;

	/** @param signature what our calls are signed with, since server-helper answers to our programs alone; may give null */
	public GameServerFiles(Supplier<ServiceSignature> signature) {
		this.signature = signature;
	}

	/** Whether the game server has the map's package, or the Workshop item */
	public boolean has(String serverHelper, RealMapName name) throws IOException, InterruptedException {
		String item = name.getWorkshopId() == null ? "" : "&workshop=" + name.getWorkshopId();
		HttpResponse<String> answer = get(serverHelper + "/gamefiles/map?map=" + name.getMap() + item);
		if (answer.statusCode() == 404 && answer.body().contains(NO_SUCH_FILE)) {
			return false;
		}
		if (answer.statusCode() != 200) {
			throw new IOException("server-helper answered " + answer.statusCode());
		}
		return true;
	}

	/** How many people are on the game server; empty when it does not say, as while it changes map */
	public Optional<Integer> humans(String serverHelper) throws IOException, InterruptedException {
		HttpResponse<String> answer = get(serverHelper + "/gamefiles/players");
		if (answer.statusCode() != 200) {
			throw new IOException("server-helper answered " + answer.statusCode());
		}
		JsonNode humans = json.readTree(answer.body()).path("humans");
		return humans.isInt() ? Optional.of(humans.asInt()) : Optional.empty();
	}

	private HttpResponse<String> get(String url) throws IOException, InterruptedException {
		HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(url)).timeout(TIMEOUT).GET();
		ServiceSignature ours = signature.get();
		if (ours != null && ours.hasKeys()) {
			request.header(ServiceSignature.HEADER, ours.sign());
		}
		return http.send(request.build(), HttpResponse.BodyHandlers.ofString());
	}
}
