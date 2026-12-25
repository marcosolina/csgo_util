package com.ixigo.demmanager.services.implementations;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.nio.file.attribute.PosixFilePermissions;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.BooleanSupplier;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledOnOs;
import org.junit.jupiter.api.condition.OS;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.ArgumentMatchers;
import org.mockito.Mockito;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;

import com.ixigo.demmanager.config.properties.DemFileManagerProps;
import com.ixigo.demmanager.config.properties.RealMapsProps;
import com.ixigo.demmanager.enums.ParserEnvironment;
import com.ixigo.demmanager.models.svc.SvcRealMap;
import com.ixigo.demmanager.realmaps.RealMapName;
import com.ixigo.library.errors.IxigoException;
import com.ixigo.library.messages.IxigoMessageResource;
import com.sun.net.httpserver.HttpServer;

/**
 * When a map is made and when it is not, with a server-helper of the test's own and a shell script in the builder's
 * place, which notes each time it is run
 */
@EnabledOnOs(OS.LINUX)
class RealMapsImpTest {
	@TempDir
	Path folder;
	private final RealMapsProps props = new RealMapsProps();
	private RealMapsImp maps = new RealMapsImp();
	private final Set<String> absent = ConcurrentHashMap.newKeySet();
	private HttpServer serverHelper;
	private int port;
	private volatile String humans = "0";

	@BeforeEach
	void start() throws IOException {
		startServerHelper(0);
		port = serverHelper.getAddress().getPort();
		props.setFolder(folder.resolve("maps"));
		props.setWorkFolder(Files.createDirectory(folder.resolve("work")));
		props.setBuilderScript(folder.resolve("build-map.ts"));
		props.setServerHelperUrl("http://localhost:" + port);
		props.setAskAgainSeconds(1);
		props.setSureAfterSeconds(0);
		builder("");
		setUp();
	}

	private void setUp() {
		DemFileManagerProps demProps = new DemFileManagerProps();
		demProps.setParserEnvironment(ParserEnvironment.RASP);
		IxigoMessageResource messages = Mockito.mock(IxigoMessageResource.class);
		Mockito.when(messages.getMessage(ArgumentMatchers.anyString())).thenAnswer(call -> call.getArgument(0));
		ReflectionTestUtils.setField(maps, "props", props);
		ReflectionTestUtils.setField(maps, "demProps", demProps);
		ReflectionTestUtils.setField(maps, "msgSource", messages);
	}

	@AfterEach
	void stop() {
		maps.stopBuilds();
		serverHelper.stop(0);
	}

	@Test
	void makesAMapOnceAndKeepsIt() throws Exception {
		maps.prepareFolder();
		assertEquals(SvcRealMap.State.WAITING, state("de_one"));
		// Asked for twice meanwhile, as by two people
		state("de_one");
		await(() -> isReady("de_one"));
		assertEquals("2-1", maps.getRealMap("de_one").block().getStamp());
		assertEquals(1, runs().stream().filter(run -> !run.contains("--if-changed")).count(), runs().toString());
		await(() -> filesIn(props.getWorkFolder()).isEmpty());
	}

	@Test
	void makesNoneWhilePeoplePlayNorWhenItCannotBeKnown() throws Exception {
		maps.prepareFolder();
		for (String said : List.of("3", "null")) {
			humans = said;
			state("de_one");
			await(() -> state("de_one") == SvcRealMap.State.WAITING_FOR_PLAYERS);
			Thread.sleep(2500);
			assertEquals(List.of(), runs(), "with " + said + " people");
		}
		humans = "0";
		await(() -> isReady("de_one"));
	}

	@Test
	void stopsWhenSomebodyJoinsAndBeginsAgainWhenTheyHaveLeft() throws Exception {
		maps.prepareFolder();
		builder("[ -e " + folder + "/second ] || { touch " + folder + "/second; echo '1.0 s  the light'; sleep 300; }");
		state("de_one");
		await(() -> state("de_one") == SvcRealMap.State.MAKING);
		humans = "1";
		await(() -> state("de_one") == SvcRealMap.State.WAITING_FOR_PLAYERS);
		assertTrue(filesIn(props.getWorkFolder()).isEmpty(), "the game's files are not left behind");
		assertEquals(1, runs().size());
		humans = "0";
		await(() -> isReady("de_one"));
		assertEquals(2, runs().size());
	}

