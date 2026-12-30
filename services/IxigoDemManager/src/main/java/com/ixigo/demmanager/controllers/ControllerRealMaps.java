package com.ixigo.demmanager.controllers;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.Resource;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.ixigo.demmanager.commands.realmaps.CmdGetRealMap;
import com.ixigo.demmanager.commands.realmaps.CmdGetRealMapFile;
import com.ixigo.demmanager.models.svc.SvcRealMap;
import com.ixigo.library.mediators.web.interfaces.WebMediator;
import com.ixigo.library.security.OpenToAll;

import io.swagger.annotations.ApiOperation;
import reactor.core.publisher.Mono;

/**
 * The CS2 maps as the game draws them, for the 3D view of the replays
 *
 * @author marco
 *
 */
@RestController
@RequestMapping("/real-maps")
public class ControllerRealMaps {
	private static final Logger _LOGGER = LoggerFactory.getLogger(ControllerRealMaps.class);
	@Autowired
	private WebMediator mediator;

	@OpenToAll("The replays' 3D view")
	@GetMapping("/{name}")
	@ApiOperation(value = "Where a map stands: ready (200), or 202 while it waits or is being made: ask again. The name is the map's, with @ and the Workshop item's number when it comes from one")
	public Mono<ResponseEntity<SvcRealMap>> getRealMap(@PathVariable String name) {
		_LOGGER.trace("Inside ControllerRealMaps.getRealMap");
		return mediator.send(new CmdGetRealMap(name));
	}

	@OpenToAll("The replays' 3D view")
	@GetMapping("/{name}/{filename:.+}")
	@ApiOperation(value = "One of a ready map's files: map.json, shape.bin.gz or pictures.bin, of the version the stamp names; whole, or its part of 4 MiB by its number from 0")
	public Mono<ResponseEntity<Resource>> getRealMapFile(@PathVariable String name, @PathVariable String filename, @RequestParam("v") String stamp, @RequestParam(name = "part", required = false) Integer part) {
		_LOGGER.trace("Inside ControllerRealMaps.getRealMapFile");
		return mediator.send(new CmdGetRealMapFile(name, filename, stamp, part));
	}
}
