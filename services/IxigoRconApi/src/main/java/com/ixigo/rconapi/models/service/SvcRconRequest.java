package com.ixigo.rconapi.models.service;

import com.fasterxml.jackson.annotation.JsonProperty;

import lombok.experimental.FieldNameConstants;

/** A command for the game server and the caller's password; the server's address and RCON password come from rcon-api's own settings. */
@FieldNameConstants
public class SvcRconRequest {
	@JsonProperty("rcon_command")
	private String rconCmd;
	@JsonProperty("rcon_passw")
	private String rconPassw;

	public String getRconCmd() {
		return rconCmd;
	}

	public void setRconCmd(String rconCmd) {
		this.rconCmd = rconCmd;
	}

	public String getRconPassw() {
		return rconPassw;
	}

	public void setRconPassw(String rconPassw) {
		this.rconPassw = rconPassw;
	}

	/** Never the password. */
	@Override
	public String toString() {
		return String.format("SvcRconRequest[rconCmd=%s]", rconCmd);
	}
}
