package com.ixigo.demmanager.services.implementations;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import javax.annotation.PostConstruct;
import javax.annotation.PreDestroy;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cloud.client.discovery.DiscoveryClient;
import org.springframework.http.HttpStatus;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ixigo.demmanager.config.properties.DemFileManagerProps;
import com.ixigo.demmanager.config.properties.RealMapsProps;
import com.ixigo.demmanager.constants.ErrorCodes;
import com.ixigo.demmanager.enums.ParserEnvironment;
import com.ixigo.demmanager.models.svc.SvcRealMap;
import com.ixigo.demmanager.realmaps.GameServerFiles;
import com.ixigo.demmanager.realmaps.RealMapName;
import com.ixigo.demmanager.services.interfaces.RealMaps;
import com.ixigo.library.errors.IxigoException;
import com.ixigo.library.messages.IxigoMessageResource;
import com.ixigo.library.security.ServiceSignature;

import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

/**
 * Makes the maps with the Node script in parsers/MapBuilderCS2, one at a time on a thread of its own and only while
 * nobody plays, from the files that server-helper hands out; and keeps each in a folder of its name. A map that is
 * asked for is compared once a day with the game's, and made again when an update has changed it; the old one is
 * served meanwhile, and for as long as the game server no longer has the map.
 *
 * @author marco
 *
 */
public class RealMapsImp implements RealMaps {
	private static final Logger _LOGGER = LoggerFactory.getLogger(RealMapsImp.class);
	private static final String SERVER_HELPER = "ixigo-server-helper";
	private static final String SERVER_HELPER_PATH = "/ixigohelper";
	/** What the builder says of a map it has made: small, where map.json is a megabyte */
	private static final String MADE = "made.json";
	private static final Set<String> FILES = Set.of("map.json", "shape.bin.gz", "pictures.bin");
	private static final int EXIT_ITEM_WITHOUT_THE_MAP = 5;
	/** Server-helper went away while the game's files were being fetched */
	private static final int EXIT_OUT_OF_REACH = 6;
	private static final int MOST_TRIES = 5;
	/** So many times without a word from the game server, a minute apart, and it is taken as off */
	private static final int SILENT_AS_NOBODY = 10;
	/** What the folders with the game's files begin with */
	private static final String WORK = "real-map-";
	/**
	 * The builder is the first to go when the container's memory ends, never a demo's parser or the service itself, and
	 * gives way to whatever else wants the processor
	 */
	private static final List<String> LAST_IN_LINE = Arrays.asList("sh", "-c", "echo 1000 > /proc/self/oom_score_adj; exec nice -n 19 \"$@\"", "map-builder");
	private static final int LINES_KEPT = 12;
	/** Beside the maps' folders: a map still to be made, which a restart is not to forget; and an item that does not have the map a demo gave with it */
	private static final String WANTED = ".wanted";
	private static final String LACKING = ".lacking";

	@Autowired
	private DemFileManagerProps demProps;
	@Autowired
	private RealMapsProps props;
	@Autowired
	private IxigoMessageResource msgSource;
	@Autowired
	private DiscoveryClient discovery;
	@Autowired
	private ServiceSignature signature;

	private final ObjectMapper json = new ObjectMapper();
	private final GameServerFiles gameServer = new GameServerFiles(() -> signature);
	private final ExecutorService builds = oneAtATime("map-builder");
	/** The headers of arriving demos are read beside a build, which can wait for hours */
	private final ExecutorService arrivals = oneAtATime("map-arrivals");
	/** The maps that wait or are being made, and what is being done */
	private final Map<RealMapName, SvcRealMap> coming = new ConcurrentHashMap<>();
	/** The maps that could not be made, with when and what to answer */
	private final Map<RealMapName, Failure> failed = new ConcurrentHashMap<>();
	/** When each ready map was last compared with the game's */
	private final Map<RealMapName, Instant> compared = new ConcurrentHashMap<>();

