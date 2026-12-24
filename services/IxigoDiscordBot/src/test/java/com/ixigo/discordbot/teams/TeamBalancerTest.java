package com.ixigo.discordbot.teams;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import com.ixigo.discordbot.models.svc.discord.SvcSteamUser;
import com.ixigo.discordbot.services.interfaces.IxigoPlayersManagerService;
import com.ixigo.discordbot.services.interfaces.IxigoRconService;
import com.ixigo.discordbot.teams.BalanceResult.Outcome;
import com.ixigo.discordbot.teams.BalanceResult.Source;
import com.ixigo.discordbot.teams.ServerPlayer.Side;
import com.ixigo.playersmanagercontract.models.rest.RestTeam;
import com.ixigo.playersmanagercontract.models.rest.RestTeams;
import com.ixigo.playersmanagercontract.models.rest.RestUserAvgScore;

import reactor.core.publisher.Mono;

class TeamBalancerTest {
	private final IxigoRconService rcon = mock(IxigoRconService.class);
	private final IxigoPlayersManagerService playersManager = mock(IxigoPlayersManagerService.class);
	private final TeamBalancer balancer = new TeamBalancer(rcon, playersManager);
	private final AtomicInteger channelsAsked = new AtomicInteger();

	@BeforeEach
	void theServerTakesCommands() {
		when(rcon.askCs2(anyString())).thenReturn(Mono.just(Optional.of("ixigo_move 2\n")));
	}

	private static ServerPlayer on(String id, Side side) {
		return new ServerPlayer(id, "server " + id, side);
	}

	private void onTheServer(ServerPlayer... players) {
		when(rcon.getPlayersOnTheServer()).thenReturn(Mono.just(Optional.of(List.of(players))));
	}

	private void theServerCannotSay() {
		when(rcon.getPlayersOnTheServer()).thenReturn(Mono.just(Optional.empty()));
	}

	private static RestTeam team(String... ids) {
		RestTeam team = new RestTeam();
		for (String id : ids) {
			RestUserAvgScore member = new RestUserAvgScore();
			member.setSteamID(id);
			member.setUserName("known " + id);
			team.addMember(member);
		}
		return team;
	}

	private void made(RestTeam... teams) {
		RestTeams made = new RestTeams();
		made.setTeams(new ArrayList<>(List.of(teams)));
		when(playersManager.generateBalancedTeams(any(), any(), any(), any(), any())).thenReturn(Mono.just(made));
	}

	private Mono<List<SvcSteamUser>> inTheChannels(String... ids) {
		return Mono.fromSupplier(() -> {
			channelsAsked.incrementAndGet();
			return Stream.of(ids).map(id -> {
				SvcSteamUser user = new SvcSteamUser();
				user.setSteamId(id);
				user.setUserName("channel " + id);
				return user;
			}).collect(Collectors.toList());
		});
	}

	private List<String> asked() {
		@SuppressWarnings("unchecked")
		ArgumentCaptor<List<String>> ids = ArgumentCaptor.forClass(List.class);
		verify(playersManager).generateBalancedTeams(ids.capture(), any(), any(), any(), any());
		return ids.getValue();
	}

	private static List<String> ids(List<SvcSteamUser> team) {
		return team.stream().map(SvcSteamUser::getSteamId).collect(Collectors.toList());
	}

	@Test
	void theTeamsAreOfWhoIsOnTheServerWhoeverIsInTheChannels() {
		onTheServer(on("1", Side.T), on("2", Side.T), on("3", Side.CT), on("4", Side.NONE));
		made(team("1", "4"), team("2", "3"));
		BalanceResult result = balancer.balance(20, inTheChannels("1", "9")).block();
		assertEquals(List.of("1", "2", "3", "4"), asked());
		assertEquals(0, channelsAsked.get());
		assertEquals(Outcome.BALANCED, result.getOutcome());
		assertEquals(Source.SERVER, result.getSource());
		verify(rcon).askCs2("ixigo_move \"1,4\" \"2,3\"");
		assertFalse(result.isWorthTelling());
	}

	@Test
	void spectatorsAreLeftAlone() {
		onTheServer(on("1", Side.T), on("2", Side.CT), on("3", Side.SPECTATOR));
		made(team("1"), team("2"));
		balancer.balance(20, Mono.empty()).block();
		assertEquals(List.of("1", "2"), asked());
		verify(rcon).askCs2("ixigo_move \"1\" \"2\"");
	}

	@Test
	void whoHasNoStatisticsGoesToTheTeamWithFewerPlayers() {
		onTheServer(on("1", Side.T), on("2", Side.T), on("3", Side.T), on("4", Side.T), on("5", Side.T));
		// 4 and 5 have never played with us: players-manager leaves them out
		made(team("1", "2"), team("3"));
		BalanceResult result = balancer.balance(20, Mono.empty()).block();
		assertEquals(List.of("1", "2", "5"), ids(result.getTeams().getTerrorists()));
		assertEquals(List.of("3", "4"), ids(result.getTeams().getCt()));
		// Named as the statistics know them, else as they call themselves on the server
		assertEquals(List.of("known 1", "known 2", "server 5"), result.getTeams().getTerrorists().stream().map(SvcSteamUser::getUserName).collect(Collectors.toList()));
	}

	@Test
	void nobodyWithStatisticsStillMakesTwoTeams() {
		onTheServer(on("1", Side.T), on("2", Side.T), on("3", Side.T));
		for (RestTeam[] none : new RestTeam[][] { {}, { team(), team() } }) {
			made(none);
			BalanceResult result = balancer.balance(20, Mono.empty()).block();
			assertEquals(List.of("1", "3"), ids(result.getTeams().getTerrorists()));
			assertEquals(List.of("2"), ids(result.getTeams().getCt()));
		}
	}

