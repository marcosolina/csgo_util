package com.ixigo.serverhelper.models.rest;

/** How many people are on the game server; null when it does not answer, 0 when the settings name none */
public class RestGamePlayers {
	private Integer humans;

	public RestGamePlayers() {
	}

	public RestGamePlayers(Integer humans) {
		this.humans = humans;
	}

	public Integer getHumans() {
		return humans;
	}

	public void setHumans(Integer humans) {
		this.humans = humans;
	}
}
