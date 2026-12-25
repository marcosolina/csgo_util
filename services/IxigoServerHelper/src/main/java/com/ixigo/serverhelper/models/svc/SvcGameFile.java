package com.ixigo.serverhelper.models.svc;

public class SvcGameFile {
	private final String name;
	private final long size;
	private final long modified;

	public SvcGameFile(String name, long size, long modified) {
		this.name = name;
		this.size = size;
		this.modified = modified;
	}

	public String getName() {
		return name;
	}

	public long getSize() {
		return size;
	}

	public long getModified() {
		return modified;
	}
}
