package com.ixigo.rconapi.rcon;

/** An RCON command that did not run, or whose answer was lost; the message never holds the password. */
public class RconException extends Exception {
	private static final long serialVersionUID = 1L;
	private final RconFailure failure;

	public RconException(RconFailure failure, String message) {
		super(message);
		this.failure = failure;
	}

	public RconFailure getFailure() {
		return failure;
	}
}
