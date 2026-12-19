package com.ixigo.rconapi.services.implementations;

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
 * used before, cannot log in on CS2). Neither the password nor the server's answers are logged, and the answers' IP
 * addresses are masked.
 */
public class RconServiceSourceRcon implements RconService {
	private static final Logger LOGGER = LoggerFactory.getLogger(RconServiceSourceRcon.class);

	@Autowired
	private IxigoValidator<SvcRconRequest> validator;
	@Autowired
	private GameServerProps gameServer;
	@Autowired
	private IxigoMessageResource msgSource;

	@Override
	public Mono<String> sendRconCommand(SvcRconRequest request) throws IxigoException {
		ValidationResult result = validator.validate(request);
		if (!result.isValid()) {
			return Mono.error(new ValidationException(IxigoValidatorUtils.fromCollectionErrorToValidationError(result.getErrors())));
		}
		if (gameServer.getHost() == null || gameServer.getHost().isBlank() || gameServer.getPassword() == null || gameServer.getPassword().isBlank()) {
			return Mono.error(new IxigoException(HttpStatus.SERVICE_UNAVAILABLE, msgSource.getMessage("RCON00009"), "RCON00009"));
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
