package com.ixigo.demmanager.misc;

import java.io.IOException;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.SimpleFileVisitor;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The demos in a folder and the folders in it, and the uploads that become demos. Files come and go there while it is
 * read (an upload is written beside its demo, then takes its place): one that is gone by the time it is looked at is
 * passed over, where Files.walk would give up on all of them.
 */
public final class DemFiles {
	/** Of partOf(): a dot, the demo's name, a number of the upload's own */
	private static final Pattern PART = Pattern.compile("\\.(.+\\.dem)\\.[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\\.part");

	private DemFiles() {
	}

	/** The demos */
	public static List<Path> under(Path folder) throws IOException {
		return filesUnder(folder, name -> name.endsWith(".dem"));
	}

	/** Where an upload is written, beside the demo it becomes once it is whole */
	public static Path partOf(Path demo) {
		return demo.resolveSibling(String.format(".%s.%s.part", demo.getFileName(), UUID.randomUUID()));
	}

	/** What uploads are being written to, or were when dem-manager stopped */
	public static List<Path> partsUnder(Path folder) throws IOException {
		return filesUnder(folder, name -> {
			Matcher part = PART.matcher(name);
			return part.matches() && DemFileNames.isADemos(part.group(1));
		});
	}

	private static List<Path> filesUnder(Path folder, Predicate<String> isWanted) throws IOException {
		List<Path> files = new ArrayList<>();
		Files.walkFileTree(folder, new SimpleFileVisitor<Path>() {
			@Override
			public FileVisitResult visitFile(Path file, BasicFileAttributes attributes) {
				if (isWanted.test(file.getFileName().toString())) {
					files.add(file);
				}
				return FileVisitResult.CONTINUE;
			}

			@Override
			public FileVisitResult visitFileFailed(Path file, IOException e) throws IOException {
				if (e instanceof NoSuchFileException && !file.equals(folder)) {
					return FileVisitResult.CONTINUE;
				}
				throw e;
			}
		});
		return files;
	}
}
