package com.ixigo.discordbot.listeners;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import java.util.stream.Collectors;

import org.junit.jupiter.api.Test;

import com.ixigo.discordbot.models.svc.discord.SvcSteamTeams;
import com.ixigo.discordbot.models.svc.discord.SvcSteamUser;
import com.ixigo.discordbot.teams.BalanceResult;
import com.ixigo.discordbot.teams.BalanceResult.Outcome;
import com.ixigo.discordbot.teams.BalanceResult.Source;

class BalanceMessageTest {
	@Test
	void theTeamsWithTheNamesAsTheyAre() {
		var message = BalanceMessage.of(new BalanceResult(Outcome.BALANCED, Source.SERVER, teams(List.of("Zoë 50%", "**bold** [link](https://example.com)"), List.of())));
		assertEquals("The match restarts in 10 seconds.", message.getDescription());
		assertEquals("- Zoë 50%\n- \\*\\*bold\\*\\* \\[link\\]\\(https://example.com\\)", message.getFields().get(0).getValue());
		assertEquals("nobody", message.getFields().get(1).getValue());
	}

	@Test
	void whatDiscordReadsInANameIsEscaped() {
		assertEquals("\\_a\\_ \\~\\~b\\~\\~ \\|\\|c\\|\\| \\`d\\` \\<@1\\> \\# \\\\", BalanceMessage.asItIs("_a_ ~~b~~ ||c|| `d` <@1> # \\"));
		assertEquals("", BalanceMessage.asItIs(null));
	}

	@Test
	void nobodyPlaying() {
		// An empty server, or one with spectators alone
		var message = BalanceMessage.of(new BalanceResult(Outcome.NOBODY, Source.SERVER, teams(List.of(), List.of())));
		assertEquals("Nobody is playing on the CS2 server.", message.getDescription());
		assertEquals(0, message.getFields().size());
	}

	private static SvcSteamTeams teams(List<String> terrorists, List<String> cts) {
		SvcSteamTeams teams = new SvcSteamTeams();
		teams.setTerrorists(users(terrorists));
		teams.setCt(users(cts));
		return teams;
	}

	private static List<SvcSteamUser> users(List<String> names) {
		return names.stream().map(name -> {
			SvcSteamUser user = new SvcSteamUser();
			user.setUserName(name);
			return user;
		}).collect(Collectors.toList());
	}
}
