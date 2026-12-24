package com.ixigo.discordbot.teams;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;

import org.junit.jupiter.api.Test;

import com.ixigo.discordbot.teams.ServerPlayer.Side;

class ServerPlayersAnswerTest {
	private static String line(String steamId, String team, String name) {
		return String.format("{\"steam_id\":\"%s\",\"team\":\"%s\",\"user_name\":\"%s\"}", steamId, team, name);
	}

	@Test
	void readsEveryPlayerWithTheirSide() {
		String answer = String.join("\r\n", "ixigo_players 4", line("1", "T", "a"), line("2", "CT", "b"), line("3", "SPECTATOR", "c"), line("4", "NONE", "d"), "");
		List<ServerPlayer> players = ServerPlayersAnswer.parse(answer).orElseThrow();
		assertEquals(List.of("1", "2", "3", "4"), players.stream().map(ServerPlayer::getSteamId).collect(Collectors.toList()));
		assertEquals(List.of(Side.T, Side.CT, Side.SPECTATOR, Side.NONE), players.stream().map(ServerPlayer::getSide).collect(Collectors.toList()));
	}

	@Test
	void readsAnyName() {
		// As the plugin escapes them: quotes, percent signs, whatever is not ASCII
		String answer = "ixigo_players 1\n" + line("1", "T", "50\\u0025 \\u0022x\\u0022 \\uD83D\\uDE00");
		assertEquals("50% \"x\" \uD83D\uDE00", ServerPlayersAnswer.parse(answer).orElseThrow().get(0).getUserName());
	}

	@Test
	void skipsTheGamesOwnLines() {
		String answer = String.join("\n", "[Server] something", "ixigo_players 1", "a line {of} the game", line("1", "T", "a"), "{not json}");
		assertEquals(1, ServerPlayersAnswer.parse(answer).orElseThrow().size());
	}

	@Test
	void anEmptyServerIsAnAnswer() {
		assertTrue(ServerPlayersAnswer.parse("ixigo_players 0\n").orElseThrow().isEmpty());
	}

	@Test
	void anythingButTheWholeListIsNone() {
		for (String answer : new String[] { null, "", "Unknown command 'ixigo_players'!", line("1", "T", "a"), "ixigo_players 2\n" + line("1", "T", "a"), "ixigo_players 1\n" + line("1", "COACH", "a"),
				"ixigo_players 1\n" + line("x;quit", "T", "a") }) {
			assertEquals(Optional.empty(), ServerPlayersAnswer.parse(answer), "answer: " + answer);
		}
	}
}