	/** The builder at work, stopped with the service */
	private volatile Process running;

	/** How a try to make a map ended */
	private enum End {
		DONE, PUT_OFF, OUT_OF_REACH
	}

	private static final class Failure {
		private final Instant when = Instant.now();
		private final HttpStatus status;
		private final String errorCode;

		private Failure(HttpStatus status, String errorCode) {
			this.status = status;
			this.errorCode = errorCode;
		}
	}

	private static ExecutorService oneAtATime(String name) {
		return Executors.newSingleThreadExecutor(r -> {
			Thread t = new Thread(r, name);
			t.setDaemon(true);
			return t;
		});
	}

	/** Removes what a build stopped half way left, and goes on with the maps that waited */
	@PostConstruct
	public void prepareFolder() {
		try {
			Files.createDirectories(props.getFolder());
			try (Stream<Path> all = Files.list(props.getFolder())) {
				// Another program can be making a map here right now (the local stack's folder is also filled by hand)
				all.filter(path -> path.getFileName().toString().matches(".*\\.(making|old)") && isOld(path)).forEach(RealMapsImp::deleteTree);
			}
			try (Stream<Path> all = Files.list(props.getWorkFolder())) {
				all.filter(path -> path.getFileName().toString().startsWith(WORK)).forEach(RealMapsImp::deleteTree);
			}
			_LOGGER.info("Real maps in {}", props.getFolder());
			try (Stream<Path> all = Files.list(props.getFolder())) {
				all.map(path -> path.getFileName().toString()).filter(name -> name.endsWith(WANTED)).sorted()
						.flatMap(name -> RealMapName.of(name.substring(0, name.length() - WANTED.length())).stream()).forEach(this::arrived);
			}
		} catch (IOException e) {
			// The replays go on without them
			_LOGGER.warn("No folder for the real maps at {}: {}", props.getFolder(), e.getMessage());
		}
	}

	private static boolean isOld(Path path) {
		try {
			return Files.getLastModifiedTime(path).toInstant().isBefore(Instant.now().minus(Duration.ofHours(1)));
		} catch (IOException e) {
			return false;
		}
	}

	@PreDestroy
	public void stopBuilds() {
		arrivals.shutdownNow();
		builds.shutdownNow();
		stop(running);
	}

	@Override
	public Mono<SvcRealMap> getRealMap(String name) throws IxigoException {
		return Mono.fromCallable(() -> stateOf(parse(name))).subscribeOn(Schedulers.boundedElastic());
	}

	@Override
	public Mono<Path> getFile(String name, String fileName, String stamp) throws IxigoException {
		return Mono.fromCallable(() -> {
			RealMapName map = parse(name);
			Path file = props.getFolder().resolve(map.toString()).resolve(fileName);
			// Another version's file beside this one's would draw nonsense
			if (!FILES.contains(fileName) || !stampOf(map).filter(s -> s.equals(stamp)).isPresent() || !Files.isRegularFile(file)) {
				throw error(HttpStatus.NOT_FOUND, ErrorCodes.ERROR_REAL_MAP_NOT_FOUND);
			}
			return file;
		}).subscribeOn(Schedulers.boundedElastic());
	}

	@Override
	public void prepareFor(Path demFile) {
		if (props.getMaxWaitingBuilds() <= 0) {
			return;
		}
		arrivals.submit(() -> {
			try {
				mapOf(demFile).ifPresent(this::arrived);
			} catch (InterruptedException e) {
				Thread.currentThread().interrupt();
			} catch (IOException e) {
				_LOGGER.debug("No real map for {}: {}", demFile.getFileName(), e.getMessage());
			}
		});
	}

