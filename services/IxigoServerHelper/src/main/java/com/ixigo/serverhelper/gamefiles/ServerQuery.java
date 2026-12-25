package com.ixigo.serverhelper.gamefiles;

import java.io.IOException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetSocketAddress;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

/**
 * Asks a game server how many people are on it, as Steam's server browser does (A2S_INFO): no password, one packet
 * there and one back, or two when the server first asks for a number to be repeated.
 *
 * @author marco
 *
 */
public class ServerQuery {
	private static final byte[] QUESTION = "\u00ff\u00ff\u00ff\u00ffTSource Engine Query\0".getBytes(StandardCharsets.ISO_8859_1);
	private static final byte CHALLENGE = 0x41;
	private static final byte INFO = 0x49;
	private static final int TIMEOUT_MS = 1500;

	private final InetSocketAddress server;

	public ServerQuery(InetSocketAddress server) {
		this.server = server;
	}

	/** Players who are no bots */
	public int humans() throws IOException {
		try (DatagramSocket socket = new DatagramSocket()) {
			socket.setSoTimeout(TIMEOUT_MS);
			socket.connect(server);
			byte[] answer = ask(socket, QUESTION);
			if (answer.length >= 9 && answer[4] == CHALLENGE) {
				byte[] again = Arrays.copyOf(QUESTION, QUESTION.length + 4);
				System.arraycopy(answer, 5, again, QUESTION.length, 4);
				answer = ask(socket, again);
			}
			return humansIn(answer);
		}
	}

	private static byte[] ask(DatagramSocket socket, byte[] question) throws IOException {
		socket.send(new DatagramPacket(question, question.length));
		DatagramPacket packet = new DatagramPacket(new byte[1400], 1400);
		socket.receive(packet);
		return Arrays.copyOf(packet.getData(), packet.getLength());
	}

	/** Four texts (name, map, folder, game) and the game's number come before the players, the most there can be, and the bots */
	static int humansIn(byte[] answer) throws IOException {
		if (answer.length < 6 || answer[4] != INFO) {
			throw new IOException("The game server's answer is not known");
		}
		ByteBuffer in = ByteBuffer.wrap(answer).order(ByteOrder.LITTLE_ENDIAN);
		in.position(6);
		for (int text = 0; text < 4; text++) {
			while (in.hasRemaining() && in.get() != 0) {
				// the text's own letters do not matter
			}
		}
		if (in.remaining() < 5) {
			throw new IOException("The game server's answer is too short");
		}
		in.getShort();
		int players = in.get() & 0xff;
		in.get();
		int bots = in.get() & 0xff;
		return Math.max(0, players - bots);
	}
}
