package com.ixigo.rconapi.rcon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.DataInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

/**
 * The client against a small server scripted in each test, answering as CS2 was measured to (IX-082) or as
 * older Source servers do.
 */
class SourceRconClientTest {
	private static final String PASSWORD = "test-password";
	private static final int READ_TIMEOUT_MS = 400;

	private ServerSocket server;
	private Thread serverThread;
	private final AtomicReference<Throwable> serverError = new AtomicReference<>();
	/** The logins the server saw, in order. */
	private final List<String> logins = Collections.synchronizedList(new ArrayList<>());

	interface Script {
		void run(DataInputStream in, OutputStream out) throws IOException;
	}

	static final class Received {
		final int id;
		final int type;
		final String body;

		Received(int id, int type, String body) {
			this.id = id;
			this.type = type;
			this.body = body;
		}
	}

	private int serve(Script script) throws IOException {
		server = new ServerSocket(0);
		serverThread = new Thread(() -> {
			try (Socket socket = server.accept()) {
				script.run(new DataInputStream(socket.getInputStream()), socket.getOutputStream());
			} catch (Throwable e) {
				serverError.set(e);
			}
		});
		serverThread.setDaemon(true);
		serverThread.start();
		return server.getLocalPort();
	}

	@AfterEach
	void stop() throws Exception {
		if (server != null) {
			server.close();
		}
		if (serverThread != null) {
			serverThread.join(2000);
		}
	}

	private SourceRconClient client(int port) {
		return new SourceRconClient("127.0.0.1", port, 1000, READ_TIMEOUT_MS, 1024 * 1024);
	}

	private Received read(DataInputStream in) throws IOException {
		int size = Integer.reverseBytes(in.readInt());
		byte[] rest = new byte[size];
		in.readFully(rest);
		ByteBuffer b = ByteBuffer.wrap(rest).order(ByteOrder.LITTLE_ENDIAN);
		int id = b.getInt();
		int type = b.getInt();
		int end = 8;
		while (end < size && rest[end] != 0) {
			end++;
		}
		Received r = new Received(id, type, new String(rest, 8, end - 8, StandardCharsets.UTF_8));
		if (type == SourceRconClient.TYPE_AUTH) {
			logins.add(r.body);
		}
		return r;
	}

	private static void send(OutputStream out, int id, int type, String body) throws IOException {
		out.write(SourceRconClient.packet(id, type, body.getBytes(StandardCharsets.UTF_8)));
		out.flush();
	}

	/** The terminator's reply as CS2 sends it: one packet whose body is 00 01. */
	private static void sendCs2TerminatorReply(OutputStream out, int id) throws IOException {
		out.write(SourceRconClient.packet(id, SourceRconClient.TYPE_RESPONSE_VALUE, new byte[] { 0, 1 }));
		out.flush();
	}

	/** A login as CS2 answers it: one AUTH_RESPONSE with the login's id. */
	private Received cs2Login(DataInputStream in, OutputStream out) throws IOException {
		Received login = read(in);
		send(out, PASSWORD.equals(login.body) ? login.id : -1, SourceRconClient.TYPE_AUTH_RESPONSE, "");
		return login;
	}

	/** A command and its terminator as CS2 answers them. */
	private void cs2Command(DataInputStream in, OutputStream out, String answer) throws IOException {
		Received command = read(in);
		send(out, command.id, SourceRconClient.TYPE_RESPONSE_VALUE, answer);
		Received terminator = read(in);
		assertEquals(SourceRconClient.TYPE_RESPONSE_VALUE, terminator.type);
		assertEquals("", terminator.body);
		sendCs2TerminatorReply(out, terminator.id);
	}

	@Test
	void runsACommandAsCs2AnswersIt() throws Exception {
		AtomicReference<Received> command = new AtomicReference<>();
		int port = serve((in, out) -> {
			cs2Login(in, out);
			Received c = read(in);
			command.set(c);
			send(out, c.id, SourceRconClient.TYPE_RESPONSE_VALUE, "hello\n");
			sendCs2TerminatorReply(out, read(in).id);
		});
		assertEquals("hello\n", client(port).execute(PASSWORD, "echo hello"));
		assertEquals("echo hello", command.get().body);
		assertEquals(SourceRconClient.TYPE_EXECCOMMAND, command.get().type);
		assertEquals(List.of(PASSWORD), logins);
	}

	@Test
	void readsAnOlderServersLoginAndSplitAnswer() throws Exception {
		int port = serve((in, out) -> {
			Received login = read(in);
			send(out, login.id, SourceRconClient.TYPE_RESPONSE_VALUE, ""); // the empty packet older servers send first
			send(out, login.id, SourceRconClient.TYPE_AUTH_RESPONSE, "");
			Received c = read(in);
			send(out, c.id, SourceRconClient.TYPE_RESPONSE_VALUE, "first part, ");
			Received terminator = read(in);
			send(out, c.id, SourceRconClient.TYPE_RESPONSE_VALUE, "second part");
			send(out, terminator.id, SourceRconClient.TYPE_RESPONSE_VALUE, ""); // the mirror
			sendCs2TerminatorReply(out, terminator.id); // then 00 01, as older servers add
		});
		assertEquals("first part, second part", client(port).execute(PASSWORD, "cvarlist"));
	}

