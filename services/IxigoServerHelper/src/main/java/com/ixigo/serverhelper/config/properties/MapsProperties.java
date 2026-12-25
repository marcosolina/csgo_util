package com.ixigo.serverhelper.config.properties;

import java.nio.file.Path;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@ConfigurationProperties(prefix = "com.ixigo.serverhelper.maps")
public class MapsProperties {
	private Path rootFolder;
	/** Where the Workshop's items are; by default where the dedicated server downloads them */
	private Path workshopFolder;
	/** Where the game server answers how many are on it; empty when there is none */
	private String gameServerHost = "127.0.0.1";
	private int gameServerPort = 27015;

	public Path getRootFolder() {
		return rootFolder;
	}

	public void setRootFolder(Path rootFolder) {
		this.rootFolder = rootFolder;
	}

	public Path getWorkshopFolder() {
		return workshopFolder;
	}

	public void setWorkshopFolder(Path workshopFolder) {
		this.workshopFolder = workshopFolder;
	}

	public String getGameServerHost() {
		return gameServerHost;
	}

	public void setGameServerHost(String gameServerHost) {
		this.gameServerHost = gameServerHost;
	}

	public int getGameServerPort() {
		return gameServerPort;
	}

	public void setGameServerPort(int gameServerPort) {
		this.gameServerPort = gameServerPort;
	}
}
