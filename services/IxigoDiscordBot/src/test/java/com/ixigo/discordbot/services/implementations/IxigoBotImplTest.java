package com.ixigo.discordbot.services.implementations;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import java.util.function.Consumer;
import java.util.stream.Collectors;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import com.ixigo.discordbot.config.properties.DiscordProps;
import com.ixigo.discordbot.config.properties.DiscordVoiceChannelsProps;
import com.ixigo.discordbot.mappers.RepoMapper;
import com.ixigo.discordbot.models.repo.Bot_configDto;
import com.ixigo.discordbot.models.repo.Users_mapDto;
import com.ixigo.discordbot.repositories.interfaces.RepoBotConfig;
import com.ixigo.discordbot.repositories.interfaces.RepoUsersMap;
import com.ixigo.discordbot.services.interfaces.IxigoPlayersManagerService;
import com.ixigo.discordbot.services.interfaces.IxigoRconService;
import com.ixigo.discordbot.teams.BalanceResult.Outcome;
import com.ixigo.discordbot.teams.BalanceResult.Source;
import com.ixigo.discordbot.teams.ServerPlayer;
import com.ixigo.discordbot.teams.ServerPlayer.Side;
import com.ixigo.enums.BotConfigKey;
import com.ixigo.playersmanagercontract.models.rest.RestTeam;
import com.ixigo.playersmanagercontract.models.rest.RestTeams;
import com.ixigo.playersmanagercontract.models.rest.RestUserAvgScore;

import net.dv8tion.jda.api.JDA;
import net.dv8tion.jda.api.entities.Guild;
import net.dv8tion.jda.api.entities.GuildVoiceState;
import net.dv8tion.jda.api.entities.Member;
import net.dv8tion.jda.api.entities.User;
import net.dv8tion.jda.api.entities.channel.concrete.VoiceChannel;
import net.dv8tion.jda.api.utils.concurrent.Task;
import net.dv8tion.jda.internal.requests.CompletedRestAction;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

/**
 * The bot around the teams, Discord's side of it mocked: who is moved to which voice channel, and when. The Discord user
 * 100 + N is the Steam user N; 1 to 4 are in the voice channels, 5 is in none, 9 is a bot in a channel. players-manager puts the
 * odd Steam IDs in the first team and the even ones in the second.
 */
class IxigoBotImplTest {
	private static final long TERRORISTS = 1;
	private static final long CTS = 2;

	private final IxigoRconService rcon = mock(IxigoRconService.class);
	private final IxigoPlayersManagerService playersManager = mock(IxigoPlayersManagerService.class);
	private final RepoBotConfig config = mock(RepoBotConfig.class);
	private final RepoUsersMap usersMap = mock(RepoUsersMap.class);
	private final Guild guild = mock(Guild.class);
	private final JDA jda = mock(JDA.class);
	private final IxigoBotImpl bot = new IxigoBotImpl();

	private final Map<BotConfigKey, String> settings = new EnumMap<>(BotConfigKey.class);
	/** What the CS2 server was sent, in order */
	private final List<String> commands = new ArrayList<>();
	private final Set<String> movedToTerrorists = new TreeSet<>();
	private final Set<String> movedToCts = new TreeSet<>();
	private final List<List<String>> teamsAskedFor = new ArrayList<>();
	private Optional<String> moveAnswer = Optional.of("ixigo_move 4\n");

	@BeforeEach
	void setUp() {
		settings.put(BotConfigKey.KICK_BOTS, "true");
		settings.put(BotConfigKey.MOVE_TO_VOICE_CHANNEL, "true");
		settings.put(BotConfigKey.MATCHES_TO_CONSIDER_FOR_TEAM_CREATION, "20");
		when(config.fingConfig(any())).thenAnswer(i -> Mono.just(setting(i.getArgument(0))));

		when(rcon.askCs2(anyString())).thenAnswer(i -> {
			commands.add(i.getArgument(0));
			return Mono.just(moveAnswer);
		});
		when(rcon.sendCs2Command(anyString())).thenAnswer(i -> {
			commands.add(i.getArgument(0));
			return Mono.just(true);
		});
		when(playersManager.generateBalancedTeams(any(), any(), any(), any(), any())).thenAnswer(i -> {
			teamsAskedFor.add(i.getArgument(0));
			return Mono.just(oddAndEven(i.getArgument(0)));
		});

		discord(List.of(member(1, true, false), member(2, true, false), member(3, true, false), member(4, true, false), member(5, false, false), member(9, true, true)));
		ReflectionTestUtils.setField(bot, "rconService", rcon);
		ReflectionTestUtils.setField(bot, "balanceService", playersManager);
		ReflectionTestUtils.setField(bot, "repoBotConfig", config);
		ReflectionTestUtils.setField(bot, "repoUsersMap", usersMap);
		ReflectionTestUtils.setField(bot, "mapper", org.mapstruct.factory.Mappers.getMapper(RepoMapper.class));
		ReflectionTestUtils.setField(bot, "discordProps", properties());
		ReflectionTestUtils.setField(bot, "botOnline", true);
		ReflectionTestUtils.setField(IxigoBotImpl.class, "jda", jda);
	}

