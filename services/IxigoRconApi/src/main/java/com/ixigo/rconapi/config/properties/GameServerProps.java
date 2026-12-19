package com.ixigo.rconapi.config.properties;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

/**
 * The game server that rcon-api sends every command to, and its RCON password (from csgo_props, which
 * reads them from IXIGO_RCON_HOST, IXIGO_RCON_PORT and IXIGO_RCON_PASSW). A request carries only the
 * command: the password never leaves the services.
 */
@Configuration
@ConfigurationProperties(prefix = "ixigo.rcon-api.game-server")
public class GameServerProps {
	/** Empty: no game server configured, every command refused with RCON00009. */
	private String host = "";
	private int port = 27015;
	private String password = "";
	private int connectTimeoutMs = 5000;
	private int readTimeoutMs = 10000;
	/** CS2 answers cvarlist with about 360 KB. */
	private int maxAnswerBytes = 4 * 1024 * 1024;

	public String getHost() {
		return host;
	}

	public void setHost(String host) {
		this.host = host;
	}

	public int getPort() {
		return port;
	}

	public void setPort(int port) {
		this.port = port;
	}

	public String getPassword() {
		return password;
	}

	public void setPassword(String password) {
		this.password = password;
	}

	public int getConnectTimeoutMs() {
		return connectTimeoutMs;
	}

	public void setConnectTimeoutMs(int connectTimeoutMs) {
		this.connectTimeoutMs = connectTimeoutMs;
	}

	public int getReadTimeoutMs() {
		return readTimeoutMs;
	}

	public void setReadTimeoutMs(int readTimeoutMs) {
		this.readTimeoutMs = readTimeoutMs;
	}

	public int getMaxAnswerBytes() {
		return maxAnswerBytes;
	}

	public void setMaxAnswerBytes(int maxAnswerBytes) {
		this.maxAnswerBytes = maxAnswerBytes;
	}

	/** Never the password. */
	@Override
	public String toString() {
		return String.format("%s:%d", host, port);
	}
}
