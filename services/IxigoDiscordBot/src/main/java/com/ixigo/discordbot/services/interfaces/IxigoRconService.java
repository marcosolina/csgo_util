package com.ixigo.discordbot.services.interfaces;

import java.util.List;
import java.util.Optional;

import com.ixigo.discordbot.teams.ServerPlayer;

import reactor.core.publisher.Mono;

public interface IxigoRconService {
	/** The humans on the CS2 server, spectators too; empty when it cannot say: it is off, or its plugin lacks the command (never an error). */
	public Mono<Optional<List<ServerPlayer>>> getPlayersOnTheServer();

	/** What the CS2 server says to a console command, empty text when it says nothing; empty when it could not be asked (never an error). */
	public Mono<Optional<String>> askCs2(String cmd);

	/** A CS2 console command by RCON through rcon-api: true when it ran, false when it failed (never an error). */
	public Mono<Boolean> sendCs2Command(String cmd);
}
