package com.ixigo.discordbot.teams;

/** A human on the CS2 server, as our plugin's command {@code ixigo_players} lists them. */
public final class ServerPlayer {
	/** Where a player is; NONE is still choosing */
	public enum Side {
		T, CT, SPECTATOR, NONE
	}

	private final String steamId;
	private final String userName;
	private final Side side;

	public ServerPlayer(String steamId, String userName, Side side) {
		this.steamId = steamId;
		this.userName = userName;
		this.side = side;
	}

	public String getSteamId() {
		return steamId;
	}

	public String getUserName() {
		return userName;
	}

	public Side getSide() {
		return side;
	}
}