	/**
	 * A demo of a map is here: it is made if it is not there yet, however long the game server's files are away or somebody
	 * plays. Nobody waits for an answer, so nothing is asked of the game server first, and the most that may wait does not
	 * count.
	 */
	void arrived(RealMapName demos) {
		// The item its demos name was looked into before, and has another map
		RealMapName map = Files.exists(mark(demos, LACKING)) ? demos.official() : demos;
		if (props.getMaxWaitingBuilds() > 0 && !stampOf(map).isPresent() && freshFailure(map) == null) {
			_LOGGER.info("To be made for its demos: {}", map);
			enqueue(map);
		}
	}

	private SvcRealMap stateOf(RealMapName map) {
		Optional<String> stamp = stampOf(map);
		if (stamp.isPresent()) {
			compareAgain(map);
			return SvcRealMap.ready(stamp.get(), sizesOf(map));
		}
		SvcRealMap now = coming.get(map);
		if (now != null) {
			return now;
		}
		Failure failure = freshFailure(map);
		if (failure != null) {
			throw error(failure.status, failure.errorCode);
		}
		askGameServer(map);
		if (coming.size() >= props.getMaxWaitingBuilds()) {
			throw error(HttpStatus.SERVICE_UNAVAILABLE, ErrorCodes.ERROR_REAL_MAPS_BUSY);
		}
		return enqueue(map);
	}

	/** Why a map could not be made a short while ago; null when it can be tried again */
	private Failure freshFailure(RealMapName map) {
		Failure failure = failed.get(map);
		if (failure != null && !Instant.now().isBefore(failure.when.plus(Duration.ofMinutes(props.getFailureMemoryMinutes())))) {
			failed.remove(map, failure);
			return null;
		}
		return failure;
	}

	/** Two requests at the same moment put the map in the queue once */
	private SvcRealMap enqueue(RealMapName map) {
		SvcRealMap waiting = SvcRealMap.coming(SvcRealMap.State.WAITING, null);
		if (coming.putIfAbsent(map, waiting) == null) {
			leaveMark(map, WANTED);
			builds.submit(() -> make(map, false));
		}
		return waiting;
	}

	/** A map the game server does not have is known at once, and not put in the queue */
	private void askGameServer(RealMapName map) {
		try {
			if (!gameServer.has(serverHelper(), map)) {
				failed.put(map, new Failure(HttpStatus.NOT_FOUND, ErrorCodes.ERROR_REAL_MAP_NOT_FOUND));
				throw error(HttpStatus.NOT_FOUND, ErrorCodes.ERROR_REAL_MAP_NOT_FOUND);
			}
		} catch (IOException e) {
			_LOGGER.debug("The game server's files cannot be asked for: {}", e.getMessage());
			throw error(HttpStatus.SERVICE_UNAVAILABLE, ErrorCodes.ERROR_NO_GAME_SERVER);
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw error(HttpStatus.SERVICE_UNAVAILABLE, ErrorCodes.ERROR_NO_GAME_SERVER);
		}
	}

	private void compareAgain(RealMapName map) {
		Instant now = Instant.now();
		Instant before = compared.get(map);
		// The first request after a start compares too: the service may have been away for long
		if (before != null && now.isBefore(before.plus(Duration.ofHours(props.getCheckAgainHours())))) {
			return;
		}
		compared.put(map, now);
		builds.submit(() -> make(map, true));
	}

	/** Makes a map; `isThere` for one that is ready, made again only if the game's has changed */
	private void make(RealMapName map, boolean isThere) {
		// Stopped with the service, it goes on after the next start
		boolean isSettled = true;
		try {
			int away = 0;
			while (true) {
				if (!isThere) {
					coming.put(map, SvcRealMap.coming(SvcRealMap.State.WAITING, null));
				}
				if (!waitUntilNobodyPlays(map, isThere)) {
					// The map that is there stays: compared again when it is next asked for
					compared.remove(map);
					return;
				}
				if (!isThere && stampOf(map).isPresent()) {
					// Made meanwhile, as by a comparison that found its files gone
					return;
				}
				End end = tryToMake(map, isThere);
				if (end == End.DONE) {
					return;
				}
				if (end == End.OUT_OF_REACH && ++away >= MOST_TRIES) {
					fail(map, isThere, "server-helper went away " + away + " times");
					return;
				}
			}
		} catch (InterruptedException e) {
			isSettled = false;
			Thread.currentThread().interrupt();
		} catch (Exception e) {
			fail(map, isThere, e.getMessage());
		} finally {
			if (isSettled && !isThere) {
				removeMark(map, WANTED);
			}
			coming.remove(map);
		}
	}

