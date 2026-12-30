package com.ixigo.demmanager.services.implementations;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.ArgumentMatchers;
import org.mockito.Mockito;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;

import com.ixigo.demmanager.config.properties.DemFileManagerProps;
import com.ixigo.demmanager.config.properties.ReplayProps;
import com.ixigo.demmanager.enums.ParserEnvironment;
import com.ixigo.demmanager.models.svc.SvcReplay;
import com.ixigo.demmanager.services.interfaces.DemFileFormatChecker;
import com.ixigo.library.errors.IxigoException;
import com.ixigo.library.messages.IxigoMessageResource;

import reactor.core.publisher.Mono;

/**
 * A build that fails, and a demo that takes the place of its demo meanwhile. The builder's folder does not exist, so
 * every build fails at its start, and its settings tell the test where the build is.
 */
class ReplayBuilderImpTest {
	private static final String DEMO = "auto-20261221-1932-de_assembly-Counter-Strike_2.dem";
	@TempDir
	Path folder;
	private final ReplayBuilderImp replays = new ReplayBuilderImp();
	private final CountDownLatch isRunning = new CountDownLatch(1);
	private final CountDownLatch isReplaced = new CountDownLatch(1);
	/** What is answered to a question each time the build uses its folder, after the demo was replaced */
	private final List<HttpStatus> answersMeanwhile = new CopyOnWriteArrayList<>();

	@BeforeEach
	void start() throws IOException {
		ReplayProps props = new ReplayProps() {
			@Override
			public int getCacheSize() {
				isRunning.countDown();
				await(isReplaced);
				return super.getCacheSize();
			}

			@Override
			public Path getCacheFolder() {
				if (Thread.currentThread().getName().equals("replay-builder")) {
					// Not from here: a question asks for this folder too
					Thread asker = new Thread(() -> answersMeanwhile.add(ask()));
					asker.start();
					join(asker);
				}
				return super.getCacheFolder();
			}
		};
		props.setCacheFolder(Files.createDirectory(folder.resolve("replays")));
		props.setBuilderScript(folder.resolve("away").resolve("build.ts"));
		DemFileManagerProps demProps = new DemFileManagerProps();
		demProps.setParserEnvironment(ParserEnvironment.RASP);
		demProps.setRootFolder(folder.resolve("demos"));
		Path night = Files.createDirectories(folder.resolve("demos").resolve("2026-12-21"));
		Files.write(night.resolve(DEMO), new byte[100]);
		DemFileFormatChecker checker = file -> Mono.just(true);
		IxigoMessageResource messages = Mockito.mock(IxigoMessageResource.class);
		Mockito.when(messages.getMessage(ArgumentMatchers.anyString())).thenAnswer(call -> call.getArgument(0));
		ReflectionTestUtils.setField(replays, "props", props);
		ReflectionTestUtils.setField(replays, "demProps", demProps);
		ReflectionTestUtils.setField(replays, "formatChecker", checker);
		ReflectionTestUtils.setField(replays, "msgSource", messages);
	}

	@AfterEach
	void stop() {
		isReplaced.countDown();
		replays.stopBuilds();
	}

	@Test
	void remembersAFailedBuild() throws Exception {
		isReplaced.countDown();
		assertEquals(HttpStatus.ACCEPTED, ask());
		for (int i = 0; i < 100 && ask() == HttpStatus.ACCEPTED; i++) {
			Thread.sleep(50);
		}
		assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, ask());
	}

	@Test
	void neverSaysOfTheNewDemoThatTheOldOnesBuildFailed() throws Exception {
		assertEquals(HttpStatus.ACCEPTED, ask());
		await(isRunning);
		replays.forget(DEMO);
		// The build of the old demo goes on, and fails
		isReplaced.countDown();
		for (int i = 0; i < 100 && isBuilding(); i++) {
			Thread.sleep(50);
		}
		assertFalse(answersMeanwhile.isEmpty(), "somebody asked while the old demo's build ended");
		for (HttpStatus answer : answersMeanwhile) {
			assertNotEquals(HttpStatus.UNPROCESSABLE_ENTITY, answer, answersMeanwhile.toString());
		}
		assertEquals(HttpStatus.ACCEPTED, ask(), "the new demo's build starts");
	}

	private HttpStatus ask() {
		try {
			return replays.getReplay(DEMO).block().getStatus() == SvcReplay.Status.READY ? HttpStatus.OK : HttpStatus.ACCEPTED;
		} catch (IxigoException e) {
			return e.getStatus();
		}
	}

	private boolean isBuilding() {
		return !((Map<?, ?>) ReflectionTestUtils.getField(replays, "building")).isEmpty();
	}

	private static void await(CountDownLatch latch) {
		try {
			latch.await(10, TimeUnit.SECONDS);
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
		}
	}

	private static void join(Thread thread) {
		try {
			thread.join(10_000);
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
		}
	}
}