	@Test
	void returnsAnEmptyAnswer() throws Exception {
		int port = serve((in, out) -> {
			cs2Login(in, out);
			cs2Command(in, out, "");
		});
		assertEquals("", client(port).execute(PASSWORD, "mp_restartgame 0"));
	}

	@Test
	void readsALongAnswerInOnePacketAndUtf8() throws Exception {
		StringBuilder longAnswer = new StringBuilder();
		while (longAnswer.length() < 400_000) {
			longAnswer.append("cvar_name : 0 : sv, cheat : Zoë's cvar\n");
		}
		int port = serve((in, out) -> {
			cs2Login(in, out);
			cs2Command(in, out, longAnswer.toString());
		});
		assertEquals(longAnswer.toString(), client(port).execute(PASSWORD, "cvarlist"));
	}

	@Test
	void skipsAnAnswerMeantForAnotherRequest() throws Exception {
		int port = serve((in, out) -> {
			cs2Login(in, out);
			Received c = read(in);
			send(out, c.id - 100, SourceRconClient.TYPE_RESPONSE_VALUE, "someone else's answer");
			send(out, c.id, SourceRconClient.TYPE_RESPONSE_VALUE, "ours");
			sendCs2TerminatorReply(out, read(in).id);
		});
		assertEquals("ours", client(port).execute(PASSWORD, "echo ours"));
	}

	@Test
	void reportsAWrongPasswordAfterOneLogin() throws Exception {
		int port = serve((in, out) -> {
			cs2Login(in, out);
			assertEquals(-1, in.read()); // the client closes the connection, nothing more is sent
		});
		RconException e = assertThrows(RconException.class, () -> client(port).execute("wrong", "status"));
		assertEquals(RconFailure.LOGIN_REFUSED, e.getFailure());
		serverThread.join(2000);
		assertEquals(List.of("wrong"), logins);
		assertTrue(serverError.get() == null, () -> "server: " + serverError.get());
		assertTrue(!e.getMessage().contains("wrong"), "the message never holds the password");
	}

	@Test
	void reportsALoginClosedWithoutAnswerApartFromAWrongPassword() throws Exception {
		// A server still starting behind Docker's port forwarding, or CS2 after too many wrong passwords
		int port = serve((in, out) -> read(in));
		RconException e = assertThrows(RconException.class, () -> client(port).execute(PASSWORD, "status"));
		assertEquals(RconFailure.LOGIN_CLOSED, e.getFailure());
	}

	@Test
	void givesUpAtItsDeadlineWhenTheServerOnlySendsOtherAnswers() throws Exception {
		int port = serve((in, out) -> {
			cs2Login(in, out);
			Received c = read(in);
			try {
				// answers meant for someone else, every 100 ms, never the command's
				for (int i = 0; i < 30; i++) {
					send(out, c.id + 1000 + i, SourceRconClient.TYPE_RESPONSE_VALUE, "not yours");
					Thread.sleep(100);
				}
			} catch (InterruptedException | IOException e) {
				Thread.currentThread().interrupt();
			}
		});
		long start = System.currentTimeMillis();
		RconException e = assertThrows(RconException.class, () -> client(port).execute(PASSWORD, "status"));
		assertEquals(RconFailure.NO_ANSWER, e.getFailure());
		assertTrue(System.currentTimeMillis() - start < READ_TIMEOUT_MS * 2L, "given up at the deadline, not reset by each packet");
	}

	@Test
	void boundsTheWholeExchangeNotEachRead() throws Exception {
		int port = serve((in, out) -> {
			try {
				Received login = read(in);
				Thread.sleep(READ_TIMEOUT_MS * 3L / 4);
				send(out, login.id, SourceRconClient.TYPE_AUTH_RESPONSE, "");
				read(in);
				Thread.sleep(READ_TIMEOUT_MS * 3L / 4); // each wait shorter than the timeout, both together longer
			} catch (InterruptedException e) {
				Thread.currentThread().interrupt();
			}
		});
		RconException e = assertThrows(RconException.class, () -> client(port).execute(PASSWORD, "status"));
		assertEquals(RconFailure.NO_ANSWER, e.getFailure());
	}

