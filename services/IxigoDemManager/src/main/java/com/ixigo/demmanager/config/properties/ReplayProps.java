package com.ixigo.demmanager.config.properties;

import java.nio.file.Path;
import java.nio.file.Paths;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

/**
 * Settings of the replays built for the 2D viewer of the UI. Every one has a default, so csgo_props needs
 * no entry: replays are built on demand and kept only in a small temporary cache (ADR-001 in tracking/).
 *
 * @author marco
 *
 */
@Configuration
@ConfigurationProperties(prefix = "ixigo.dem-manager.replays")
public class ReplayProps {
	/** Where built replays are kept; lost when the container is replaced, which is intended */
	private Path cacheFolder = Paths.get(System.getProperty("java.io.tmpdir"), "ixigo-replays");
	/** How many replays the cache keeps; the least recently used go first */
	private int cacheSize = 30;
	/** A build still running after this long is stopped and counts as failed */
	private int buildTimeoutSeconds = 120;
	/** The script that builds a replay; empty means cs2ReplayBuilder.ts beside parser-cs2-exec-path */
	private Path builderScript;
	/** How long a failed build answers 422 before a request may try it again */
	private int failureMemoryMinutes = 10;
	/** How many builds may wait or run at once; a request for another demo gets 503 and asks again */
	private int maxWaitingBuilds = 5;

	public Path getCacheFolder() {
		return cacheFolder;
	}

	public void setCacheFolder(Path cacheFolder) {
		this.cacheFolder = cacheFolder;
	}

	public int getCacheSize() {
		return cacheSize;
	}

	public void setCacheSize(int cacheSize) {
		this.cacheSize = cacheSize;
	}

	public int getBuildTimeoutSeconds() {
		return buildTimeoutSeconds;
	}

	public void setBuildTimeoutSeconds(int buildTimeoutSeconds) {
		this.buildTimeoutSeconds = buildTimeoutSeconds;
	}

	public Path getBuilderScript() {
		return builderScript;
	}

	public void setBuilderScript(Path builderScript) {
		this.builderScript = builderScript;
	}

	public int getFailureMemoryMinutes() {
		return failureMemoryMinutes;
	}

	public void setFailureMemoryMinutes(int failureMemoryMinutes) {
		this.failureMemoryMinutes = failureMemoryMinutes;
	}

	public int getMaxWaitingBuilds() {
		return maxWaitingBuilds;
	}

	public void setMaxWaitingBuilds(int maxWaitingBuilds) {
		this.maxWaitingBuilds = maxWaitingBuilds;
	}
}
