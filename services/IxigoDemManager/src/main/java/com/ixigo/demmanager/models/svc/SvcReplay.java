package com.ixigo.demmanager.models.svc;

import java.nio.file.Path;

/**
 * Service layer model of a replay asked for by the 2D viewer: either ready, with its gzip file, or still
 * being built
 *
 * @author marco
 *
 */
public class SvcReplay {
	public enum Status {
		READY, BUILDING
	}

	private final Status status;
	private final Path file;

	private SvcReplay(Status status, Path file) {
		this.status = status;
		this.file = file;
	}

	public static SvcReplay ready(Path file) {
		return new SvcReplay(Status.READY, file);
	}

	public static SvcReplay building() {
		return new SvcReplay(Status.BUILDING, null);
	}

	public Status getStatus() {
		return status;
	}

	/** The gzip JSON file of the replay; null while it is being built */
	public Path getFile() {
		return file;
	}
}