	/**
	 * Waits until nobody is on the game server: twice in a row, since it says so for a moment while it changes map. A
	 * server that does not answer may be full of people, but not for ten minutes. While server-helper is away nothing can
	 * be made: a map to be made waits for it, for one that is there the answer is false.
	 */
	private boolean waitUntilNobodyPlays(RealMapName map, boolean isThere) throws InterruptedException {
		int nobody = 0;
		int silent = 0;
		while (true) {
			SvcRealMap.State state = SvcRealMap.State.WAITING;
			try {
				Optional<Integer> humans = gameServer.humans(serverHelper());
				silent = humans.isPresent() ? 0 : silent + 1;
				nobody = humans.filter(n -> n == 0).isPresent() ? nobody + 1 : 0;
				if (nobody >= 2 || silent >= SILENT_AS_NOBODY) {
					return true;
				}
				if (nobody == 0) {
					state = SvcRealMap.State.WAITING_FOR_PLAYERS;
				}
			} catch (IOException e) {
				_LOGGER.debug("{} waits for server-helper: {}", map, e.getMessage());
				if (isThere) {
					return false;
				}
				nobody = 0;
			}
			if (!isThere) {
				coming.put(map, SvcRealMap.coming(state, null));
			}
			TimeUnit.SECONDS.sleep(nobody > 0 ? props.getSureAfterSeconds() : props.getAskAgainSeconds());
		}
	}

	private End tryToMake(RealMapName map, boolean isThere) throws IOException, InterruptedException {
		long started = System.currentTimeMillis();
		Process process = null;
		Path work = Files.createTempDirectory(props.getWorkFolder(), WORK);
		AtomicReference<End> stopped = new AtomicReference<>();
		try {
			String serverHelper = serverHelper();
			if (!gameServer.has(serverHelper, map)) {
				if (!isThere) {
					_LOGGER.info("The game server does not have {}", map);
					failed.put(map, new Failure(HttpStatus.NOT_FOUND, ErrorCodes.ERROR_REAL_MAP_NOT_FOUND));
				}
				return End.DONE;
			}
			process = new ProcessBuilder(command(map, serverHelper, work, isThere)).directory(builderScript().getParent().toFile()).redirectErrorStream(true).start();
			running = process;
			List<String> said = follow(process, map, isThere, serverHelper, stopped);
			int exitCode = process.waitFor(1, TimeUnit.MINUTES) ? process.exitValue() : -1;
			if (stopped.get() == End.PUT_OFF) {
				_LOGGER.info("Real map {} put off: somebody plays", map);
				return End.PUT_OFF;
			}
			if (stopped.get() == End.DONE) {
				fail(map, isThere, "not done after " + props.getBuildTimeoutMinutes() + " minutes: " + String.join(" | ", said));
				return End.DONE;
			}
			if (exitCode == EXIT_OUT_OF_REACH) {
				_LOGGER.info("Real map {} put off: {}", map, String.join(" | ", said));
				return End.OUT_OF_REACH;
			}
			if (exitCode == EXIT_ITEM_WITHOUT_THE_MAP) {
				failed.put(map, new Failure(HttpStatus.NOT_FOUND, ErrorCodes.ERROR_REAL_MAP_NOT_FOUND));
				_LOGGER.info("The Workshop item of {} does not have that map: the demo names an item that is not its map's", map);
				leaveMark(map, LACKING);
				arrived(map);
			} else if (exitCode != 0) {
				fail(map, isThere, "exit code " + exitCode + ": " + String.join(" | ", said));
			} else {
				_LOGGER.info("Real map {}: {} ({} s)", map, said.isEmpty() ? "" : said.get(said.size() - 1).trim(), (System.currentTimeMillis() - started) / 1000);
			}
			return End.DONE;
		} catch (IOException e) {
			_LOGGER.info("Real map {} put off: {}", map, e.getMessage());
			return End.OUT_OF_REACH;
		} finally {
			stop(process);
			running = null;
			deleteTree(work);
		}
	}

