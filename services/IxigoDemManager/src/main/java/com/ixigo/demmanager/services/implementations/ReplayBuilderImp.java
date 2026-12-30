package com.ixigo.demmanager.services.implementations;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.attribute.FileTime;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import javax.annotation.PostConstruct;
import javax.annotation.PreDestroy;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;

import com.ixigo.demmanager.config.properties.DemFileManagerProps;
import com.ixigo.demmanager.config.properties.ReplayProps;
import com.ixigo.demmanager.constants.ErrorCodes;
import com.ixigo.demmanager.misc.DemFileNames;
import com.ixigo.demmanager.misc.DemFiles;
import com.ixigo.demmanager.enums.ParserEnvironment;
import com.ixigo.demmanager.models.svc.SvcReplay;
import com.ixigo.demmanager.services.interfaces.DemFileFormatChecker;
import com.ixigo.demmanager.services.interfaces.ReplayBuilder;
import com.ixigo.library.errors.IxigoException;
import com.ixigo.library.messages.IxigoMessageResource;

import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

/**
 * Builds replays with the Node script beside the CS2 parser (cs2ReplayBuilder.ts), one at a time on its own
 * thread, and keeps the most recently used ones in a cache folder. A failed build is remembered for a few
 * minutes, so the polling page does not start it again, while a build that failed in a busy moment (a
 * reparse) or a demo uploaded again can be tried later. Beyond a few waiting builds a new one is refused
 * with 503: the page keeps asking, and a request from no page costs nothing.
 *
 * @author marco
 *
 */
public class ReplayBuilderImp implements ReplayBuilder {
	private static final Logger _LOGGER = LoggerFactory.getLogger(ReplayBuilderImp.class);

	/** Letters, digits, dots, dashes and underscores, ending in .dem: nothing that can leave the DEM folder */
	private static final Pattern NIGHT_TOKEN = Pattern.compile("\\d{8}");
	private static final String REPLAY_SUFFIX = ".json.gz";
	private static final String MADE_SUFFIX = ".made";
	private static final int EXIT_NOT_CS2 = 2;
	/** PBDEMS2\0 or HL2DEMO\0 */
	private static final int DEM_HEADER_LENGTH = 8;

	@Autowired
	private DemFileManagerProps demProps;
	@Autowired
	private ReplayProps props;
	@Autowired
	private DemFileFormatChecker formatChecker;
	@Autowired
	private IxigoMessageResource msgSource;

	private final ExecutorService builds = Executors.newSingleThreadExecutor(r -> {
		Thread t = new Thread(r, "replay-builder");
		t.setDaemon(true);
		return t;
	});
	/** DEM files whose build is queued or running; false once another file has taken the demo's place meanwhile */
	private final Map<String, Boolean> building = new ConcurrentHashMap<>();
	/** DEM files whose build failed, with when */
	private final Map<String, Instant> failed = new ConcurrentHashMap<>();

	/**
	 * Starts with an empty cache: a restart, like a new image, may come with another replay builder, and
	 * replays are cheap to build again. Also removes what a build stopped half way left (the script writes
	 * <replay>.<pid>.tmp, then renames it).
	 */
	@PostConstruct
	public void prepareCacheFolder() throws IOException {
		Files.createDirectories(props.getCacheFolder());
		try (DirectoryStream<Path> leftovers = Files.newDirectoryStream(props.getCacheFolder())) {
			for (Path leftover : leftovers) {
				if (Files.isRegularFile(leftover)) {
					Files.deleteIfExists(leftover);
				}
			}
		}
		_LOGGER.info("Replay cache in {}, emptied, {} replays at most", props.getCacheFolder(), props.getCacheSize());
	}

	@PreDestroy
	public void stopBuilds() {
		builds.shutdownNow();
	}

	@Override
	public Mono<SvcReplay> getReplay(String demFileName) throws IxigoException {
		return Mono.fromCallable(() -> replayState(demFileName)).subscribeOn(Schedulers.boundedElastic());
	}

	@Override
	public void forget(String demFileName) {
		building.computeIfPresent(demFileName, (name, isStillItsDemo) -> Boolean.FALSE);
		failed.remove(demFileName);
		deleteQuietly(replayFile(demFileName));
	}

