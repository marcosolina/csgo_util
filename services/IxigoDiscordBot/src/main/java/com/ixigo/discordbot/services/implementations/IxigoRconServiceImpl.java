package com.ixigo.discordbot.services.implementations;

import java.net.MalformedURLException;
import java.net.URL;
import java.util.List;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.ixigo.discordbot.config.properties.RconApiEndPoints;
import com.ixigo.discordbot.config.properties.RconApiProps;
import com.ixigo.discordbot.constants.ErrorCodes;
import com.ixigo.discordbot.services.interfaces.IxigoRconService;
import com.ixigo.discordbot.teams.ServerPlayer;
import com.ixigo.discordbot.teams.ServerPlayersAnswer;
import com.ixigo.library.errors.IxigoException;
import com.ixigo.library.rest.interfaces.IxigoWebClientUtils;
import com.ixigo.rconapi.models.rest.RestRconRequest;
import com.ixigo.rconapi.models.rest.RestRconResponse;

import reactor.core.publisher.Mono;

public class IxigoRconServiceImpl implements IxigoRconService {
	private static final Logger _LOGGER = LoggerFactory.getLogger(IxigoRconServiceImpl.class);
	@Autowired
	private IxigoWebClientUtils webClient;
	@Autowired
	private RconApiEndPoints endPoints;
	@Autowired
	private RconApiProps rconApiProps;

	@Override
	public Mono<Optional<List<ServerPlayer>>> getPlayersOnTheServer() {
		_LOGGER.trace("Inside IxigoRconServiceImpl.getPlayersOnTheServer");
		return askCs2(ServerPlayersAnswer.COMMAND).map(answer -> answer.flatMap(ServerPlayersAnswer::parse));
	}

	/** A 200 without an answer is the gateway's, when rcon-api is not registered: not a command that ran. */
	private static boolean ran(ResponseEntity<RestRconResponse> resp) {
		return resp.getStatusCode().is2xxSuccessful() && resp.getBody() != null && resp.getBody().getRconResponse() != null;
	}

	private Mono<ResponseEntity<RestRconResponse>> sendRconCommand(String cmd) {
		_LOGGER.trace("Inside IxigoRconServiceImpl.sendRconCommand");
		try {
			URL url = new URL(endPoints.getPostCommand());
			var req = this.getRconRequest(cmd);
			return webClient.performPostRequest(RestRconResponse.class, url, Optional.of(req));
		} catch (MalformedURLException e) {
			_LOGGER.error(e.getMessage());
			e.printStackTrace();
			throw new IxigoException(HttpStatus.INTERNAL_SERVER_ERROR, e.getMessage(), ErrorCodes.GENERIC_ERROR);
		}
	}

	/** The command and the password rcon-api asks of every caller; it sends the command to the game server of its own settings. */
	private RestRconRequest getRconRequest(String cmd) {
		RestRconRequest rcon = new RestRconRequest();
		rcon.setRconCmd(cmd);
		if (rconApiProps.getPassword() == null || rconApiProps.getPassword().isBlank()) {
			_LOGGER.warn("No RCON password for rcon-api (ixigo.discord-bot.rcon-api.password, IXIGO_RCON_PASSW): it will refuse the command");
		}
		rcon.setRconPassw(rconApiProps.getPassword());
		return rcon;
	}

	/**
	 * The game night's commands on CS2 (ixigo_players, ixigo_move, bot_kick, the restart), by RCON through rcon-api since
	 * iteration 11 (server-helper's console route, which typed them into the game's screen session, is gone). A command
	 * that fails is an answer too, not an error: the bot goes on without it.
	 */
	@Override
	public Mono<Optional<String>> askCs2(String cmd) {
		_LOGGER.debug("Sending a CS2 command of {} characters to rcon-api", cmd.length());
		// @formatter:off
		return Mono.defer(() -> sendRconCommand(cmd))
			.map(resp -> ran(resp) ? Optional.of(resp.getBody().getRconResponse()) : Optional.<String>empty())
			.defaultIfEmpty(Optional.empty())
			.onErrorResume(e -> {
				_LOGGER.error("The CS2 command failed: {}", e.getMessage());
				return Mono.just(Optional.empty());
			});
		// @formatter:on
	}

	@Override
	public Mono<Boolean> sendCs2Command(String cmd) {
		return askCs2(cmd).map(Optional::isPresent);
	}
}
