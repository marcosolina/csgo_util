package com.ixigo.demmanager.handlers.realmaps;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;

import com.ixigo.demmanager.commands.realmaps.CmdGetRealMap;
import com.ixigo.demmanager.models.svc.SvcRealMap;
import com.ixigo.demmanager.services.interfaces.RealMaps;
import com.ixigo.library.mediators.web.interfaces.WebCommandHandler;

import reactor.core.publisher.Mono;

/**
 * Answers 200 when the map is ready, 202 while it waits or is being made (the page asks again)
 *
 * @author marco
 *
 */
@Component
public class GetRealMapHandler implements WebCommandHandler<CmdGetRealMap, SvcRealMap> {
	@Autowired
	private RealMaps service;

	@Override
	public Mono<ResponseEntity<SvcRealMap>> handle(CmdGetRealMap request) {
		return service.getRealMap(request.getName())
				.map(map -> ResponseEntity.status(map.getState() == SvcRealMap.State.READY ? HttpStatus.OK : HttpStatus.ACCEPTED).cacheControl(CacheControl.noStore()).body(map));
	}

}
