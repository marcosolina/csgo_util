package com.ixigo.discordbot.teams;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * The answer of our plugin's command {@code ixigo_players} (plugins/IxigoPlugin): a line {@code ixigo_players N}, then a
 * JSON object a line for each of the N humans. The game can write lines of its own between them.
 */
public final class ServerPlayersAnswer {
	public static final String COMMAND = "ixigo_players";
	private static final Pattern COUNT = Pattern.compile("^" + COMMAND + " (\\d+)$");
	private static final ObjectMapper JSON = new ObjectMapper();

	private ServerPlayersAnswer() {
	}

	/** The players; empty when the answer is not the whole list, as from a server whose plugin does not know the command */
	public static Optional<List<ServerPlayer>> parse(String answer) {
		if (answer == null) {
			return Optional.empty();
		}
		int expected = -1;
		List<ServerPlayer> players = new ArrayList<>();
		for (String raw : answer.split("\\R")) {
			String line = raw.trim();
			Matcher count = COUNT.matcher(line);
			if (count.matches()) {
				expected = Integer.parseInt(count.group(1));
			} else if (line.startsWith("{")) {
				toPlayer(line).ifPresent(players::add);
			}
		}
		return players.size() == expected ? Optional.of(players) : Optional.empty();
	}

	private static Optional<ServerPlayer> toPlayer(String line) {
		try {
			JsonNode node = JSON.readTree(line);
			String steamId = node.path("steam_id").asText();
			if (!steamId.matches("\\d+")) {
				return Optional.empty();
			}
			return Optional.of(new ServerPlayer(steamId, node.path("user_name").asText(), ServerPlayer.Side.valueOf(node.path("team").asText())));
		} catch (JsonProcessingException | IllegalArgumentException e) {
			return Optional.empty();
		}
	}
}
