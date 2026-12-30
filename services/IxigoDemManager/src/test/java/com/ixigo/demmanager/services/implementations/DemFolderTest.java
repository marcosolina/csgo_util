package com.ixigo.demmanager.services.implementations;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.ArgumentMatchers;
import org.mockito.Mockito;
import org.springframework.test.util.ReflectionTestUtils;

import com.ixigo.demmanager.config.properties.DemFileManagerProps;
import com.ixigo.demmanager.misc.DemFiles;
import com.ixigo.demmanager.models.database.Dem_process_queueDto;
import com.ixigo.demmanager.models.svc.demdata.nodejs.SvcNodeJsParseOutput;
import com.ixigo.demmanager.repositories.interfaces.CrudRepo;
import com.ixigo.demmanager.repositories.interfaces.RepoProcessQueue;
import com.ixigo.demmanager.services.interfaces.DemProcessor;
import com.ixigo.demmanager.services.interfaces.NotificationService;
import com.ixigo.library.rest.interfaces.IxigoEventSender;

import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

/** What dem-manager makes of what is in the demo folder and in its queue, whatever the names are */
class DemFolderTest {
	@TempDir
	Path folder;
	private final DemFileManagerProps props = new DemFileManagerProps();
	private Path demo;

	@BeforeEach
	void aDemo() throws Exception {
		props.setRootFolder(folder);
		demo = Files.createFile(Files.createDirectory(folder.resolve("2026-12-21")).resolve("auto-20261221-1932-de_assembly-Counter-Strike_2.dem"));
	}

	@Test
	void removesTheUploadsThatWereNeverFinishedAndNothingElse() throws Exception {
		Path part = Files.createFile(DemFiles.partOf(demo));
		Path other = Files.createFile(demo.resolveSibling("film.part"));
		DemFileManagerImp manager = new DemFileManagerImp();
		ReflectionTestUtils.setField(manager, "props", props);
		manager.removeUnfinishedUploads();
		assertFalse(Files.exists(part));
		assertTrue(Files.exists(demo) && Files.exists(other));
	}

	@Test
	void startsWithoutItsFolderToo() {
		props.setRootFolder(folder.resolve("away"));
		DemFileManagerImp manager = new DemFileManagerImp();
		ReflectionTestUtils.setField(manager, "props", props);
		assertDoesNotThrow(manager::removeUnfinishedUploads);
	}

	/** Such a name is refused at the door today, but it stopped every parse until somebody took it off the queue */
	@Test
	void aDemoWhoseNameCannotBeReadDoesNotStopTheOthers() throws Exception {
		List<String> ended = new CopyOnWriteArrayList<>();
		CountDownLatch isOver = new CountDownLatch(1);
		RepoProcessQueue queue = Mockito.mock(RepoProcessQueue.class);
		Mockito.when(queue.getNotProcessedDemFiles()).thenReturn(Flux.just("auto-20261221-2500-de_lake-Counter-Strike_2.dem", "a.dem", "auto-20261221-1932-a.dem", demo.getFileName().toString()).map(name -> {
			Dem_process_queueDto row = new Dem_process_queueDto();
			row.setFile_name(demo.resolveSibling(name).toFile().getAbsolutePath());
			return row;
		}));
		Mockito.when(queue.setProcessed(ArgumentMatchers.any(), ArgumentMatchers.any())).thenAnswer(call -> {
			ended.add(Path.of(((Dem_process_queueDto) call.getArgument(0)).getFile_name()).getFileName() + " " + call.getArgument(1));
			return Mono.just(true);
		});
		// The first is read well and then has a name that cannot be, the second does not even start, the others are no demos
		DemProcessor processor = file -> {
			if (file.getName().contains("-2500-")) {
				return Mono.just(new SvcNodeJsParseOutput());
			}
			if (file.getName().equals("a.dem")) {
				throw new IllegalStateException("not started");
			}
			return Mono.error(new IllegalStateException("not a demo"));
		};
		CrudRepo repo = Mockito.mock(CrudRepo.class);
		Mockito.when(repo.triggerAllFunctions()).thenReturn(Mono.just(true));
		IxigoEventSender events = event -> {
			isOver.countDown();
			return Mono.just(true);
		};
		NotificationService notifications = (title, message) -> Mono.just(true);
		DemFileParserImp parser = new DemFileParserImp();
		props.setParallelParsers(1);
		ReflectionTestUtils.setField(parser, "props", props);
		ReflectionTestUtils.setField(parser, "repoQueue", queue);
		ReflectionTestUtils.setField(parser, "svcDemProcessor", processor);
		ReflectionTestUtils.setField(parser, "genericRepo", repo);
		ReflectionTestUtils.setField(parser, "eventSender", events);
		ReflectionTestUtils.setField(parser, "notificationService", notifications);
		parser.processQueuedFiles().block();
		assertTrue(isOver.await(10, TimeUnit.SECONDS), "the pass goes on to its end");
		assertEquals(List.of("auto-20261221-2500-de_lake-Counter-Strike_2.dem PROCESS_FAILED", "a.dem PROCESS_FAILED", "auto-20261221-1932-a.dem PROCESS_FAILED", demo.getFileName() + " PROCESS_FAILED"), ended);
	}

	@Test
	void queuesNoDemoWhoseNameHasNoTime() throws Exception {
		Files.createFile(demo.resolveSibling("auto-20261221-2500-de_assembly-Counter-Strike_2.dem"));
		Files.createFile(demo.resolveSibling("a.dem"));
		List<String> queued = new ArrayList<>();
		RepoProcessQueue queue = Mockito.mock(RepoProcessQueue.class);
		Mockito.when(queue.findById(ArgumentMatchers.anyString())).thenReturn(Mono.empty());
		Mockito.when(queue.insertOrUpdate(ArgumentMatchers.any())).thenAnswer(call -> {
			queued.add(((Dem_process_queueDto) call.getArgument(0)).getFile_name());
			return Mono.just(true);
		});
		// The parse itself is not this test's
		Mockito.when(queue.getNotProcessedDemFiles()).thenReturn(Flux.never());
		DemFileParserImp parser = new DemFileParserImp();
		ReflectionTestUtils.setField(parser, "props", props);
		ReflectionTestUtils.setField(parser, "repoQueue", queue);
		parser.queueAndProcessNewFiles().block();
		assertEquals(List.of(demo.toFile().getAbsolutePath()), queued);
	}
}
