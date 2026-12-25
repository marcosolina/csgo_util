package com.ixigo.serverhelper.handlers;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;

import com.ixigo.library.mediators.web.interfaces.WebCommandHandler;
import com.ixigo.serverhelper.commands.GetGameMapFileCmd;
import com.ixigo.serverhelper.services.interfaces.GameFilesService;

import reactor.core.publisher.Mono;

@Component
public class GetGameMapFileCmdHandler implements WebCommandHandler<GetGameMapFileCmd, Resource> {
	@Autowired
	private GameFilesService service;

	@Override
	public Mono<ResponseEntity<Resource>> handle(GetGameMapFileCmd cmd) {
		return service.getMapFile(cmd.getMap(), cmd.getWorkshopId(), cmd.getFileName())
				.map(file -> ResponseEntity.ok().contentType(MediaType.APPLICATION_OCTET_STREAM).body(file));
	}

}