	@Test
	void waitsForAServerHelperThatWentAway() throws Exception {
		maps.prepareFolder();
		// The builder's own word for it: 6
		builder("[ -e " + folder + "/second ] || { touch " + folder + "/second; exit 6; }");
		state("de_one");
		await(() -> runs().size() == 1);
		serverHelper.stop(0);
		Thread.sleep(1500);
		assertEquals(SvcRealMap.State.WAITING, state("de_one"), "it waits, and has not failed");
		// Another map cannot even be asked for now
		assertEquals(HttpStatus.SERVICE_UNAVAILABLE, refusal("de_two"));
		startServerHelper(port);
		await(() -> isReady("de_one"));
	}

	@Test
	void remembersWhatCannotBeMade() throws Exception {
		maps.prepareFolder();
		absent.add("de_absent");
		assertEquals(HttpStatus.NOT_FOUND, refusal("de_absent"));
		assertEquals(HttpStatus.BAD_REQUEST, refusal("../de_one"));
		builder("echo broken; exit 1");
		state("de_one");
		await(() -> refusal("de_one") == HttpStatus.UNPROCESSABLE_ENTITY);
		refusal("de_one");
		assertEquals(1, runs().size());
	}

	@Test
	void makesTheOfficialMapWhenTheDemoNamesAnotherMapsItem() throws Exception {
		maps.prepareFolder();
		builder("case \"$*\" in *--workshop*) exit 5;; esac");
		state("de_one@123");
		await(() -> refusal("de_one@123") == HttpStatus.NOT_FOUND);
		await(() -> Files.exists(props.getFolder().resolve("de_one/made.json")));
		// Nor is there an official one: still "there is none", not "it could not be made"
		absent.add("de_two");
		state("de_two@123");
		await(() -> refusal("de_two@123") == HttpStatus.NOT_FOUND);
	}

	@Test
	void makesTheMapOfAnArrivedDemoOnceAndOfItsOwnItem() throws Exception {
		maps.prepareFolder();
		// The game's own map of that name is another one
		Files.createDirectories(props.getFolder().resolve("de_one"));
		Files.write(props.getFolder().resolve("de_one/made.json"), "{\"stamp\":\"2-9\"}".getBytes(StandardCharsets.UTF_8));
		arrived("de_one@123");
		await(() -> isMade("de_one@123"));
		await(() -> marks().isEmpty());
		arrived("de_one@123");
		arrived("de_one");
		Thread.sleep(1500);
		assertEquals(1, runs().size(), runs().toString());
	}

	@Test
	void looksOnceIntoAnItemThatLacksTheMapOfItsDemos() throws Exception {
		maps.prepareFolder();
		builder("case \"$*\" in *--workshop*) exit 5;; esac");
		arrived("de_one@123");
		await(() -> isMade("de_one"));
		assertEquals(2, runs().size());
		restart();
		arrived("de_one@123");
		Thread.sleep(1500);
		assertEquals(2, runs().size(), runs().toString());
	}

	@Test
	void doesNotForgetTheMapOfAnArrivedDemo() throws Exception {
		maps.prepareFolder();
		serverHelper.stop(0);
		arrived("de_one@123");
		Thread.sleep(1500);
		humans = "2";
		startServerHelper(port);
		await(() -> state("de_one@123") == SvcRealMap.State.WAITING_FOR_PLAYERS);
		restart();
		assertEquals(List.of(), runs());
		humans = "0";
		await(() -> isMade("de_one@123"));
		// The game server says of another that it has none: not asked for again and again
		absent.add("de_absent");
		arrived("de_absent");
		await(() -> marks().isEmpty());
		assertEquals(HttpStatus.NOT_FOUND, refusal("de_absent"));
		assertEquals(1, runs().size(), runs().toString());
	}

	@Test
	void makesAMapOnceThatWasMadeWhileItWaited() throws Exception {
		maps.prepareFolder();
		humans = "1";
		arrived("de_one");
		await(() -> state("de_one") == SvcRealMap.State.WAITING_FOR_PLAYERS);
		Files.createDirectories(props.getFolder().resolve("de_one"));
		Files.write(props.getFolder().resolve("de_one/made.json"), "{\"stamp\":\"2-9\"}".getBytes(StandardCharsets.UTF_8));
		humans = "0";
		await(() -> marks().isEmpty());
		assertEquals(List.of(), runs());
	}

