package com.ixigo.demmanager.config.properties;

import java.nio.file.Path;
import java.nio.file.Paths;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

/**
 * Settings of the maps' real walls and textures for the 3D view of the replays (ADR-010 in tracking/), made here
 * when first needed and kept. Every one has a default for the dem-manager image.
 *
 * @author marco
 *
 */
@Configuration
@ConfigurationProperties(prefix = "ixigo.dem-manager.real-maps")
public class RealMapsProps {
	/** Where the maps are kept, one folder each: a volume of its own, since they take minutes to make */
	private Path folder = Paths.get(System.getProperty("java.io.tmpdir"), "ixigo-real-maps");
	/** The script that makes a map; empty means mapBuilderCs2/build-map.ts beside the CS2 parser's folder */
	private Path builderScript;
	/** What runs the script */
	private String node = "node";
	/** Source 2 Viewer's command-line tool, which reads the game's files */
	private Path sourceViewer = Paths.get("/s2v/Source2Viewer-CLI");
	/** Where the game's files are put while a map is made (some gigabytes), and removed after */
	private Path workFolder = Paths.get(System.getProperty("java.io.tmpdir"));
	/** Server-helper's address with its context path; empty means the one that is registered in Eureka */
	private String serverHelperUrl;
	/** A build still running after this long is stopped and counts as failed */
	private int buildTimeoutMinutes = 30;
	/** The most memory the script may take: the largest maps need about 6 GB */
	private int builderMemoryMb = 9000;
	/** How long a map that could not be made, or that the game server lacks, is not tried again */
	private int failureMemoryMinutes = 60;
	/** How many maps may wait to be made */
	private int maxWaitingBuilds = 20;
	/** After how long a map that is asked for is compared again with the game's, which updates change */
	private int checkAgainHours = 24;
	/** While people play no map is made: how often to ask whether they still do, and whether server-helper is back */
	private int askAgainSeconds = 60;
	/** Nobody is on the game server when it says so twice, so far apart: it also does for a moment while it changes map */
	private int sureAfterSeconds = 10;

	public Path getFolder() {
		return folder;
	}

	public void setFolder(Path folder) {
		this.folder = folder;
	}

	public Path getBuilderScript() {
		return builderScript;
	}

	public void setBuilderScript(Path builderScript) {
		this.builderScript = builderScript;
	}

	public String getNode() {
		return node;
	}

	public void setNode(String node) {
		this.node = node;
	}

	public Path getSourceViewer() {
		return sourceViewer;
	}

	public void setSourceViewer(Path sourceViewer) {
		this.sourceViewer = sourceViewer;
	}

	public Path getWorkFolder() {
		return workFolder;
	}

	public void setWorkFolder(Path workFolder) {
		this.workFolder = workFolder;
	}

	public String getServerHelperUrl() {
		return serverHelperUrl;
	}

	public void setServerHelperUrl(String serverHelperUrl) {
		this.serverHelperUrl = serverHelperUrl;
	}

	public int getBuildTimeoutMinutes() {
		return buildTimeoutMinutes;
	}

	public void setBuildTimeoutMinutes(int buildTimeoutMinutes) {
		this.buildTimeoutMinutes = buildTimeoutMinutes;
	}

	public int getBuilderMemoryMb() {
		return builderMemoryMb;
	}

	public void setBuilderMemoryMb(int builderMemoryMb) {
		this.builderMemoryMb = builderMemoryMb;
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

	public int getCheckAgainHours() {
		return checkAgainHours;
	}

	public void setCheckAgainHours(int checkAgainHours) {
		this.checkAgainHours = checkAgainHours;
	}

	public int getSureAfterSeconds() {
		return sureAfterSeconds;
	}

	public void setSureAfterSeconds(int sureAfterSeconds) {
		this.sureAfterSeconds = sureAfterSeconds;
	}

	public int getAskAgainSeconds() {
		return askAgainSeconds;
	}

	public void setAskAgainSeconds(int askAgainSeconds) {
		this.askAgainSeconds = askAgainSeconds;
	}
}
