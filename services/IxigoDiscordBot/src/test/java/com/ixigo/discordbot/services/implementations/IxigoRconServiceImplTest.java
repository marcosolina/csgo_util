package com.ixigo.discordbot.services.implementations;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.util.ReflectionTestUtils;

import com.ixigo.discordbot.config.properties.RconApiEndPoints;
import com.ixigo.discordbot.config.properties.RconApiProps;
import com.ixigo.library.errors.IxigoException;
import com.ixigo.library.rest.interfaces.IxigoWebClientUtils;
import com.ixigo.rconapi.models.rest.RestRconRequest;
import com.ixigo.rconapi.models.rest.RestRconResponse;

import reactor.core.publisher.Mono;

class IxigoRconServiceImplTest {
	private final IxigoWebClientUtils webClient = mock(IxigoWebClientUtils.class);
	private final IxigoRconServiceImpl service = new IxigoRconServiceImpl();

	@BeforeEach
	void wire() {
		RconApiEndPoints endPoints = new RconApiEndPoints();
		endPoints.setPostCommand("http://rcon-api.test/rcon/cmd");
		RconApiProps props = new RconApiProps();
		props.setPassword("secret");
		ReflectionTestUtils.setField(service, "webClient", webClient);
		ReflectionTestUtils.setField(service, "endPoints", endPoints);
		ReflectionTestUtils.setField(service, "rconApiProps", props);
	}

	private void answers(Mono<ResponseEntity<RestRconResponse>> answer) {
		when(webClient.performPostRequest(eq(RestRconResponse.class), any(), any())).thenReturn(answer);
	}

	private static Mono<ResponseEntity<RestRconResponse>> text(String text) {
		RestRconResponse body = new RestRconResponse();
		body.setRconResponse(text);
		return Mono.just(new ResponseEntity<>(body, HttpStatus.OK));
	}

	@Test
	void asksThePluginWithThePassword() {
		answers(text("ixigo_players 1\n{\"steam_id\":\"1\",\"team\":\"T\",\"user_name\":\"a\"}\n"));
		assertEquals("1", service.getPlayersOnTheServer().block().orElseThrow().get(0).getSteamId());
		@SuppressWarnings("unchecked")
		ArgumentCaptor<Optional<RestRconRequest>> request = ArgumentCaptor.forClass(Optional.class);
		verify(webClient).performPostRequest(eq(RestRconResponse.class), any(), request.capture());
		assertEquals("ixigo_players", request.getValue().orElseThrow().getRconCmd());
		assertEquals("secret", request.getValue().orElseThrow().getRconPassw());
	}

	@Test
	void aFailureIsNeverAnError() {
		// An older plugin; the gateway's empty 200 when rcon-api is not registered; the server off; rcon-api's error
		answers(text("Unknown command 'ixigo_players'!\n"));
		assertTrue(service.getPlayersOnTheServer().block().isEmpty());
		answers(Mono.just(new ResponseEntity<>(HttpStatus.OK)));
		assertTrue(service.getPlayersOnTheServer().block().isEmpty());
		assertFalse(service.sendCs2Command("bot_kick").block());
		answers(Mono.empty());
		assertTrue(service.getPlayersOnTheServer().block().isEmpty());
		assertFalse(service.sendCs2Command("bot_kick").block());
		answers(Mono.error(new IxigoException(HttpStatus.BAD_GATEWAY, "the server is off", "RCON00005")));
		assertTrue(service.getPlayersOnTheServer().block().isEmpty());
		assertFalse(service.sendCs2Command("bot_kick").block());
	}

	@Test
	void aCommandWithoutTextRan() {
		answers(text(""));
		assertTrue(service.sendCs2Command("bot_kick").block());
	}
}