	@AfterEach
	void noDiscordLeftBehind() {
		ReflectionTestUtils.setField(IxigoBotImpl.class, "jda", null);
	}

	@Test
	void atTheEndOfTheWarmupTheVoiceChannelsGetTheGamesTeams() {
		// 3 spectates from a voice channel, 5 plays from none, 7 is not on Discord
		onTheServer(on(1, Side.CT), on(2, Side.T), on(4, Side.NONE), on(5, Side.T), on(7, Side.CT), on(3, Side.SPECTATOR));
		var result = bot.startTheMatch().block();
		assertEquals(Outcome.BALANCED, result.getOutcome());
		assertEquals(List.of("bot_kick", "ixigo_move \"1,5,7\" \"2,4\""), commands);
		assertEquals(Set.of("1"), movedToTerrorists);
		assertEquals(Set.of("2", "4"), movedToCts);
		assertEquals(1, teamsAskedFor.size(), "the teams are made once, for the game and the voice channels");
	}

	@Test
	void theVoiceChannelsAreLeftAloneWhenTheGameDidNotTakeTheTeams() {
		onTheServer(on(1, Side.T), on(2, Side.T), on(3, Side.CT));
		for (Optional<String> answer : List.of(Optional.<String>empty(), Optional.of(""), Optional.of("Unknown command 'ixigo_move'!\n"), Optional.of("ixigo_move 0\n"))) {
			theServerAnswersTheMove(answer);
			var result = bot.startTheMatch().block();
			assertEquals(Outcome.NOT_MOVED, result.getOutcome(), "answer: " + answer);
			assertTrue(result.isWorthTelling(), "answer: " + answer);
			assertNobodyChangedChannel();
		}
		// The same with the teams of the voice channels: the server is off
		theServerCannotSay();
		theServerAnswersTheMove(Optional.empty());
		assertEquals(Outcome.NOT_MOVED, bot.startTheMatch().block().getOutcome());
		assertNobodyChangedChannel();
	}

	@Test
	void withAnOlderPluginTheVoiceChannelsGetTheTeamsMadeOfWhoIsInThem() {
		theServerCannotSay();
		theServerAnswersTheMove(Optional.of(""));
		var result = bot.startTheMatch().block();
		assertEquals(Outcome.BALANCED, result.getOutcome());
		assertEquals(Source.VOICE_CHANNEL, result.getSource());
		assertEquals(List.of(List.of("1", "2", "3", "4")), teamsAskedFor);
		assertEquals(List.of("bot_kick", "ixigo_move \"1,3\""), commands);
		assertEquals(Set.of("1", "3"), movedToTerrorists);
		assertEquals(Set.of("2", "4"), movedToCts);
	}

	@Test
	void theSettingsTakeTheirPartAway() {
		onTheServer(on(1, Side.T), on(2, Side.T));
		settings.put(BotConfigKey.KICK_BOTS, "false");
		settings.put(BotConfigKey.MOVE_TO_VOICE_CHANNEL, "false");
		assertEquals(Outcome.BALANCED, bot.startTheMatch().block().getOutcome());
		assertEquals(List.of("ixigo_move \"1\" \"2\""), commands);
		assertNobodyChangedChannel();
	}

	@Test
	void balanceMovesNobodyBetweenVoiceChannelsAndKicksNoBot() {
		onTheServer(on(1, Side.T), on(2, Side.T));
		assertEquals(Outcome.BALANCED, bot.balanceTheTeams().block().getOutcome());
		assertEquals(List.of("ixigo_move \"1\" \"2\""), commands);
		assertNobodyChangedChannel();
	}

	@Test
	void moveToChannelFollowsTheSidesPlayedAndMakesNoTeams() {
		onTheServer(on(1, Side.CT), on(2, Side.T), on(3, Side.SPECTATOR), on(4, Side.CT));
		assertTrue(bot.moveDiscordUsersInTheAppropriateChannel().block());
		assertEquals(Set.of("2"), movedToTerrorists);
		assertEquals(Set.of("1", "4"), movedToCts);
		assertTrue(teamsAskedFor.isEmpty());
		assertTrue(commands.isEmpty());
	}

