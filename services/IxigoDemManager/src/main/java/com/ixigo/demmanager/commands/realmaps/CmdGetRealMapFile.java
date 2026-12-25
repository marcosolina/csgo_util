package com.ixigo.demmanager.commands.realmaps;

import org.springframework.core.io.Resource;

import com.ixigo.library.mediators.web.interfaces.WebCommandRequest;

/** Asks for one of a real map's files, of the version with that stamp */
public class CmdGetRealMapFile implements WebCommandRequest<Resource> {
	private final String name;
	private final String fileName;
	private final String stamp;
	private final Integer part;

	/** `part`: which of the file's parts, from 0; null for the whole file */
	public CmdGetRealMapFile(String name, String fileName, String stamp, Integer part) {
		this.name = name;
		this.fileName = fileName;
		this.stamp = stamp;
		this.part = part;
	}

	public String getName() {
		return name;
	}

	public String getFileName() {
		return fileName;
	}

	public String getStamp() {
		return stamp;
	}

	public Integer getPart() {
		return part;
	}
}
