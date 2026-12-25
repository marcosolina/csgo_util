package com.ixigo.serverhelper.gamefiles;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.io.IOException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

import org.junit.jupiter.api.Test;

/** How many are on the server, asked of one that answers as CS2 does: first with a number to repeat */
class ServerQueryTest {
	private static byte[] bytes(String text) {
		return text.getBytes(StandardCharsets.ISO_8859_1);
	}

	/** Five on the server, two of them bots */
	private static final byte[] INFO = bytes("\u00ff\u00ff\u00ff\u00ffI\u0011IxiGo\0de_mirage\0csgo\0Counter-Strike 2\0\u00da\u0002\u0005\u000c\u0002dl\0\1");

	@Test
	void countsThePeopleWithoutTheBots() throws Exception {
		try (DatagramSocket server = new DatagramSocket(0, InetAddress.getLoopbackAddress())) {
			Thread answers = new Thread(() -> {
				try {
					for (int i = 0; i < 2; i++) {
						DatagramPacket asked = new DatagramPacket(new byte[200], 200);
						server.receive(asked);
						byte[] question = Arrays.copyOf(asked.getData(), asked.getLength());
						boolean repeats = question.length == 29 && question[25] == 'a' && question[28] == 'd';
						byte[] answer = repeats ? INFO : bytes("\u00ff\u00ff\u00ff\u00ffAabcd");
						server.send(new DatagramPacket(answer, answer.length, asked.getSocketAddress()));
					}
				} catch (IOException e) {
					// the test sees that no answer came
				}
			});
			answers.start();
			assertEquals(3, new ServerQuery(new InetSocketAddress(InetAddress.getLoopbackAddress(), server.getLocalPort())).humans());
			answers.join(2000);
		}
	}

	@Test
	void doesNotWaitForeverForAServerThatIsSilent() throws Exception {
		try (DatagramSocket silent = new DatagramSocket(0, InetAddress.getLoopbackAddress())) {
			assertThrows(SocketTimeoutException.class, () -> new ServerQuery(new InetSocketAddress(InetAddress.getLoopbackAddress(), silent.getLocalPort())).humans());
		}
	}

	@Test
	void refusesAnAnswerItDoesNotKnow() {
		assertThrows(IOException.class, () -> ServerQuery.humansIn(bytes("\u00ff\u00ff\u00ff\u00ffX123")));
		assertThrows(IOException.class, () -> ServerQuery.humansIn(bytes("\u00ff\u00ff\u00ff\u00ffI1name\0")));
	}
}
