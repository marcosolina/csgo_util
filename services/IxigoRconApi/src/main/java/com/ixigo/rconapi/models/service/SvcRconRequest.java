package com.ixigo.rconapi.models.service;

import com.fasterxml.jackson.annotation.JsonProperty;

import lombok.experimental.FieldNameConstants;

/** A command for the game server; its address and password come from rcon-api's own settings. */
@FieldNameConstants
public class SvcRconRequest {
	@JsonProperty("rcon_command")
	private String rconCmd;

	public String getRconCmd() {
		return rconCmd;
	}

	public void setRconCmd(String rconCmd) {
		this.rconCmd = rconCmd;
	}
}