	@Test
	void givesUpAtItsDeadlineWhenTheAnswerComesAByteAtATime() throws Exception {
		int port = serve((in, out) -> {
			cs2Login(in, out);
			Received c = read(in);
			byte[] answer = SourceRconClient.packet(c.id, SourceRconClient.TYPE_RESPONSE_VALUE, new byte[200]);
			try {
				for (byte b : answer) { // one byte every 50 ms: the packet would take 10 s
					out.write(b);
					out.flush();
					Thread.sleep(50);
				}
			} catch (InterruptedException | IOException e) {
				Thread.currentThread().interrupt();
			}
		});
		long start = System.currentTimeMillis();
		RconException e = assertThrows(RconException.class, () -> client(port).execute(PASSWORD, "status"));
		assertEquals(RconFailure.NO_ANSWER, e.getFailure());
		assertTrue(System.currentTimeMillis() - start < READ_TIMEOUT_MS * 2L, "given up at the deadline, not after the whole packet");
	}

	@Test
	void decodesACharacterSplitBetweenTwoPackets() throws Exception {
		byte[] name = "Zoë".getBytes(StandardCharsets.UTF_8); // ë is two bytes: split between them
		int port = serve((in, out) -> {
			cs2Login(in, out);
			Received c = read(in);
			out.write(SourceRconClient.packet(c.id, SourceRconClient.TYPE_RESPONSE_VALUE, java.util.Arrays.copyOfRange(name, 0, 3)));
			Received terminator = read(in);
			out.write(SourceRconClient.packet(c.id, SourceRconClient.TYPE_RESPONSE_VALUE, java.util.Arrays.copyOfRange(name, 3, name.length)));
			sendCs2TerminatorReply(out, terminator.id);
		});
		assertEquals("Zoë", client(port).execute(PASSWORD, "status"));
	}

	@Test
	void refusesASplitAnswerLargerThanItsLimitInAll() throws Exception {
		int port = serve((in, out) -> {
			cs2Login(in, out);
			Received c = read(in);
			send(out, c.id, SourceRconClient.TYPE_RESPONSE_VALUE, "x".repeat(700 * 1024));
			read(in);
			send(out, c.id, SourceRconClient.TYPE_RESPONSE_VALUE, "y".repeat(700 * 1024)); // each under the limit, both over it
		});
		RconException e = assertThrows(RconException.class, () -> client(port).execute(PASSWORD, "cvarlist"));
		assertEquals(RconFailure.BAD_ANSWER, e.getFailure());
	}

	@Test
	void reportsAServerThatDoesNotAnswer() throws Exception {
		int port = serve((in, out) -> {
			cs2Login(in, out);
			read(in);
			try {
				Thread.sleep(READ_TIMEOUT_MS * 3L);
			} catch (InterruptedException e) {
				Thread.currentThread().interrupt();
			}
		});
		long start = System.currentTimeMillis();
		RconException e = assertThrows(RconException.class, () -> client(port).execute(PASSWORD, "status"));
		assertEquals(RconFailure.NO_ANSWER, e.getFailure());
		assertTrue(System.currentTimeMillis() - start < READ_TIMEOUT_MS * 2L, "given up after the read timeout");
	}

	@Test
	void reportsAConnectionClosedMidAnswer() throws Exception {
		int port = serve((in, out) -> {
			cs2Login(in, out);
			Received c = read(in);
			byte[] whole = SourceRconClient.packet(c.id, SourceRconClient.TYPE_RESPONSE_VALUE, "a long answer cut short".getBytes(StandardCharsets.UTF_8));
			out.write(whole, 0, whole.length / 2);
			out.flush();
		});
		RconException e = assertThrows(RconException.class, () -> client(port).execute(PASSWORD, "status"));
		assertEquals(RconFailure.CLOSED, e.getFailure());
	}

	@Test
	void refusesAnAnswerLargerThanItsLimit() throws Exception {
		int port = serve((in, out) -> {
			cs2Login(in, out);
			Received c = read(in);
			send(out, c.id, SourceRconClient.TYPE_RESPONSE_VALUE, "x".repeat(2 * 1024 * 1024));
		});
		RconException e = assertThrows(RconException.class, () -> client(port).execute(PASSWORD, "cvarlist"));
		assertEquals(RconFailure.BAD_ANSWER, e.getFailure());
	}

	@Test
	void reportsAClosedPort() throws Exception {
		int port;
		try (ServerSocket s = new ServerSocket(0)) {
			port = s.getLocalPort();
		}
		RconException e = assertThrows(RconException.class, () -> client(port).execute(PASSWORD, "status"));
		assertEquals(RconFailure.UNREACHABLE, e.getFailure());
	}

	@Test
	void refusesCommandsTheServerWouldNotRunBeforeConnecting() throws Exception {
		SourceRconClient nowhere = new SourceRconClient("127.0.0.1", 1, 1000, READ_TIMEOUT_MS, 1024);
		for (String command : new String[] { "", "   ", "echo \0 null", "x".repeat(511), "é".repeat(256) }) {
			RconException e = assertThrows(RconException.class, () -> nowhere.execute(PASSWORD, command));
			assertEquals(RconFailure.BAD_COMMAND, e.getFailure());
		}
		SourceRconClient.checkCommand("x".repeat(SourceRconClient.MAX_COMMAND_BYTES));
	}
}
