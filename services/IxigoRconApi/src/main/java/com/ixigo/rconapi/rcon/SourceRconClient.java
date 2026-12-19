package com.ixigo.rconapi.rcon;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ThreadLocalRandom;

/**
 * A client of Valve's Source RCON protocol, written for the CS2 dedicated server (IX-082), and tolerant of
 * the older Source servers.
 *
 * <p>
 * A packet is its size (a little endian int32 that does not count itself), an id chosen by the client and
 * echoed by the server, a type, and a body ended by two null bytes. One call opens a connection, logs in,
 * runs one command and closes the connection: a login takes about 30 ms on CS2, and nothing stays open
 * across a server restart.
 *
 * <p>
 * What CS2 was measured to do (version 1.42.0.2, see tracking/research/IX-082-cs2-rcon.md): it answers a
 * login with one AUTH_RESPONSE (id -1 for a wrong password), where older servers send an empty
 * RESPONSE_VALUE first; it answers each command with one RESPONSE_VALUE however long the answer; and it
 * answers an empty RESPONSE_VALUE (the "terminator") with one packet under the terminator's id, where older
 * servers send an empty copy of it and then a second packet. So after a command's first answer this
 * client sends the terminator, and every packet with the command's id until the terminator's id comes back
 * is part of the answer: a long answer split over several packets by an older server is read whole, and
 * only one packet is ever in flight before the server has answered the command.
 */
public final class SourceRconClient {
	/** CS2 does not run a longer command (it answers it empty). */
	public static final int MAX_COMMAND_BYTES = 510;

	static final int TYPE_AUTH = 3;
	static final int TYPE_AUTH_RESPONSE = 2;
	static final int TYPE_EXECCOMMAND = 2;
	static final int TYPE_RESPONSE_VALUE = 0;
	/** What the size field counts besides the body: the id, the type and the two null bytes after the body. */
	private static final int HEADER_AND_NULLS = 10;
	/** How many packets may come before the login's answer (older servers send one empty packet). */
	private static final int MAX_PACKETS_BEFORE_LOGIN_ANSWER = 3;

	private final String host;
	private final int port;
	private final int connectTimeoutMs;
	private final int readTimeoutMs;
	private final int maxAnswerBytes;

	public SourceRconClient(String host, int port, int connectTimeoutMs, int readTimeoutMs, int maxAnswerBytes) {
		this.host = host;
		this.port = port;
		this.connectTimeoutMs = connectTimeoutMs;
		this.readTimeoutMs = readTimeoutMs;
		this.maxAnswerBytes = maxAnswerBytes;
	}

	/**
	 * Logs in with the password and runs the command. The read timeout bounds the whole exchange after the
	 * connection (the login, the answer and the terminator's reply together), not each read.
	 *
	 * @return the server's answer, empty when the command prints nothing
	 * @throws RconException when the command is refused before sending, the server cannot be reached,
	 *                       refuses the login, does not answer in time or answers something unreadable
	 */
	public String execute(String password, String command) throws RconException {
		checkCommand(command);
		byte[] passwordBytes = password == null ? new byte[0] : password.getBytes(StandardCharsets.UTF_8);
		byte[] commandBytes = command.getBytes(StandardCharsets.UTF_8);

		try (Socket socket = new Socket()) {
			try {
				socket.connect(new InetSocketAddress(host, port), connectTimeoutMs);
				socket.setTcpNoDelay(true);
			} catch (IOException e) {
				throw new RconException(RconFailure.UNREACHABLE, String.format("%s:%d: %s", host, port, e.getClass().getSimpleName()));
			}
			OutputStream out = socket.getOutputStream();
			DataInputStream in = new DataInputStream(new BufferedInputStream(socket.getInputStream()));
			long deadline = System.currentTimeMillis() + readTimeoutMs;
			Reader reader = new Reader(socket, in, deadline);

			// Positive ids, different on each connection, so that an answer meant for someone else is never taken for ours
			int loginId = ThreadLocalRandom.current().nextInt(1, 1_000_000_000);
			int commandId = loginId + 1;
			int terminatorId = loginId + 2;

			out.write(packet(loginId, TYPE_AUTH, passwordBytes));
			out.flush();
			login(reader, loginId);

			out.write(packet(commandId, TYPE_EXECCOMMAND, commandBytes));
			out.flush();
			// The answer's bytes, decoded once at the end: an older server may split it inside a character
			ByteArrayOutputStream answer = new ByteArrayOutputStream();
			Packet first = readUntilId(reader, commandId, "the command");
			answer.write(first.body, 0, first.body.length);

			out.write(packet(terminatorId, TYPE_RESPONSE_VALUE, new byte[0]));
			out.flush();
			while (true) {
				Packet p = reader.read("the end of the answer");
				if (p.id == terminatorId) {
					return new String(answer.toByteArray(), StandardCharsets.UTF_8);
				}
				if (p.id == commandId) {
					if (answer.size() + p.body.length > maxAnswerBytes) {
						throw new RconException(RconFailure.BAD_ANSWER, String.format("the answer is longer than %d bytes", maxAnswerBytes));
					}
					answer.write(p.body, 0, p.body.length);
				}
				// any other id: an answer meant for another request, skipped
			}
		} catch (IOException e) {
			// a write failed (the connection broke), or the socket could not be closed
			throw new RconException(RconFailure.CLOSED, String.format("the connection broke: %s", e.getClass().getSimpleName()));
		}
	}

