package com.ixigo.discordbot.teams;

import com.ixigo.discordbot.models.svc.discord.SvcSteamTeams;

/** What came of balancing the teams: the two teams, where their players were taken from, and whether the game moved them. */
public final class BalanceResult {
	public enum Outcome {
		/** The server moved the players */
		BALANCED,
		/** The teams are made, but the server did not move anybody: it is off, without our plugin, or none of them plays any more */
		NOT_MOVED,
		/** There is nobody to make teams of */
		NOBODY
	}

	public enum Source {
		SERVER, VOICE_CHANNEL
	}

	private final Outcome outcome;
	private final Source source;
	private final SvcSteamTeams teams;

	public BalanceResult(Outcome outcome, Source source, SvcSteamTeams teams) {
		this.outcome = outcome;
		this.source = source;
		this.teams = teams;
	}

	public Outcome getOutcome() {
		return outcome;
	}

	public Source getSource() {
		return source;
	}

	/** Two teams, both empty when there is nobody */
	public SvcSteamTeams getTeams() {
		return teams;
	}

	/** Whether something is to be told to the people who did not ask for it: at the end of the warm-up the bot is quiet when all is well */
	public boolean isWorthTelling() {
		return outcome == Outcome.NOT_MOVED || (outcome == Outcome.BALANCED && source == Source.VOICE_CHANNEL);
	}

	/** What happened, for the chat; the teams' names go beside it */
	public String describe() {
		StringBuilder text = new StringBuilder();
		if (outcome == Outcome.NOBODY) {
			return source == Source.SERVER ? "Nobody is playing on the CS2 server." : "The CS2 server did not tell me who is on it, and there is nobody I know in the voice channels.";
		}
		if (source == Source.VOICE_CHANNEL) {
			text.append("The CS2 server did not tell me who is on it, so I took the people in the voice channels. ");
		}
		text.append(outcome == Outcome.BALANCED ? "The match restarts in 10 seconds." : "I could not move the players on the CS2 server.");
		return text.toString();
	}
}