	private SvcReplay replayState(String demFileName) throws IOException {
		if (!DemFileNames.isPlain(demFileName)) {
			throw error(HttpStatus.BAD_REQUEST, ErrorCodes.ERROR_INVALID_DEM_FILE_NAME);
		}

		Path replay = replayFile(demFileName);
		if (Files.exists(replay)) {
			// The cache keeps the most recently used: a read counts as a use
			Files.setLastModifiedTime(replay, FileTime.from(Instant.now()));
			return SvcReplay.ready(replay);
		}
		if (recentlyFailed(demFileName)) {
			throw error(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCodes.ERROR_REPLAY_BUILD_FAILED);
		}
		if (building.containsKey(demFileName)) {
			return SvcReplay.building();
		}

		Path demFile = findDemFile(demFileName).orElseThrow(() -> error(HttpStatus.NOT_FOUND, ErrorCodes.ERROR_DEM_FILE_NOT_FOUND));
		checkCs2DemFile(demFile);
		// Two new demos at the same moment can both pass this check: the limit is approximate, which is enough
		if (building.size() >= props.getMaxWaitingBuilds()) {
			throw error(HttpStatus.SERVICE_UNAVAILABLE, ErrorCodes.ERROR_REPLAY_BUSY);
		}

		// Two requests at the same time start one build
		if (building.putIfAbsent(demFileName, Boolean.TRUE) == null) {
			// The build of this demo may have ended between the first check and now
			if (Files.exists(replay)) {
				building.remove(demFileName);
				return SvcReplay.ready(replay);
			}
			builds.submit(() -> build(demFileName, demFile, replay));
		}
		return SvcReplay.building();
	}

	private boolean recentlyFailed(String demFileName) {
		Instant failedAt = failed.get(demFileName);
		if (failedAt == null) {
			return false;
		}
		if (Instant.now().isBefore(failedAt.plus(Duration.ofMinutes(props.getFailureMemoryMinutes())))) {
			return true;
		}
		failed.remove(demFileName, failedAt);
		return false;
	}

	/**
	 * A CSGO demo has no replay (DEM0011); an empty file, or one whose first bytes are no demo header, cannot
	 * be read at all (DEM0008).
	 */
	private void checkCs2DemFile(Path demFile) throws IOException {
		if (Files.size(demFile) < DEM_HEADER_LENGTH) {
			throw error(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCodes.ERROR_UNKOWN_DEM_FORMAT);
		}
		boolean cs2;
		try {
			cs2 = Boolean.TRUE.equals(formatChecker.isCs2DemFile(demFile.toFile()).block());
		} catch (IxigoException e) {
			if (ErrorCodes.ERROR_UNKOWN_DEM_FORMAT.equals(e.getErrorCode())) {
				throw error(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCodes.ERROR_UNKOWN_DEM_FORMAT);
			}
			throw e;
		}
		if (!cs2) {
			throw error(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCodes.ERROR_REPLAY_NOT_CS2);
		}
	}

	/**
	 * The DEM file in the folder of the night its name gives (yyyy-MM-dd from its second token), or, when it
	 * is not there, wherever it is under the DEM folder: some files sit in the next day's folder.
	 */
	private Optional<Path> findDemFile(String demFileName) throws IOException {
		Path root = demProps.getRootFolder();
		String[] tokens = demFileName.split("-");
		if (tokens.length > 1 && NIGHT_TOKEN.matcher(tokens[1]).matches()) {
			String night = tokens[1].substring(0, 4) + "-" + tokens[1].substring(4, 6) + "-" + tokens[1].substring(6, 8);
			Path expected = root.resolve(night).resolve(demFileName);
			if (Files.isRegularFile(expected)) {
				return Optional.of(expected);
			}
		}
		return DemFiles.under(root).stream().filter(p -> p.getFileName().toString().equals(demFileName) && Files.isRegularFile(p)).findFirst();
	}

	private void build(String demFileName, Path demFile, Path replay) {
		// Not a replay until finish() says that the demo is still the one it was made from
		Path made = replay.resolveSibling(replay.getFileName() + MADE_SUFFIX);
		String failure = null;
		try {
			failure = make(demFileName, demFile, made);
		} finally {
			finish(demFileName, made, replay, failure);
		}
	}

	/** Runs the script. Gives why there is no replay, or null when there is one */
	private String make(String demFileName, Path demFile, Path made) {
		long started = System.currentTimeMillis();
		Path log = null;
		Process process = null;
		try {
			// Room for the new replay before the script moves it in, so the cache never holds more
			evictLeastRecentlyUsed(props.getCacheSize() - 1);
			log = Files.createTempFile("replay-", ".log");
			process = new ProcessBuilder(command(demFile, made))
					.directory(builderScript().getParent().toFile())
					.redirectErrorStream(true)
					.redirectOutput(log.toFile())
					.start();

			if (!process.waitFor(props.getBuildTimeoutSeconds(), TimeUnit.SECONDS)) {
				return "stopped after " + props.getBuildTimeoutSeconds() + " seconds";
			}
			int exitCode = process.exitValue();
			if (exitCode != 0 || !Files.exists(made)) {
				return exitCode == EXIT_NOT_CS2 ? "not a CS2 demo" : "exit code " + exitCode + ": " + lastLine(log);
			}
			_LOGGER.info("Replay of {} built in {} ms, {} KB", demFileName, System.currentTimeMillis() - started, Files.size(made) / 1024);
			return null;
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			return "interrupted";
		} catch (Exception e) {
			return String.valueOf(e.getMessage());
		} finally {
			// Out of time, interrupted (the service stopping) or failed half way: no builder is left running
			if (process != null && process.isAlive()) {
				stopTree(process);
			}
			deleteQuietly(log);
		}
	}

