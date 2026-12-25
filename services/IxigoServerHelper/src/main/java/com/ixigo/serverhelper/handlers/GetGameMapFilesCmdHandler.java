package com.ixigo.serverhelper.handlers;

import java.util.stream.Collectors;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;

import com.ixigo.library.mediators.web.interfaces.WebCommandHandler;
import com.ixigo.serverhelper.commands.GetGameMapFilesCmd;
import com.ixigo.serverhelper.models.rest.RestGameFiles;
import com.ixigo.serverhelper.models.rest.RestGameFile;
import com.ixigo.serverhelper.services.interfaces.GameFilesService;

import reactor.core.publisher.Mono;

@Component
public class GetGameMapFilesCmdHandler implements WebCommandHandler<GetGameMapFilesCmd, RestGameFiles> {
	@Autowired
	private GameFilesService service;

	@Override
	public Mono<ResponseEntity<RestGameFiles>> handle(GetGameMapFilesCmd cmd) {
		return service.getMapFiles(cmd.getMap(), cmd.getWorkshopId())
				.map(files -> files.stream().map(f -> new RestGameFile(f.getName(), f.getSize(), f.getModified())).collect(Collectors.toList()))
				.map(files -> ResponseEntity.ok(new RestGameFiles(files)));
	}

}
