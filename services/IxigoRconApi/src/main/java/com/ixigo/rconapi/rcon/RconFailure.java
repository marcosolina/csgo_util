package com.ixigo.rconapi.rcon;

/** Why an RCON command did not run, or its answer was lost. */
public enum RconFailure {
	/** The command is empty, too long or holds a null character: not sent. */
	BAD_COMMAND,
	/** No connection to the server's address and port (the server is off, or RCON is not open there). */
	UNREACHABLE,
	/** The server refused the password (its login answer's id is -1). */
	LOGIN_REFUSED,
	/**
	 * The server closed the connection before answering the login: still starting (Docker's port forwarding accepts
	 * a connection while the game is not listening yet), RCON not open there, or this address shut out by CS2 after
	 * too many wrong passwords.
	 */
	LOGIN_CLOSED,
	/** The server did not answer in time. */
	NO_ANSWER,
	/** The server closed the connection after the login, before the answer's end. */
	CLOSED,
	/** The server sent something that is not a readable answer, or an answer too long. */
	BAD_ANSWER
}
