package com.ixigo.rconapi.models.rest;

import java.io.Serializable;

import com.fasterxml.jackson.annotation.JsonProperty;

import io.swagger.annotations.ApiModelProperty;

/**
 * A command for the game server, with the password that lets a caller send one (iteration 11, Marco's
 * choice of 2026-12-20: only people who know the RCON password may send commands). rcon-api sends it to
 * the game server of its own settings, logged in with the RCON password of its own settings: a request
 * never names the server (rcon_host and rcon_port, sent by older callers, are ignored).
 */
public class RestRconRequest implements Serializable {
	private static final long serialVersionUID = 1L;

	@JsonProperty("rcon_command")
	@ApiModelProperty(notes = "The console command to run on the game server, at most 510 bytes", required = true)
	private String rconCmd;

	@JsonProperty("rcon_passw")
	@ApiModelProperty(notes = "The RCON password: without the right one the command is refused (401, RCON00012)", required = true)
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
		return String.format("RestRconRequest[rconCmd=%s]", rconCmd);
	}
}
