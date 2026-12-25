package com.ixigo.serverhelper.handlers;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;

import com.ixigo.library.mediators.web.interfaces.WebCommandHandler;
import com.ixigo.serverhelper.commands.GetGamePlayersCmd;
import com.ixigo.serverhelper.models.rest.RestGamePlayers;
import com.ixigo.serverhelper.services.interfaces.GameFilesService;

import reactor.core.publisher.Mono;

@Component
public class GetGamePlayersCmdHandler implements WebCommandHandler<GetGamePlayersCmd, RestGamePlayers> {
	@Autowired
	private GameFilesService service;

	@Override
	public Mono<ResponseEntity<RestGamePlayers>> handle(GetGamePlayersCmd cmd) {
		return service.getHumans().map(humans -> ResponseEntity.ok(new RestGamePlayers(humans.orElse(null))));
	}

}