	/** Refuses a command the server would not run, before connecting. */
	public static void checkCommand(String command) throws RconException {
		if (command == null || command.isBlank()) {
			throw new RconException(RconFailure.BAD_COMMAND, "the command is empty");
		}
		if (command.indexOf('\0') >= 0) {
			throw new RconException(RconFailure.BAD_COMMAND, "the command holds a null character");
		}
		int bytes = command.getBytes(StandardCharsets.UTF_8).length;
		if (bytes > MAX_COMMAND_BYTES) {
			throw new RconException(RconFailure.BAD_COMMAND, String.format("the command is %d bytes long, at most %d are run", bytes, MAX_COMMAND_BYTES));
		}
	}

	private void login(Reader reader, int loginId) throws RconException {
		for (int i = 0; i < MAX_PACKETS_BEFORE_LOGIN_ANSWER; i++) {
			Packet p;
			try {
				p = reader.read("the login");
			} catch (RconException e) {
				if (e.getFailure() == RconFailure.CLOSED) {
					// Not a refused password: a server still starting (Docker's port forwarding accepts the connection and
					// closes it), or CS2 shutting out an address after too many wrong passwords
					throw new RconException(RconFailure.LOGIN_CLOSED, "the server closed the connection at the login");
				}
				throw e;
			}
			if (p.type == TYPE_RESPONSE_VALUE) {
				continue; // older servers send an empty packet before the login's answer
			}
			if (p.type == TYPE_AUTH_RESPONSE && p.id == -1) {
				throw new RconException(RconFailure.LOGIN_REFUSED, "the server refused the password");
			}
			if (p.type == TYPE_AUTH_RESPONSE && p.id == loginId) {
				return;
			}
			throw new RconException(RconFailure.BAD_ANSWER, String.format("unexpected packet at the login (type %d)", p.type));
		}
		throw new RconException(RconFailure.BAD_ANSWER, "no answer to the login among the first packets");
	}

	private Packet readUntilId(Reader reader, int id, String what) throws RconException {
		while (true) {
			Packet p = reader.read(what);
			if (p.id == id) {
				return p;
			}
		}
	}

	/** Reads packets until a deadline shared by every read of one command. */
	private final class Reader {
		private final Socket socket;
		private final DataInputStream in;
		private final long deadline;

		Reader(Socket socket, DataInputStream in, long deadline) {
			this.socket = socket;
			this.in = in;
			this.deadline = deadline;
		}

		Packet read(String what) throws RconException {
			long remaining = deadline - System.currentTimeMillis();
			if (remaining <= 0) {
				throw noAnswer(what);
			}
			try {
				byte[] sizeBytes = new byte[4];
				readFully(sizeBytes, what);
				int size = ByteBuffer.wrap(sizeBytes).order(ByteOrder.LITTLE_ENDIAN).getInt();
				if (size < HEADER_AND_NULLS || size > maxAnswerBytes + HEADER_AND_NULLS) {
					throw new RconException(RconFailure.BAD_ANSWER, String.format("a packet of %d bytes while waiting for %s", size, what));
				}
				byte[] rest = new byte[size];
				readFully(rest, what);
				ByteBuffer buffer = ByteBuffer.wrap(rest).order(ByteOrder.LITTLE_ENDIAN);
				int id = buffer.getInt();
				int type = buffer.getInt();
				// the body is everything up to its first null byte (the terminator's reply, 00 01, reads as empty)
				int end = 8;
				while (end < size && rest[end] != 0) {
					end++;
				}
				byte[] body = new byte[end - 8];
				System.arraycopy(rest, 8, body, 0, body.length);
				return new Packet(id, type, body);
			} catch (SocketTimeoutException e) {
				throw noAnswer(what);
			} catch (EOFException e) {
				throw new RconException(RconFailure.CLOSED, String.format("the server closed the connection while sending %s", what));
			} catch (IOException e) {
				throw new RconException(RconFailure.CLOSED, String.format("%s while waiting for %s", e.getClass().getSimpleName(), what));
			}
		}

		/**
		 * Fills the buffer, the deadline checked before every read: a server that sends a packet a byte at a time
		 * still ends at the deadline, where one timeout for the whole packet would wait as long as the bytes come.
		 */
		private void readFully(byte[] buffer, String what) throws IOException, RconException {
			int done = 0;
			while (done < buffer.length) {
				long remaining = deadline - System.currentTimeMillis();
				if (remaining <= 0) {
					throw noAnswer(what);
				}
				socket.setSoTimeout((int) Math.max(1, Math.min(Integer.MAX_VALUE, remaining)));
				int read = in.read(buffer, done, buffer.length - done);
				if (read < 0) {
					throw new EOFException();
				}
				done += read;
			}
		}

		private RconException noAnswer(String what) {
			return new RconException(RconFailure.NO_ANSWER, String.format("no answer in %d ms while waiting for %s", readTimeoutMs, what));
		}
	}

	static byte[] packet(int id, int type, byte[] body) {
		ByteBuffer buffer = ByteBuffer.allocate(4 + HEADER_AND_NULLS + body.length).order(ByteOrder.LITTLE_ENDIAN);
		buffer.putInt(HEADER_AND_NULLS + body.length);
		buffer.putInt(id);
		buffer.putInt(type);
		buffer.put(body);
		buffer.put((byte) 0);
		buffer.put((byte) 0);
		return buffer.array();
	}

	private static final class Packet {
		final int id;
		final int type;
		final byte[] body;

		Packet(int id, int type, byte[] body) {
			this.id = id;
			this.type = type;
			this.body = body;
		}
	}
}