	@Test
	void aLonePlayerMakesOneTeamAndAnEmptyOne() {
		onTheServer(on("1", Side.CT));
		made(team("1"), team());
		BalanceResult result = balancer.balance(20, Mono.empty()).block();
		verify(rcon).askCs2("ixigo_move \"1\" \"-\"");
		assertEquals(List.of(), result.getTeams().getCt());
	}

	@Test
	void theVoiceChannelsDoWhenTheServerCannotSay() {
		theServerCannotSay();
		// Two members of the channels are the same player, and one has no Steam user
		made(team("1"), team("2"));
		BalanceResult result = balancer.balance(20, inTheChannels("1", "", "2", "2")).block();
		assertEquals(List.of("1", "2"), asked());
		assertEquals(Source.VOICE_CHANNEL, result.getSource());
		// One list, as before: whoever is on the server and in no channel goes to the Counter-Terrorists
		verify(rcon).askCs2("ixigo_move \"1\"");
		assertTrue(result.isWorthTelling());
		assertTrue(result.describe().contains("I took the people in the voice channels"));
	}

	@Test
	void anEmptyServerMovesNobodyAndDoesNotAskTheChannels() {
		onTheServer();
		BalanceResult result = balancer.balance(20, inTheChannels("1", "2")).block();
		assertEquals(Outcome.NOBODY, result.getOutcome());
		assertEquals(0, channelsAsked.get());
		verify(rcon, never()).askCs2(anyString());
		assertFalse(result.isWorthTelling());
	}

	@Test
	void nobodyAnywhere() {
		theServerCannotSay();
		assertEquals(Outcome.NOBODY, balancer.balance(20, Mono.empty()).block().getOutcome());
		assertEquals(Outcome.NOBODY, balancer.balance(20, inTheChannels("")).block().getOutcome());
	}

	@Test
	void aMoveTheServerDoesNotTakeIsSaid() {
		onTheServer(on("1", Side.T), on("2", Side.T));
		made(team("1"), team("2"));
		when(rcon.askCs2(anyString())).thenReturn(Mono.just(Optional.empty()));
		BalanceResult result = balancer.balance(20, Mono.empty()).block();
		assertEquals(Outcome.NOT_MOVED, result.getOutcome());
		assertTrue(result.isWorthTelling());
		assertEquals("I could not move the players on the CS2 server.", result.describe());
	}

	@Test
	void onlyThePluginsWordMeansThePlayersWereMoved() {
		// The game's own lines around it; the plugin gone (a CS2 update can do that), or unloaded, after it listed the players
		assertTrue(TeamBalancer.hasMoved(Optional.of("a line of the game\nixigo_move 4\r\nanother"), Source.SERVER));
		assertFalse(TeamBalancer.hasMoved(Optional.of("Unknown command 'ixigo_move'!\n"), Source.SERVER));
		assertFalse(TeamBalancer.hasMoved(Optional.of(""), Source.SERVER));
		// With the teams of the voice channels it can be the older plugin, which moves them and says nothing
		assertTrue(TeamBalancer.hasMoved(Optional.of(""), Source.VOICE_CHANNEL));
		assertTrue(TeamBalancer.hasMoved(Optional.of("ixigo_move 4\n"), Source.VOICE_CHANNEL));
		assertFalse(TeamBalancer.hasMoved(Optional.of("Unknown command 'ixigo_move'!\n"), Source.VOICE_CHANNEL));
		assertFalse(TeamBalancer.hasMoved(Optional.empty(), Source.VOICE_CHANNEL));
		// Everybody gone, or spectating, between the list and the move
		assertFalse(TeamBalancer.hasMoved(Optional.of("ixigo_move 0\n"), Source.SERVER));
		assertFalse(TeamBalancer.hasMoved(Optional.of("ixigo_move 0\n"), Source.VOICE_CHANNEL));
		assertTrue(TeamBalancer.hasMoved(Optional.of("ixigo_move 10\n"), Source.SERVER));
	}

	@Test
	void aServerWithoutThePluginIsNotSaidToRestartTheMatch() {
		theServerCannotSay();
		made(team("1"), team("2"));
		when(rcon.askCs2(anyString())).thenReturn(Mono.just(Optional.of("Unknown command 'ixigo_move'!\n")));
		BalanceResult result = balancer.balance(20, inTheChannels("1", "2")).block();
		assertEquals(Outcome.NOT_MOVED, result.getOutcome());
		assertTrue(result.isWorthTelling());
		assertFalse(result.describe().contains("restarts"));
	}

	@Test
	void withoutPlayersManagerNobodyIsMoved() {
		onTheServer(on("1", Side.T), on("2", Side.T));
		when(playersManager.generateBalancedTeams(any(), any(), any(), any(), any())).thenReturn(Mono.error(new IllegalStateException("down")));
		assertThrows(IllegalStateException.class, () -> balancer.balance(20, Mono.empty()).block());
		verify(rcon, never()).askCs2(anyString());
	}

	@Test
	void theSidesOnTheServerAreForTheVoiceChannels() {
		onTheServer(on("1", Side.T), on("2", Side.CT), on("3", Side.SPECTATOR), on("4", Side.NONE));
		var sides = balancer.sidesOnTheServer().block().orElseThrow();
		assertEquals(List.of("1"), ids(sides.getTerrorists()));
		assertEquals(List.of("2"), ids(sides.getCt()));
		onTheServer(on("3", Side.SPECTATOR));
		assertTrue(balancer.sidesOnTheServer().block().isEmpty());
		theServerCannotSay();
		assertTrue(balancer.sidesOnTheServer().block().isEmpty());
	}
}