	/**
	 * Puts what was made in its place, or remembers that it failed, unless another file has taken the demo's meanwhile:
	 * then the page asks again, and gets the new one's. One step for forget(), which comes wholly before it or wholly
	 * after: nothing of the old demo's may be there to read in between.
	 */
	private void finish(String demFileName, Path made, Path replay, String failure) {
		if (failure != null) {
			_LOGGER.warn("Replay of {} failed: {}", demFileName, failure);
			deleteTemporaryFiles(demFileName);
		}
		building.compute(demFileName, (name, isStillItsDemo) -> {
			if (!Boolean.TRUE.equals(isStillItsDemo)) {
				return null;
			}
			if (failure != null) {
				failed.put(demFileName, Instant.now());
			} else if (Files.exists(made)) {
				try {
					Files.move(made, replay, StandardCopyOption.REPLACE_EXISTING);
				} catch (IOException e) {
					_LOGGER.warn("Replay of {} could not be put in its place: {}", demFileName, e.getMessage());
					failed.put(demFileName, Instant.now());
				}
			}
			return null;
		});
		deleteQuietly(made);
	}

	/** npx starts node as a child: stops the whole tree */
	private static void stopTree(Process process) {
		process.descendants().forEach(ProcessHandle::destroyForcibly);
		process.destroyForcibly();
	}

	private List<String> command(Path demFile, Path replay) {
		List<String> cmd = new ArrayList<>();
		cmd.add(demProps.getParserEnvironment() == ParserEnvironment.WINDOWS ? "npx.cmd" : "npx");
		cmd.add("ts-node");
		// The image build type-checks the scripts already: skip it here, it costs seconds per build
		cmd.add("--transpile-only");
		cmd.add(builderScript().toString());
		cmd.add(demFile.toAbsolutePath().toString());
		cmd.add(replay.toAbsolutePath().toString());
		return cmd;
	}

	private Path builderScript() {
		if (props.getBuilderScript() != null) {
			return props.getBuilderScript();
		}
		return demProps.parserCs2ExecPath.toAbsolutePath().getParent().resolve("cs2ReplayBuilder.ts");
	}

	private Path replayFile(String demFileName) {
		String baseName = demFileName.substring(0, demFileName.length() - ".dem".length());
		return props.getCacheFolder().resolve(baseName + REPLAY_SUFFIX);
	}

	/** A build stopped half way leaves its temporary file */
	private void deleteTemporaryFiles(String demFileName) {
		try (DirectoryStream<Path> leftovers = Files.newDirectoryStream(props.getCacheFolder(), "*.tmp")) {
			for (Path leftover : leftovers) {
				if (leftover.getFileName().toString().startsWith(replayFile(demFileName).getFileName().toString())) {
					Files.deleteIfExists(leftover);
				}
			}
		} catch (IOException e) {
			_LOGGER.warn("Could not clean the temporary files of {}: {}", demFileName, e.getMessage());
		}
	}

	/** Removes the least recently used replays until at most {@code keep} are left */
	private void evictLeastRecentlyUsed(int keep) throws IOException {
		List<File> replays;
		try (Stream<Path> files = Files.list(props.getCacheFolder())) {
			replays = files.filter(p -> p.getFileName().toString().endsWith(REPLAY_SUFFIX)).map(Path::toFile)
					.sorted(Comparator.comparingLong(File::lastModified).reversed()).collect(Collectors.toList());
		}
		for (File old : replays.subList(Math.min(Math.max(keep, 0), replays.size()), replays.size())) {
			if (!old.delete()) {
				_LOGGER.warn("Could not remove {} from the replay cache", old.getName());
			}
		}
	}

	private static String lastLine(Path log) {
		try {
			List<String> lines = Files.readAllLines(log, StandardCharsets.UTF_8);
			for (int i = lines.size() - 1; i >= 0; i--) {
				if (!lines.get(i).isBlank()) {
					return lines.get(i).trim();
				}
			}
		} catch (IOException e) {
			return "no output (" + e.getMessage() + ")";
		}
		return "no output";
	}

	private static void deleteQuietly(Path file) {
		if (file == null) {
			return;
		}
		try {
			Files.deleteIfExists(file);
		} catch (IOException e) {
			_LOGGER.warn("Could not delete {}: {}", file, e.getMessage());
		}
	}

	private IxigoException error(HttpStatus status, String errorCode) {
		return new IxigoException(status, msgSource.getMessage(errorCode), errorCode);
	}
}
