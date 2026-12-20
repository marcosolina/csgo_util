package com.ixigo.rconapi.services.implementations;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;

import com.ixigo.library.errors.IxigoException;
import com.ixigo.library.messages.IxigoMessageResource;
import com.ixigo.library.validators.IxigoValidator;
import com.ixigo.library.validators.IxigoValidatorUtils;
import com.ixigo.library.validators.ValidationException;
import com.ixigo.rconapi.config.properties.GameServerProps;
import com.ixigo.rconapi.models.service.SvcRconRequest;
import com.ixigo.rconapi.rcon.AddressMask;
import com.ixigo.rconapi.rcon.SecretMask;
import com.ixigo.rconapi.rcon.RconException;
import com.ixigo.rconapi.rcon.SourceRconClient;
import com.ixigo.rconapi.services.interfaces.RconService;

import br.com.fluentvalidator.context.ValidationResult;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

/**
 * Sends a command to the configured game server with our own Source RCON client (IX-082: Steam Condenser,
 * used before, cannot log in on CS2), for a caller who gives the right password (Marco, 2026-12-20): a wrong or missing
 * one is refused before any connection, so guesses never reach the game server, which shuts an address out after a few
 * wrong logins. Neither the passwords nor the server's answers are logged, and the answers' IP addresses and passwords
 * are masked.
 */
public class RconServiceSourceRcon implements RconService {
	private static final Logger LOGGER = LoggerFactory.getLogger(RconServiceSourceRcon.class);
	/** A refusal answers after this long, so that guessing the password through the open route is slow. */
	private static final Duration REFUSAL_DELAY = Duration.ofSeconds(1);

	@Autowired
	private IxigoValidator<SvcRconRequest> validator;
	@Autowired
	private GameServerProps gameServer;
	@Autowired
	private IxigoMessageResource msgSource;

	@Override
	public Mono<String> sendRconCommand(SvcRconRequest request) throws IxigoException {
		if (gameServer.getHost() == null || gameServer.getHost().isBlank() || gameServer.getPassword() == null || gameServer.getPassword().isBlank()) {
			return Mono.error(new IxigoException(HttpStatus.SERVICE_UNAVAILABLE, msgSource.getMessage("RCON00009"), "RCON00009"));
		}
		// The password first: a caller without it learns nothing about the command
		if (!sameText(request.getRconPassw(), gameServer.getCallersPassword())) {
			LOGGER.warn("RCON command refused: the caller's password is missing or wrong");
			return Mono.delay(REFUSAL_DELAY).then(Mono.error(new IxigoException(HttpStatus.UNAUTHORIZED, msgSource.getMessage("RCON00012"), "RCON00012")));
		}
		ValidationResult result = validator.validate(request);
		if (!result.isValid()) {
			return Mono.error(new ValidationException(IxigoValidatorUtils.fromCollectionErrorToValidationError(result.getErrors())));
		}

		String command = request.getRconCmd();
		SourceRconClient client = new SourceRconClient(gameServer.getHost(), gameServer.getPort(), gameServer.getConnectTimeoutMs(), gameServer.getReadTimeoutMs(),
				gameServer.getMaxAnswerBytes());
		return Mono.fromCallable(() -> {
			long start = System.currentTimeMillis();
			try {
				// The addresses masked: the route is open to whoever reaches the UI (IX-085), and status lists the players'
				String answer = AddressMask.mask(SecretMask.mask(client.execute(gameServer.getPassword(), command), gameServer.getPassword()));
				LOGGER.debug("RCON command of {} characters sent to {}, answered with {} characters in {} ms", command.length(), gameServer, answer.length(),
						System.currentTimeMillis() - start);
				return answer;
			} catch (RconException e) {
				LOGGER.warn("RCON command of {} characters to {} failed after {} ms: {} ({})", command.length(), gameServer, System.currentTimeMillis() - start,
						e.getFailure(), e.getMessage());
				throw toIxigoException(e);
			}
		}).subscribeOn(Schedulers.boundedElastic());
	}

	/** In a time that does not depend on where the texts differ; an empty text never matches. */
	private static boolean sameText(String given, String expected) {
		if (given == null || given.isEmpty() || expected == null || expected.isEmpty()) {
			return false;
		}
		return MessageDigest.isEqual(given.getBytes(StandardCharsets.UTF_8), expected.getBytes(StandardCharsets.UTF_8));
	}

	private IxigoException toIxigoException(RconException e) {
		switch (e.getFailure()) {
		case BAD_COMMAND:
			return error(HttpStatus.BAD_REQUEST, "RCON00008", e);
		case UNREACHABLE:
			return error(HttpStatus.BAD_GATEWAY, "RCON00005", e);
		case LOGIN_REFUSED:
			return error(HttpStatus.BAD_GATEWAY, "RCON00006", e);
		case LOGIN_CLOSED:
			return error(HttpStatus.BAD_GATEWAY, "RCON00011", e);
		case NO_ANSWER:
			return error(HttpStatus.GATEWAY_TIMEOUT, "RCON00010", e);
		case CLOSED:
		case BAD_ANSWER:
		default:
			return error(HttpStatus.BAD_GATEWAY, "RCON00007", e);
		}
	}

	private IxigoException error(HttpStatus status, String code, RconException e) {
		return new IxigoException(status, String.format("%s (%s)", msgSource.getMessage(code), e.getMessage()), code);
	}
}
