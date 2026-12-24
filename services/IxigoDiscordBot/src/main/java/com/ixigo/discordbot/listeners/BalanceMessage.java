package com.ixigo.discordbot.listeners;

import java.awt.Color;
import java.util.List;
import java.util.stream.Collectors;

import com.ixigo.discordbot.models.svc.discord.SvcSteamUser;
import com.ixigo.discordbot.teams.BalanceResult;

import net.dv8tion.jda.api.EmbedBuilder;
import net.dv8tion.jda.api.entities.MessageEmbed;

/** The chat's message about the teams made. In an embed a player's name calls nobody, whatever is in it. */
public final class BalanceMessage {
	private static final Color GREEN = new Color(42, 255, 137);
	private static final Color ORANGE = new Color(255, 160, 0);

	private BalanceMessage() {
	}

	public static MessageEmbed of(BalanceResult result) {
		var message = new EmbedBuilder().setTitle("Balanced teams").setDescription(result.describe()).setColor(result.getOutcome() == BalanceResult.Outcome.BALANCED ? GREEN : ORANGE);
		if (result.getOutcome() != BalanceResult.Outcome.NOBODY) {
			message.addField("Terrorists", names(result.getTeams().getTerrorists()), true);
			message.addField("Counter-Terrorists", names(result.getTeams().getCt()), true);
		}
		return message.build();
	}

	static String names(List<SvcSteamUser> team) {
		return team.isEmpty() ? "nobody" : team.stream().map(u -> "- " + asItIs(u.getUserName())).collect(Collectors.joining("\n"));
	}

	/** A player's name for a message, shown as it is: without this Discord makes bold text, links and more of what is in it */
	public static String asItIs(String name) {
		return name == null ? "" : name.replaceAll("[\\\\*_~`|<>\\[\\]()#]", "\\\\$0");
	}
}
