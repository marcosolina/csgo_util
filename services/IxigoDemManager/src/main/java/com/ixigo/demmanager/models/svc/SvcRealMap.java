package com.ixigo.demmanager.models.svc;

import java.util.Map;

/**
 * Where a real map stands: ready, with the mark of its version, or still to come, with what is being done
 *
 * @author marco
 *
 */
public class SvcRealMap {
	public enum State {
		READY, WAITING, WAITING_FOR_PLAYERS, MAKING
	}

	private final State state;
	private final String stamp;
	private final String step;
	private final Map<String, Long> sizes;

	private SvcRealMap(State state, String stamp, String step, Map<String, Long> sizes) {
		this.state = state;
		this.stamp = stamp;
		this.step = step;
		this.sizes = sizes;
	}

	public static SvcRealMap ready(String stamp, Map<String, Long> sizes) {
		return new SvcRealMap(State.READY, stamp, null, sizes);
	}

	public static SvcRealMap coming(State state, String step) {
		return new SvcRealMap(state, null, step, null);
	}

	public State getState() {
		return state;
	}

	/** Changes when the map's files do: whoever keeps them asks for them by it */
	public String getStamp() {
		return stamp;
	}

	/** How large each of a ready map's files is, in bytes: they are asked for in parts */
	public Map<String, Long> getSizes() {
		return sizes;
	}

	/** The last thing the builder said it did */
	public String getStep() {
		return step;
	}
}
