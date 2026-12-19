package com.ixigo.rconapi.validators.service;

import java.nio.charset.StandardCharsets;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.ixigo.library.messages.IxigoMessageResource;
import com.ixigo.library.validators.IxigoValidator;
import com.ixigo.rconapi.models.service.SvcRconRequest;
import com.ixigo.rconapi.rcon.SourceRconClient;

@Component
public class ValidatorSvcRconCommand extends IxigoValidator<SvcRconRequest> {
	@Autowired
	private IxigoMessageResource msgSource;

	@Override
	public void rules() {
		// @formatter:off
		// The command itself is not echoed back in the errors (an empty attempted value): it may hold anything typed
		ruleFor(SvcRconRequest::getRconCmd)
	        .must(cmd -> cmd != null && !cmd.isBlank())
	        .withMessage(msgSource.getMessage("RCON00004"))
	        .withCode("RCON00004")
	        .withAttempedValue(request -> "")
	        .withFieldName(this.getJsonPropertyName(SvcRconRequest.Fields.rconCmd));

		ruleFor(SvcRconRequest::getRconCmd)
	        .must(cmd -> cmd == null || (cmd.indexOf('\0') < 0 && cmd.getBytes(StandardCharsets.UTF_8).length <= SourceRconClient.MAX_COMMAND_BYTES))
	        .withMessage(msgSource.getMessage("RCON00008"))
	        .withCode("RCON00008")
	        .withAttempedValue(request -> "")
	        .withFieldName(this.getJsonPropertyName(SvcRconRequest.Fields.rconCmd));
		// @formatter:on
	}

}