	private Path mark(RealMapName map, String kind) {
		return props.getFolder().resolve(map + kind);
	}

	private void leaveMark(RealMapName map, String kind) {
		try {
			Files.write(mark(map, kind), new byte[0]);
		} catch (IOException e) {
			// Without it only a restart, or the next demo, is the worse for it
			_LOGGER.warn("Could not write {}: {}", mark(map, kind), e.getMessage());
		}
	}

	private void removeMark(RealMapName map, String kind) {
		try {
			Files.deleteIfExists(mark(map, kind));
		} catch (IOException e) {
			_LOGGER.warn("Could not delete {}: {}", mark(map, kind), e.getMessage());
		}
	}

	private static void stop(Process process) {
		if (process != null && process.isAlive()) {
			process.descendants().forEach(ProcessHandle::destroyForcibly);
			process.destroyForcibly();
		}
	}

	/**
	 * Reads what the builder says as it goes; the last lines, for the log. It is stopped when somebody comes to play
	 * (`stopped` is then PUT_OFF) or when it takes too long (DONE)
	 */
	private List<String> follow(Process process, RealMapName map, boolean isThere, String serverHelper, AtomicReference<End> stopped) throws IOException {
		List<String> last = new ArrayList<>();
		long end = System.nanoTime() + TimeUnit.MINUTES.toNanos(props.getBuildTimeoutMinutes());
		Thread watch = new Thread(() -> {
			try {
				while (!process.waitFor(props.getAskAgainSeconds(), TimeUnit.SECONDS)) {
					stopped.set(isSomebodyThere(serverHelper) ? End.PUT_OFF : System.nanoTime() > end ? End.DONE : null);
					if (stopped.get() != null) {
						stop(process);
						return;
					}
				}
			} catch (InterruptedException e) {
				Thread.currentThread().interrupt();
			}
		}, "map-builder-watch");
		watch.setDaemon(true);
		watch.start();
		try (BufferedReader lines = new BufferedReader(new InputStreamReader(process.getInputStream(), StandardCharsets.UTF_8))) {
			for (String line = lines.readLine(); line != null; line = lines.readLine()) {
				_LOGGER.debug("{}: {}", map, line);
				last.add(line);
				if (last.size() > LINES_KEPT) {
					last.remove(0);
				}
				if (!isThere) {
					coming.put(map, SvcRealMap.coming(SvcRealMap.State.MAKING, line.replaceFirst("^\\s*[\\d.]+ s\\s+", "")));
				}
			}
		} catch (IOException e) {
			// Stopping it closes what is being read
			if (stopped.get() == null) {
				throw e;
			}
		}
		return last;
	}

	private boolean isSomebodyThere(String serverHelper) throws InterruptedException {
		try {
			return gameServer.humans(serverHelper).filter(n -> n > 0).isPresent();
		} catch (IOException e) {
			return false;
		}
	}

	private void fail(RealMapName map, boolean isThere, String reason) {
		_LOGGER.warn("Real map {} could not be made: {}", map, reason);
		if (!isThere) {
			failed.put(map, new Failure(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCodes.ERROR_REAL_MAP_FAILED));
		}
	}

