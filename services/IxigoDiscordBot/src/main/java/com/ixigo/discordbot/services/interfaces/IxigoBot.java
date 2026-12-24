package com.ixigo.discordbot.services.interfaces;

import java.util.List;

import com.ixigo.discordbot.models.svc.discord.SvcBotConfig;
import com.ixigo.discordbot.models.svc.discord.SvcDiscordUser;
import com.ixigo.discordbot.models.svc.discord.SvcPlayer;
import com.ixigo.discordbot.teams.BalanceResult;
import com.ixigo.enums.BotConfigKey;
import com.ixigo.library.errors.IxigoException;

import net.dv8tion.jda.api.entities.MessageEmbed;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

public interface IxigoBot {
	/**
	 * But the bot online
	 * 
	 * @return
	 * @throws MarcoException
	 */
	public abstract Mono<Boolean> start() throws IxigoException;

	/**
	 * Disconnect the bot
	 * 
	 * @return
	 * @throws MarcoException
	 */
	public abstract Mono<Boolean> stop() throws IxigoException;

	public abstract Flux<SvcDiscordUser> getDiscordUsers() throws IxigoException;

	public abstract void moveAllMembersIntoGeneralChannel() throws IxigoException;

	/** The people in the voice channels go to the one of the side they play on; when the server does not say, to two teams made of them */
	public abstract Mono<Boolean> moveDiscordUsersInTheAppropriateChannel() throws IxigoException;

	/** Makes the teams of who is on the CS2 server and has it move them (IX-080) */
	public abstract Mono<BalanceResult> balanceTheTeams() throws IxigoException;

	/** The end of the warm-up: the bots kicked, the teams made and moved, the voice channels after them */
	public abstract Mono<BalanceResult> startTheMatch() throws IxigoException;

	/** True when the server took the command */
	public abstract Mono<Boolean> restartMatch();

	public abstract Flux<SvcPlayer> getListOfMappedPlayers() throws IxigoException;

	public abstract Mono<Boolean> storePlayersDetails(List<SvcPlayer> players) throws IxigoException;

	public abstract Mono<Boolean> updateBotConfig(SvcBotConfig config) throws IxigoException;

	public abstract Mono<SvcBotConfig> getBotConfig(BotConfigKey key) throws IxigoException;
	public abstract Flux<SvcBotConfig> getBotConfigAll() throws IxigoException;
	
	public abstract Mono<Boolean> makeTeamsAndMoveToVoiceChannel() throws IxigoException;
	
	public abstract Mono<Void> balanceMembersInVoiceChannel() throws IxigoException;
	
	public abstract void sendMessageToGeneralChat(String msg);
	public abstract void sendEmbedMessageToGeneralChat(MessageEmbed me);
}
