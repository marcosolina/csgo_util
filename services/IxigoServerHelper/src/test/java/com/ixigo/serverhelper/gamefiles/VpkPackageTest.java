package com.ixigo.serverhelper.gamefiles;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.EOFException;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** The game's packages, written here as the game's own are: a list, files in it and in a part beside it */
class VpkPackageTest {
	private static final int IN_THE_LIST = 0x7fff;

	@TempDir
	Path folder;

	private static final class Out extends ByteArrayOutputStream {
		Out number(long value, int bytes) {
			for (int i = 0; i < bytes; i++) {
				write((int) (value >> (8 * i)) & 0xff);
			}
			return this;
		}

		Out text(String text) {
			writeBytes(text.getBytes(StandardCharsets.UTF_8));
			write(0);
			return this;
		}

		Out entry(String name, String first, int part, long offset, long length) {
			text(name).number(0, 4).number(first.length(), 2).number(part, 2).number(offset, 4).number(length, 4).number(0xffff, 2);
			writeBytes(first.getBytes(StandardCharsets.UTF_8));
			return this;
		}
	}

	private Path write(int version) throws IOException {
		Out tree = new Out();
		tree.text("vmat_c").text("materials/brick").entry("wall", "", 0, 3, 5).entry("floor", "ab", IN_THE_LIST, 1, 3).text("");
		tree.text(" ").entry("alone", "only here", IN_THE_LIST, 0, 0).text("").text("");
		tree.text("");
		Out list = new Out();
		list.number(0x55aa1234L, 4).number(version, 4).number(tree.size(), 4);
		if (version == 2) {
			list.number(4, 4).number(0, 4).number(0, 4).number(0, 4);
		}
		list.writeBytes(tree.toByteArray());
		list.writeBytes("xcde".getBytes(StandardCharsets.UTF_8));
		Path file = folder.resolve("pak01_dir.vpk");
		Files.write(file, list.toByteArray());
		Files.write(folder.resolve("pak01_000.vpk"), "...brick...".getBytes(StandardCharsets.UTF_8));
		return file;
	}

	private static String read(VpkPackage.Entry entry) throws IOException {
		return new String(entry.open().readAllBytes(), StandardCharsets.UTF_8);
	}

	@Test
	void findsFilesInThePartsInTheListAndInItsEntries() throws IOException {
		for (int version : new int[] { 1, 2 }) {
			Map<String, VpkPackage.Entry> found = new VpkPackage(write(version)).find(Set.of("materials/brick/wall.vmat_c", "materials/brick/floor.vmat_c", "alone.vmat_c", "not/there.vmat_c"));
			assertEquals(Set.of("materials/brick/wall.vmat_c", "materials/brick/floor.vmat_c", "alone.vmat_c"), found.keySet());
			assertEquals("brick", read(found.get("materials/brick/wall.vmat_c")));
			assertEquals("abcde", read(found.get("materials/brick/floor.vmat_c")));
			assertEquals(5, found.get("materials/brick/floor.vmat_c").size());
			assertEquals("only here", read(found.get("alone.vmat_c")));
		}
	}

	@Test
	void refusesWhatIsNoPackage() throws IOException {
		Path file = folder.resolve("some.vpk");
		Files.write(file, "something else entirely".getBytes(StandardCharsets.UTF_8));
		assertThrows(IOException.class, () -> new VpkPackage(file).find(Set.of("a")));
	}

	@Test
	void saysWhenAPartIsCutShort() throws IOException {
		VpkPackage.Entry wall = new VpkPackage(write(2)).find(Set.of("materials/brick/wall.vmat_c")).get("materials/brick/wall.vmat_c");
		Files.write(folder.resolve("pak01_000.vpk"), "...br".getBytes(StandardCharsets.UTF_8));
		assertThrows(EOFException.class, () -> read(wall));
	}

	@Test
	void sendsManyFilesAsOneStream() throws IOException {
		Map<String, VpkPackage.Entry> found = new TreeMap<>(new VpkPackage(write(2)).find(Set.of("materials/brick/wall.vmat_c", "alone.vmat_c")));
		DataInputStream in = new DataInputStream(new PiecesStream(found));
		for (String[] file : new String[][] { { "alone.vmat_c", "only here" }, { "materials/brick/wall.vmat_c", "brick" } }) {
			assertArrayEquals(file[0].getBytes(StandardCharsets.UTF_8), in.readNBytes(in.readInt()));
			assertEquals(file[1], new String(in.readNBytes((int) in.readLong()), StandardCharsets.UTF_8));
		}
		assertEquals(0, in.readInt());
		assertEquals(-1, in.read());
	}
}
