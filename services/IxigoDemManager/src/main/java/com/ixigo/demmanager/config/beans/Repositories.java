package com.ixigo.demmanager.config.beans;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.r2dbc.core.DatabaseClient;

import com.ixigo.demmanager.config.properties.PostgresProps;
import com.ixigo.demmanager.repositories.implementations.CrudRepoGeneric;
import com.ixigo.demmanager.repositories.implementations.RepoMatchesPostgres;
import com.ixigo.demmanager.repositories.implementations.RepoProcessQueuePostgres;
import com.ixigo.demmanager.repositories.implementations.RepoUserPostgres;
import com.ixigo.demmanager.repositories.implementations.RepoUserScorePostgres;
import com.ixigo.demmanager.repositories.interfaces.CrudRepo;
import com.ixigo.demmanager.repositories.interfaces.RepoMatches;
import com.ixigo.demmanager.repositories.interfaces.RepoProcessQueue;
import com.ixigo.demmanager.repositories.interfaces.RepoUser;
import com.ixigo.demmanager.repositories.interfaces.RepoUserScore;

import io.r2dbc.pool.ConnectionPool;
import io.r2dbc.pool.ConnectionPoolConfiguration;
import io.r2dbc.postgresql.PostgresqlConnectionConfiguration;
import io.r2dbc.postgresql.PostgresqlConnectionFactory;
import io.r2dbc.spi.ConnectionFactory;

/**
 * Configuration of the beans used to access the database
 * 
 * @author Marco
 *
 */
@Configuration
public class Repositories {
	@Autowired
	private PostgresProps postrgresProps;

	@Bean
	public ConnectionFactory connectionFactory() {
		return new PostgresqlConnectionFactory(
		// @formatter:off
        PostgresqlConnectionConfiguration.builder()
                .host(postrgresProps.getHost())
                .database("demfiles")
                .username(postrgresProps.getUser())
                .password(postrgresProps.getPassword())
//			                .codecRegistrar(
//		                		EnumCodec.builder()
//			                		.withEnum("process_status", DemProcessStatus.class)
//			                		.build()
//		            		)
                .build()
		// @formatter:on
		);
	}

	@Bean
	public DatabaseClient databaseClient(ConnectionFactory connectionFactory) {
		var cp = ConnectionPoolConfiguration.builder(connectionFactory).initialSize(2).maxSize(20).build();
		ConnectionPool pool = new ConnectionPool(cp);
		return DatabaseClient.builder().connectionFactory(pool).build();
	}

	@Bean
	public RepoProcessQueue getRepoProcessQueue() {
		return new RepoProcessQueuePostgres();
	}

	@Bean
	public RepoMatches getRepoMatches() {
		return new RepoMatchesPostgres();
	}

	@Bean
	public RepoUser getRepoUserPostgres() {
		return new RepoUserPostgres();
	}
	
	@Bean
	public RepoUserScore getRepoUserScore() {
		return new RepoUserScorePostgres();
	}
	
	@Bean
	public CrudRepo getCrudRepo() {
		return new CrudRepoGeneric();
	}
}