	@Test
	void goesOnWithABuildThatARestartStopped() throws Exception {
		maps.prepareFolder();
		builder("[ -e " + folder + "/second ] || { touch " + folder + "/second; sleep 300; }");
		arrived("de_one");
		await(() -> runs().size() == 1);
		restart();
		await(() -> isMade("de_one"));
		assertEquals(2, runs().size());
	}

	@Test
	void clearsWhatAStopLeft() throws Exception {
		Path left = Files.createDirectories(props.getWorkFolder().resolve("real-map-123/game")).getParent();
		Path half = Files.createDirectories(props.getFolder().resolve("de_one.ab12.making"));
		Files.setLastModifiedTime(half, FileTime.from(Instant.now().minusSeconds(7200)));
		// Another program's, at work now
		Path others = Files.createDirectories(props.getFolder().resolve("de_two.cd34.making"));
		maps.prepareFolder();
		assertFalse(Files.exists(left));
		assertFalse(Files.exists(half));
		assertTrue(Files.exists(others));
	}

	private void arrived(String name) {
		maps.arrived(RealMapName.of(name).orElseThrow());
	}

	/** Another service on the same folder, as after a deploy */
	private void restart() {
		maps.stopBuilds();
		maps = new RealMapsImp();
		setUp();
		maps.prepareFolder();
	}

	private boolean isMade(String name) {
		return Files.exists(props.getFolder().resolve(name + "/made.json"));
	}

	private List<Path> marks() {
		return filesIn(props.getFolder()).stream().filter(path -> path.toString().endsWith(".wanted")).collect(Collectors.toList());
	}

	private void startServerHelper(int port) throws IOException {
		serverHelper = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), port), 0);
		serverHelper.createContext("/gamefiles/", exchange -> {
			String asked = exchange.getRequestURI().toString();
			boolean isPlayers = asked.endsWith("/players");
			boolean isAbsent = !isPlayers && !asked.contains("workshop=") && absent.stream().anyMatch(asked::contains);
			byte[] body = (isPlayers ? "{\"humans\":" + humans + "}" : isAbsent ? "{\"error_code\":\"HELP00002\"}" : "{\"files\":[]}").getBytes(StandardCharsets.UTF_8);
			exchange.sendResponseHeaders(isAbsent ? 404 : 200, body.length);
			exchange.getResponseBody().write(body);
			exchange.close();
		});
		serverHelper.start();
	}

	/** The builder: notes its arguments, does `first`, and leaves a made map in the folder it is told */
	private void builder(String first) throws IOException {
		Path script = folder.resolve("node");
		Files.write(script, List.of(
				"#!/bin/sh",
				"echo \"$*\" >> " + folder + "/runs",
				first,
				"while [ $# -gt 0 ]; do [ \"$1\" = --out ] && out=$2; shift; done",
				"mkdir -p \"$out\" && echo '{\"stamp\":\"2-1\"}' > \"$out/made.json\"",
				"echo '1.0 s  done'"));
		Files.setPosixFilePermissions(script, PosixFilePermissions.fromString("rwxr-xr-x"));
		props.setNode(script.toString());
	}

	private List<String> runs() {
		try {
			Path runs = folder.resolve("runs");
			return Files.exists(runs) ? Files.readAllLines(runs) : List.of();
		} catch (IOException e) {
			throw new IllegalStateException(e);
		}
	}

	private static List<Path> filesIn(Path folder) {
		try (Stream<Path> all = Files.list(folder)) {
			return all.collect(Collectors.toList());
		} catch (IOException e) {
			throw new IllegalStateException(e);
		}
	}

	private SvcRealMap.State state(String name) {
		return maps.getRealMap(name).block().getState();
	}

	private boolean isReady(String name) {
		return state(name) == SvcRealMap.State.READY;
	}

	/** The status it is refused with; null when it is not */
	private HttpStatus refusal(String name) {
		try {
			maps.getRealMap(name).block();
			return null;
		} catch (IxigoException e) {
			return e.getStatus();
		}
	}

	private static void await(BooleanSupplier done) throws InterruptedException {
		for (int i = 0; i < 300; i++) {
			if (done.getAsBoolean()) {
				return;
			}
			Thread.sleep(100);
		}
		assertTrue(done.getAsBoolean(), "not after 30 seconds");
	}
}