	private List<String> command(RealMapName map, String serverHelper, Path work, boolean isThere) {
		List<String> cmd = new ArrayList<>(demProps.getParserEnvironment() == ParserEnvironment.WINDOWS ? List.of() : LAST_IN_LINE);
		cmd.addAll(Arrays.asList(
				props.getNode(), "--max-old-space-size=" + props.getBuilderMemoryMb(), builderScript().toString(),
				"--map", map.getMap(),
				"--helper", serverHelper,
				"--s2v", props.getSourceViewer().toString(),
				"--out", props.getFolder().resolve(map.toString()).toAbsolutePath().toString(),
				"--work", work.toAbsolutePath().toString()));
		if (map.getWorkshopId() != null) {
			cmd.addAll(Arrays.asList("--workshop", map.getWorkshopId()));
		}
		if (isThere) {
			cmd.add("--if-changed");
		}
		return cmd;
	}

	private Path builderScript() {
		if (props.getBuilderScript() != null) {
			return props.getBuilderScript();
		}
		return demProps.parserCs2ExecPath.toAbsolutePath().getParent().resolveSibling("mapBuilderCs2").resolve("build-map.ts");
	}

	/** The map and the addons of a demo's header, by the parser's own script */
	private Optional<RealMapName> mapOf(Path demFile) throws IOException, InterruptedException {
		Path script = demProps.parserCs2ExecPath.toAbsolutePath().getParent().resolve("mapOf.ts");
		String npx = demProps.getParserEnvironment() == ParserEnvironment.WINDOWS ? "npx.cmd" : "npx";
		Process process = new ProcessBuilder(npx, "ts-node", "--transpile-only", script.toString(), demFile.toAbsolutePath().toString()).directory(script.getParent().toFile()).start();
		String said = new String(process.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
		if (process.waitFor() != 0) {
			return Optional.empty();
		}
		JsonNode header = json.readTree(said);
		return RealMapName.ofDemo(header.path("map").asText(), header.path("addons").asText(""));
	}

	private String serverHelper() throws IOException {
		if (props.getServerHelperUrl() != null && !props.getServerHelperUrl().isBlank()) {
			return props.getServerHelperUrl().replaceAll("/+$", "");
		}
		return discovery.getInstances(SERVER_HELPER).stream().findFirst().map(i -> i.getUri() + SERVER_HELPER_PATH).orElseThrow(() -> new IOException("server-helper is not registered"));
	}

	/** The mark of the version of a map that is there */
	private Optional<String> stampOf(RealMapName map) {
		Path made = props.getFolder().resolve(map.toString()).resolve(MADE);
		if (!Files.isRegularFile(made)) {
			return Optional.empty();
		}
		try {
			return Optional.of(json.readTree(made.toFile()).path("stamp").asText()).filter(s -> !s.isEmpty());
		} catch (IOException e) {
			_LOGGER.warn("{} cannot be read: {}", made, e.getMessage());
			return Optional.empty();
		}
	}

	private Map<String, Long> sizesOf(RealMapName map) {
		Map<String, Long> sizes = new TreeMap<>();
		for (String file : FILES) {
			sizes.put(file, props.getFolder().resolve(map.toString()).resolve(file).toFile().length());
		}
		return sizes;
	}

	private RealMapName parse(String name) {
		return RealMapName.of(name).orElseThrow(() -> error(HttpStatus.BAD_REQUEST, ErrorCodes.ERROR_INVALID_MAP_NAME));
	}

	private static void deleteTree(Path folder) {
		try (Stream<Path> all = Files.walk(folder)) {
			for (Path path : all.sorted(Comparator.reverseOrder()).collect(Collectors.toList())) {
				Files.deleteIfExists(path);
			}
		} catch (IOException e) {
			_LOGGER.warn("Could not delete {}: {}", folder, e.getMessage());
		}
	}

	private IxigoException error(HttpStatus status, String errorCode) {
		return new IxigoException(status, msgSource.getMessage(errorCode), errorCode);
	}
}
