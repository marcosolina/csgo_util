package com.ixigo.demmanager.repositories.interfaces;

import reactor.core.publisher.Mono;

public interface RepoMatches {
	/**
	 * Takes the match of a demo out of the statistics, with everything that was saved of it: all of it or nothing. For a
	 * demo that is parsed again, because another file took its place or a pass stopped half way.
	 *
	 * @param matchFilename the demo, as the match has it
	 * @return how many matches there were, 0 for a demo that is new
	 */
	Mono<Integer> removeMatchOf(String matchFilename);
}