	@Test
	void moveToChannelMakesTeamsOfTheVoiceChannelsWhenTheServerCannotSay() {
		theServerCannotSay();
		assertTrue(bot.moveDiscordUsersInTheAppropriateChannel().block());
		assertEquals(Set.of("1", "3"), movedToTerrorists);
		assertEquals(Set.of("2", "4"), movedToCts);
	}

	private void assertNobodyChangedChannel() {
		assertEquals(Set.of(), movedToTerrorists);
		assertEquals(Set.of(), movedToCts);
	}

	private static ServerPlayer on(int steamId, Side side) {
		return new ServerPlayer("" + steamId, "server " + steamId, side);
	}

	private void onTheServer(ServerPlayer... players) {
		when(rcon.getPlayersOnTheServer()).thenReturn(Mono.just(Optional.of(List.of(players))));
	}

	private void theServerCannotSay() {
		when(rcon.getPlayersOnTheServer()).thenReturn(Mono.just(Optional.empty()));
	}

	private void theServerAnswersTheMove(Optional<String> answer) {
		moveAnswer = answer;
	}

	private Bot_configDto setting(BotConfigKey key) {
		Bot_configDto dto = new Bot_configDto();
		dto.setConfig_key(key);
		dto.setConfig_val(settings.get(key));
		return dto;
	}

	private static RestTeams oddAndEven(List<String> steamIds) {
		RestTeam odd = new RestTeam();
		RestTeam even = new RestTeam();
		steamIds.forEach(id -> {
			RestUserAvgScore member = new RestUserAvgScore();
			member.setSteamID(id);
			member.setUserName("known " + id);
			(Integer.parseInt(id) % 2 == 1 ? odd : even).addMember(member);
		});
		RestTeams teams = new RestTeams();
		teams.setTeams(new ArrayList<>(List.of(odd, even)));
		return teams;
	}

	private static DiscordProps properties() {
		DiscordVoiceChannelsProps channels = new DiscordVoiceChannelsProps();
		channels.setTerrorist(TERRORISTS);
		channels.setCt(CTS);
		DiscordProps properties = new DiscordProps();
		properties.setServerId(9L);
		properties.setVoiceChannels(channels);
		return properties;
	}

	private static Member member(long steamId, boolean inVoiceChannel, boolean isBot) {
		User user = mock(User.class);
		when(user.isBot()).thenReturn(isBot);
		when(user.getName()).thenReturn("discord " + steamId);
		GuildVoiceState voice = mock(GuildVoiceState.class);
		when(voice.inAudioChannel()).thenReturn(inVoiceChannel);
		Member member = mock(Member.class);
		when(member.getUser()).thenReturn(user);
		when(member.getIdLong()).thenReturn(100 + steamId);
		when(member.getId()).thenReturn("" + (100 + steamId));
		when(member.getVoiceState()).thenReturn(voice);
		return member;
	}

	private static Users_mapDto mapped(long discordId) {
		Users_mapDto dto = new Users_mapDto();
		dto.setDiscord_id(discordId);
		dto.setDiscord_name("discord " + (discordId - 100));
		dto.setSteam_id("" + (discordId - 100));
		dto.setSteam_name("steam " + (discordId - 100));
		return dto;
	}

	@SuppressWarnings("unchecked")
	private void discord(List<Member> members) {
		Task<List<Member>> loading = mock(Task.class);
		when(loading.onSuccess(any())).thenAnswer(i -> {
			((Consumer<List<Member>>) i.getArgument(0)).accept(members);
			return loading;
		});
		when(guild.loadMembers()).thenReturn(loading);
		when(guild.getMembers()).thenReturn(members);
		VoiceChannel terrorists = mock(VoiceChannel.class);
		VoiceChannel cts = mock(VoiceChannel.class);
		when(guild.getVoiceChannelById(TERRORISTS)).thenReturn(terrorists);
		when(guild.getVoiceChannelById(CTS)).thenReturn(cts);
		when(guild.moveVoiceMember(any(), any())).thenAnswer(i -> {
			Member member = i.getArgument(0);
			(i.getArgument(1) == terrorists ? movedToTerrorists : movedToCts).add("" + (member.getIdLong() - 100));
			return new CompletedRestAction<Void>(jda, (Void) null);
		});
		when(jda.getGuildById(9L)).thenReturn(guild);
		when(usersMap.findById(anyLong())).thenAnswer(i -> Mono.just(mapped(i.getArgument(0))));
		when(usersMap.findAllBySteamId(any())).thenAnswer(i -> {
			List<String> steamIds = i.getArgument(0);
			return Flux.fromIterable(members.stream().map(m -> mapped(m.getIdLong())).filter(m -> steamIds.contains(m.getSteam_id())).collect(Collectors.toList()));
		});
	}
}
