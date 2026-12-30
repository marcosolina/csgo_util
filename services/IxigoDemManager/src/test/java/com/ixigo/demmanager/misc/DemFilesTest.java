package com.ixigo.demmanager.misc;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** The demos in the demo folder, while uploads come and go in it */
class DemFilesTest {
	@TempDir
	Path folder;

	@Test
	void givesTheDemosOfEveryNightAndNothingElse() throws Exception {
		Path night = Files.createDirectory(folder.resolve("2026-12-21"));
		Path demo = Files.createFile(night.resolve("auto-20261221-1932-de_assembly-Counter-Strike_2.dem"));
		Files.createFile(night.resolve(".auto-20261221-1932-de_assembly-Counter-Strike_2.dem.1.part"));
		Files.createFile(folder.resolve("notes.txt"));
		assertEquals(List.of(demo), DemFiles.under(folder));
	}

	@Test
	void passesOverAFileThatIsGoneByTheTimeItIsLookedAt() throws Exception {
		Path night = Files.createDirectory(folder.resolve("2026-12-21"));
		Path demo = Files.createFile(night.resolve("auto-20261221-1932-de_assembly-Counter-Strike_2.dem"));
		AtomicBoolean isDone = new AtomicBoolean();
		Thread uploads = new Thread(() -> {
			for (int i = 0; !isDone.get(); i++) {
				try {
					Files.delete(Files.createFile(night.resolve("." + i % 50 + ".part")));
				} catch (Exception e) {
					throw new IllegalStateException(e);
				}
			}
		});
		uploads.start();
		try {
			for (long until = System.currentTimeMillis() + 3_000; System.currentTimeMillis() < until;) {
				assertEquals(List.of(demo), DemFiles.under(folder));
			}
		} finally {
			isDone.set(true);
			uploads.join();
		}
	}

	@Test
	void knowsTheUploadsThatWereNeverFinished() throws Exception {
		Path night = Files.createDirectory(folder.resolve("2026-12-21"));
		Path demo = Files.createFile(night.resolve("auto-20261221-1932-de_assembly-Counter-Strike_2.dem"));
		Path part = Files.createFile(DemFiles.partOf(demo));
		assertNotEquals(DemFiles.partOf(demo), DemFiles.partOf(demo), "two uploads of one demo at a time");
		// Somebody else's: not ours to remove
		for (String name : List.of("film.part", ".part", ".notes.dem.part", "auto-20261221-1932-a.dem.part", ".notes.dem." + UUID.randomUUID() + ".part", ".auto-20261221-2500-a.dem." + UUID.randomUUID() + ".part", part.getFileName().toString().substring(1))) {
			Files.createFile(night.resolve(name));
		}
		assertEquals(List.of(part), DemFiles.partsUnder(folder));
		assertEquals(List.of(demo), DemFiles.under(folder));
	}

	@Test
	void saysWhenTheFolderItselfIsNotThere() {
		assertThrows(NoSuchFileException.class, () -> DemFiles.under(folder.resolve("away")));
	}
}
