package com.ixigo.serverhelper.gamefiles;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.Map;

/**
 * Many files as one stream, each opened when its turn comes: the length of its name (4 bytes), the name, its size (8
 * bytes, the highest first), its bytes; and a name of no length at the end. The map builder reads it
 * (parsers/MapBuilderCS2/src/pieces.ts): change the two together.
 *
 * @author marco
 *
 */
public class PiecesStream extends InputStream {
	private final Iterator<Map.Entry<String, VpkPackage.Entry>> files;
	private InputStream now;
	/** What comes after the head that is being read; null after the last one */
	private VpkPackage.Entry next;
	private boolean isOver;

	public PiecesStream(Map<String, VpkPackage.Entry> files) {
		this.files = files.entrySet().iterator();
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
		while (true) {
			if (now != null) {
				int got = now.read(to, from, length);
				if (got > 0) {
					return got;
				}
				now.close();
				now = null;
				if (next != null) {
					now = next.open();
					next = null;
					continue;
				}
			}
			if (isOver) {
				return -1;
			}
			now = head();
		}
	}

	private InputStream head() throws IOException {
		ByteArrayOutputStream bytes = new ByteArrayOutputStream();
		DataOutputStream out = new DataOutputStream(bytes);
		if (files.hasNext()) {
			Map.Entry<String, VpkPackage.Entry> file = files.next();
			byte[] name = file.getKey().getBytes(StandardCharsets.UTF_8);
			out.writeInt(name.length);
			out.write(name);
			out.writeLong(file.getValue().size());
			next = file.getValue();
		} else {
			out.writeInt(0);
			isOver = true;
		}
		return new ByteArrayInputStream(bytes.toByteArray());
	}

	@Override
	public void close() throws IOException {
		if (now != null) {
			now.close();
		}
	}
}
