package com.ixigo.discordbot.config.properties;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

/**
 * The password the bot gives rcon-api with every command (iteration 11, Marco's choice of 2026-12-20: rcon-api runs
 * only the commands of callers who know the RCON password): from csgo_props, which reads it from IXIGO_RCON_PASSW.
 */
@Configuration
@ConfigurationProperties(prefix = "ixigo.discord-bot.rcon-api")
public class RconApiProps {
	private String password = "";

	public String getPassword() {
		return password;
	}

	public void setPassword(String password) {
		this.password = password;
	}

	/** Never the password. */
	@Override
	public String toString() {
		return "RconApiProps";
	}
}
