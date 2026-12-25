package com.ixigo.serverhelper.gamefiles;

import java.io.BufferedInputStream;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.SequenceInputStream;
import java.nio.channels.Channels;
import java.nio.channels.SeekableByteChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;

/**
 * Reads files out of one of the game's packages (VPK, version 1 or 2): a list of names in "..._dir.vpk", and the
 * files themselves in the same file or in numbered ones beside it.
 *
 * @author marco
 *
 */
public class VpkPackage {
	private static final int SIGNATURE = 0x55aa1234;
	private static final int TERMINATOR = 0xffff;
	/** The files of this part are in the list's own file, after the list */
	private static final int IN_THE_LIST = 0x7fff;
	private static final String DIR = "_dir.vpk";

	private final Path list;

	public VpkPackage(Path list) {
		this.list = list;
	}

	/** One file of the package: where its bytes are. A few of them can be in the list itself */
	public static final class Entry {
		private final byte[] first;
		private final Path part;
		private final long offset;
		private final long length;

		private Entry(byte[] first, Path part, long offset, long length) {
			this.first = first;
			this.part = part;
			this.offset = offset;
			this.length = length;
		}

		public long size() {
			return first.length + length;
		}

		public InputStream open() throws IOException {
			InputStream start = new ByteArrayInputStream(first);
			if (length == 0) {
				return start;
			}
			SeekableByteChannel channel = Files.newByteChannel(part);
			try {
				channel.position(offset);
			} catch (IOException e) {
				channel.close();
				throw e;
			}
			return new SequenceInputStream(start, new Limited(Channels.newInputStream(channel), length));
		}
	}

	/** The wanted files that the package has. The list, some 20 MB for the game's shared package, is read through and not kept */
	public Map<String, Entry> find(Set<String> wanted) throws IOException {
		Map<String, Entry> found = new HashMap<>();
		try (Counting in = new Counting(new BufferedInputStream(Files.newInputStream(list), 1 << 16))) {
			if ((int) in.number(4) != SIGNATURE) {
				throw new IOException(list + " is no package of the game");
			}
			long version = in.number(4);
			long treeSize = in.number(4);
			if (version == 2) {
				in.number(4);
				in.number(4);
				in.number(4);
				in.number(4);
			} else if (version != 1) {
				throw new IOException(list + ": version " + version + " of the packages is not known");
			}
			long afterList = in.count() + treeSize;
			for (String extension = in.text(); !extension.isEmpty() && found.size() < wanted.size(); extension = in.text()) {
				for (String folder = in.text(); !folder.isEmpty(); folder = in.text()) {
					for (String name = in.text(); !name.isEmpty(); name = in.text()) {
						in.number(4);
						int preload = (int) in.number(2);
						int part = (int) in.number(2);
						long offset = in.number(4);
						long length = in.number(4);
						if (in.number(2) != TERMINATOR) {
							throw new IOException(list + " is damaged");
						}
						byte[] first = in.bytes(preload);
						String full = fullName(folder, name, extension);
						if (wanted.contains(full)) {
							boolean isHere = part == IN_THE_LIST;
							found.put(full, new Entry(first, isHere ? list : partOf(part), isHere ? afterList + offset : offset, length));
						}
					}
				}
			}
		}
		return found;
	}

	/** A single space stands for nothing: no folder, or no extension */
	private static String fullName(String folder, String name, String extension) {
		return (folder.equals(" ") ? "" : folder + "/") + name + (extension.equals(" ") ? "" : "." + extension);
	}

	private Path partOf(int part) {
		String name = list.getFileName().toString();
		String start = name.endsWith(DIR) ? name.substring(0, name.length() - DIR.length()) : name.substring(0, name.lastIndexOf('.'));
		return list.resolveSibling(String.format("%s_%03d.vpk", start, part));
	}

	/** Numbers with their lowest byte first, texts ending in a zero, and how far it has read */
	private static final class Counting implements AutoCloseable {
		private final DataInputStream in;
		private final ByteArrayOutputStream text = new ByteArrayOutputStream(64);
		private long count;

		private Counting(InputStream in) {
			this.in = new DataInputStream(in);
		}

		private long count() {
			return count;
		}

		private long number(int bytes) throws IOException {
			long value = 0;
			for (int i = 0; i < bytes; i++) {
				value |= (long) in.readUnsignedByte() << (8 * i);
			}
			count += bytes;
			return value;
		}

		private String text() throws IOException {
			text.reset();
			for (int b = in.readUnsignedByte(); b != 0; b = in.readUnsignedByte()) {
				text.write(b);
			}
			count += text.size() + 1L;
			return text.toString(StandardCharsets.UTF_8);
		}

		private byte[] bytes(int length) throws IOException {
			byte[] bytes = new byte[length];
			in.readFully(bytes);
			count += length;
			return bytes;
		}

		@Override
		public void close() throws IOException {
			in.close();
		}
	}

	/** So many bytes of a stream, and an error when it ends before */
	private static final class Limited extends InputStream {
		private final InputStream in;
		private long left;

		private Limited(InputStream in, long length) {
			this.in = in;
			this.left = length;
		}

		@Override
		public int read() throws IOException {
			byte[] one = new byte[1];
			return read(one, 0, 1) < 0 ? -1 : one[0] & 0xff;
		}

		@Override
		public int read(byte[] to, int from, int length) throws IOException {
			if (length == 0) {
				return 0;
			}
			if (left == 0) {
				return -1;
			}
			int got = in.read(to, from, (int) Math.min(length, left));
			if (got < 0) {
				throw new EOFException("A package of the game ends before one of its files");
			}
			left -= got;
			return got;
		}

		@Override
		public void close() throws IOException {
			in.close();
		}
	}
}
