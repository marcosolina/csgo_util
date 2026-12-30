package com.ixigo.demmanager.repositories.implementations;

import java.util.List;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.r2dbc.core.DatabaseClient;

import com.ixigo.demmanager.repositories.interfaces.RepoMatches;

import reactor.core.publisher.Mono;

/** Postgres implementation for @RepoMatches */
public class RepoMatchesPostgres implements RepoMatches {
	private static final Logger _LOGGER = LoggerFactory.getLogger(RepoMatchesPostgres.class);

	/** The tables that refer to a match (010-initBaseDemFilesDb.sql); they have no cascading deletes */
	private static final List<String> OF_A_MATCH = List.of("player_stats", "player_round_stats", "round_stats", "round_events", "round_kill_events", "round_hit_events", "round_shot_events");

	private static final String IS_THERE = "SELECT count(*) AS n FROM match_stats WHERE match_filename = :file";
	/** One statement, so that a match never stays without its rounds */
	private static final String REMOVE = "WITH gone AS (SELECT match_id FROM match_stats WHERE match_filename = :file), "
			+ OF_A_MATCH.stream().map(table -> String.format("of_%1$s AS (DELETE FROM %1$s WHERE match_id IN (SELECT match_id FROM gone))", table)).collect(Collectors.joining(", "))
			+ " DELETE FROM match_stats WHERE match_id IN (SELECT match_id FROM gone)";

	@Autowired
	private DatabaseClient client;

	@Override
	public Mono<Integer> removeMatchOf(String matchFilename) {
		// @formatter:off
		// Asked first: nearly every demo is new, and the tables are large
		return client.sql(IS_THERE).bind("file", matchFilename)
			.map(row -> row.get("n", Long.class)).one()
			.flatMap(there -> there == 0 ? Mono.just(0) : client.sql(REMOVE).bind("file", matchFilename).fetch().rowsUpdated()
				.doOnNext(removed -> _LOGGER.info("The statistics of {} make room for the new ones", matchFilename)));
		// @formatter:on
	}
}
