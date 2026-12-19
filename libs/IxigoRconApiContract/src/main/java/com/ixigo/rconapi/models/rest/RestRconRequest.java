package com.ixigo.rconapi.models.rest;

import java.io.Serializable;

import com.fasterxml.jackson.annotation.JsonProperty;

import io.swagger.annotations.ApiModelProperty;

/**
 * A command for the game server. rcon-api sends it to the game server of its own settings, with the
 * password of its own settings: a request names neither (fields sent by older callers, such as
 * rcon_host, rcon_port and rcon_passw, are ignored).
 */
public class RestRconRequest implements Serializable {
	private static final long serialVersionUID = 1L;

	@JsonProperty("rcon_command")
	@ApiModelProperty(notes = "The console command to run on the game server, at most 510 bytes", required = true)
	private String rconCmd;

	public String getRconCmd() {
		return rconCmd;
	}

	public void setRconCmd(String rconCmd) {
		this.rconCmd = rconCmd;
	}
}
