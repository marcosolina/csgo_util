package com.ixigo.discordbot.teams;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.google.common.base.Strings;
import com.ixigo.discordbot.models.svc.discord.SvcSteamTeams;
import com.ixigo.discordbot.models.svc.discord.SvcSteamUser;
import com.ixigo.discordbot.services.interfaces.IxigoPlayersManagerService;
import com.ixigo.discordbot.services.interfaces.IxigoRconService;
import com.ixigo.discordbot.teams.BalanceResult.Outcome;
import com.ixigo.discordbot.teams.BalanceResult.Source;
import com.ixigo.playersmanagercontract.models.rest.RestTeam;
import com.ixigo.playersmanagercontract.models.rest.RestTeams;

import reactor.core.publisher.Mono;

/**
 * The game night's teams (IX-080): of who is on the CS2 server, or, when the server cannot say, of who is in the voice
 * channels, as before iteration 19. Nothing of Discord in here, so that it can be tested without it.
 */
public class TeamBalancer {
	private static final Logger _LOGGER = LoggerFactory.getLogger(TeamBalancer.class);
	/** A team without anybody, for the plugin: an empty argument could be lost on the way */
	private static final String NOBODY = "-";
	private static final Pattern MOVED = Pattern.compile("^ixigo_move (\\d+)\\s*$", Pattern.MULTILINE);

	private final IxigoRconService rconService;
	private final IxigoPlayersManagerService playersManager;

	public TeamBalancer(IxigoRconService rconService, IxigoPlayersManagerService playersManager) {
		this.rconService = rconService;
		this.playersManager = playersManager;
	}

	/**
	 * Makes the teams and has the server move the players.
	 *
	 * @param numberOfMatches the last matches the players are compared by
	 * @param inVoiceChannels who is in the voice channels, asked for only when the server does not say who is on it
	 */
	public Mono<BalanceResult> balance(int numberOfMatches, Mono<List<SvcSteamUser>> inVoiceChannels) {
		// @formatter:off
		return rconService.getPlayersOnTheServer().flatMap(onServer -> {
			if (onServer.isPresent()) {
				var playing = onServer.get().stream()
					.filter(p -> p.getSide() != ServerPlayer.Side.SPECTATOR)
					.map(p -> user(p.getSteamId(), p.getUserName()))
					.collect(Collectors.toList());
				return balance(numberOfMatches, playing, Source.SERVER);
			}
			_LOGGER.warn("The CS2 server did not say who is on it: the teams are made of who is in the voice channels");
			return inVoiceChannels.defaultIfEmpty(List.of()).flatMap(users -> balance(numberOfMatches, users, Source.VOICE_CHANNEL));
		});
		// @formatter:on
	}

	private Mono<BalanceResult> balance(int numberOfMatches, List<SvcSteamUser> users, Source source) {
		Map<String, SvcSteamUser> players = new LinkedHashMap<>();
		users.stream().filter(u -> !Strings.isNullOrEmpty(u.getSteamId())).forEach(u -> players.putIfAbsent(u.getSteamId(), u));
		if (players.isEmpty()) {
			return Mono.just(new BalanceResult(Outcome.NOBODY, source, teams(new ArrayList<>(), new ArrayList<>())));
		}
		// @formatter:off
		return playersManager.generateBalancedTeams(new ArrayList<>(players.keySet()), Optional.of(numberOfMatches), Optional.empty(), Optional.empty(), Optional.empty())
			.map(made -> everybodyIn(made, players))
			.flatMap(teams -> rconService.askCs2(moveCommand(teams, source))
				.map(answer -> new BalanceResult(hasMoved(answer, source) ? Outcome.BALANCED : Outcome.NOT_MOVED, source, teams)));
		// @formatter:on
	}

	/** players-manager leaves out whoever has no statistics: they go to the team with fewer players */
	private static SvcSteamTeams everybodyIn(RestTeams made, Map<String, SvcSteamUser> players) {
		Map<String, SvcSteamUser> left = new LinkedHashMap<>(players);
		List<SvcSteamUser> terrorists = members(made, 0, left);
		List<SvcSteamUser> cts = members(made, 1, left);
		left.values().forEach(u -> (cts.size() < terrorists.size() ? cts : terrorists).add(u));
		return teams(terrorists, cts);
	}

	private static List<SvcSteamUser> members(RestTeams made, int index, Map<String, SvcSteamUser> left) {
		List<RestTeam> teams = made.getTeams() == null ? List.of() : made.getTeams();
		List<SvcSteamUser> members = new ArrayList<>();
		if (index < teams.size()) {
			teams.get(index).getMembers().forEach(m -> {
				SvcSteamUser player = left.remove(m.getSteamID());
				if (player != null) {
					members.add(user(player.getSteamId(), Strings.isNullOrEmpty(m.getUserName()) ? player.getUserName() : m.getUserName()));
				}
			});
		}
		return members;
	}

	/**
	 * With two lists the plugin leaves alone who is in neither. From the voice channels it gets the first one only, as
	 * before: whoever plays and is in no channel goes to the Counter-Terrorists. It never moves a spectator.
	 */
	static String moveCommand(SvcSteamTeams teams, Source source) {
		String terrorists = ids(teams.getTerrorists());
		return source == Source.SERVER ? String.format("ixigo_move \"%s\" \"%s\"", terrorists, ids(teams.getCt())) : String.format("ixigo_move \"%s\"", terrorists);
	}

	/**
	 * Whether the plugin moved anybody: it says how many, a line "ixigo_move N", 0 when none of them plays any more. One
	 * from before iteration 19, which does not say who is on the server either, says nothing; a server without the plugin
	 * does not know the command.
	 */
	static boolean hasMoved(Optional<String> answer, Source source) {
		return answer.map(text -> {
			var moved = MOVED.matcher(text);
			return moved.find() ? Integer.parseInt(moved.group(1)) > 0 : source == Source.VOICE_CHANNEL && !text.contains("Unknown command");
		}).orElse(false);
	}

	private static String ids(List<SvcSteamUser> team) {
		return team.isEmpty() ? NOBODY : team.stream().map(SvcSteamUser::getSteamId).collect(Collectors.joining(","));
	}

	/** The sides the players are on now; empty when the server does not say, or nobody is on a side */
	public Mono<Optional<SvcSteamTeams>> sidesOnTheServer() {
		return rconService.getPlayersOnTheServer().map(onServer -> onServer.map(players -> teams(on(players, ServerPlayer.Side.T), on(players, ServerPlayer.Side.CT)))
				.filter(teams -> !teams.getTerrorists().isEmpty() || !teams.getCt().isEmpty()));
	}

	private static List<SvcSteamUser> on(List<ServerPlayer> players, ServerPlayer.Side side) {
		return players.stream().filter(p -> p.getSide() == side).map(p -> user(p.getSteamId(), p.getUserName())).collect(Collectors.toList());
	}

	private static SvcSteamUser user(String steamId, String userName) {
		SvcSteamUser user = new SvcSteamUser();
		user.setSteamId(steamId);
		user.setUserName(userName);
		return user;
	}

	private static SvcSteamTeams teams(List<SvcSteamUser> terrorists, List<SvcSteamUser> cts) {
		SvcSteamTeams teams = new SvcSteamTeams();
		teams.setTerrorists(terrorists);
		teams.setCt(cts);
		return teams;
	}
}
