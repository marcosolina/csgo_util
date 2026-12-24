package com.ixigo.discordbot.handlers.event;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.after;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import com.ixigo.discordbot.commands.events.EventReceivedCmd;
import com.ixigo.discordbot.models.svc.discord.SvcBotConfig;
import com.ixigo.discordbot.models.svc.discord.SvcSteamTeams;
import com.ixigo.discordbot.models.svc.discord.SvcSteamUser;
import com.ixigo.discordbot.services.interfaces.IxigoBot;
import com.ixigo.discordbot.teams.BalanceResult;
import com.ixigo.discordbot.teams.BalanceResult.Outcome;
import com.ixigo.discordbot.teams.BalanceResult.Source;
import com.ixigo.enums.BotConfigKey;
import com.ixigo.enums.BotConfigValueType;
import com.ixigo.eventdispatcher.enums.EventType;
import com.ixigo.eventdispatcher.models.rest.DispatchedEventMessage;

import net.dv8tion.jda.api.entities.MessageEmbed;
import reactor.core.publisher.Mono;

/** The end of the warm-up: the teams made, and the chat told only when something is not as it should be. */
class EventHandlerTest {
	private final IxigoBot bot = mock(IxigoBot.class);
	private final EventHandler handler = new EventHandler();

	private void warmupEnds(boolean autobalance, Outcome outcome, Source source) {
		ReflectionTestUtils.setField(handler, "botService", bot);
		when(bot.getBotConfig(BotConfigKey.AUTOBALANCE)).thenReturn(Mono.just(new SvcBotConfig(BotConfigKey.AUTOBALANCE, Boolean.toString(autobalance), BotConfigValueType.BOOLEAN)));
		when(bot.startTheMatch()).thenReturn(Mono.just(new BalanceResult(outcome, source, teams("a", "b"))));
		DispatchedEventMessage message = new DispatchedEventMessage();
		message.setEventType(EventType.WARMUP_END);
		handler.handle(new EventReceivedCmd(message)).block();
	}

	private static SvcSteamTeams teams(String terrorist, String ct) {
		SvcSteamTeams teams = new SvcSteamTeams();
		teams.setTerrorists(new ArrayList<>(List.of(user(terrorist))));
		teams.setCt(new ArrayList<>(List.of(user(ct))));
		return teams;
	}

	private static SvcSteamUser user(String name) {
		SvcSteamUser user = new SvcSteamUser();
		user.setUserName(name);
		return user;
	}

	@Test
	void isQuietWhenAllIsWell() {
		warmupEnds(true, Outcome.BALANCED, Source.SERVER);
		verify(bot, timeout(2000)).startTheMatch();
		verify(bot, after(200).never()).sendEmbedMessageToGeneralChat(any());
	}

	@Test
	void saysWhenTheServerCouldNotSayWhoIsOnIt() {
		warmupEnds(true, Outcome.BALANCED, Source.VOICE_CHANNEL);
		ArgumentCaptor<MessageEmbed> message = ArgumentCaptor.forClass(MessageEmbed.class);
		verify(bot, timeout(2000)).sendEmbedMessageToGeneralChat(message.capture());
		assertTrue(message.getValue().getDescription().contains("voice channels"));
		assertEquals("- a", message.getValue().getFields().get(0).getValue());
		assertEquals("- b", message.getValue().getFields().get(1).getValue());
	}

	@Test
	void doesNothingWithTheAutomaticBalanceOff() {
		warmupEnds(false, Outcome.BALANCED, Source.SERVER);
		verify(bot, after(300).never()).startTheMatch();
	}
}
