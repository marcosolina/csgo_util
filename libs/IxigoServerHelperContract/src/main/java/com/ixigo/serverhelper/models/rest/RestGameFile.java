package com.ixigo.serverhelper.models.rest;

/** One of the game server's files: enough to fetch it, and to see whether it has changed */
public class RestGameFile {
	private String name;
	private long size;
	/** When it was last changed, in milliseconds since 1970 */
	private long modified;

	public RestGameFile() {
	}

	public RestGameFile(String name, long size, long modified) {
		this.name = name;
		this.size = size;
		this.modified = modified;
	}

	public String getName() {
		return name;
	}

	public void setName(String name) {
		this.name = name;
	}

	public long getSize() {
		return size;
	}

	public void setSize(long size) {
		this.size = size;
	}

	public long getModified() {
		return modified;
	}

	public void setModified(long modified) {
		this.modified = modified;
	}
}
