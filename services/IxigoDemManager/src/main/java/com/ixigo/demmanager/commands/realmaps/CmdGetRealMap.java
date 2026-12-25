package com.ixigo.demmanager.commands.realmaps;

import com.ixigo.demmanager.models.svc.SvcRealMap;
import com.ixigo.library.mediators.web.interfaces.WebCommandRequest;

/** Asks where a real map stands, and has it made when it is not there */
public class CmdGetRealMap implements WebCommandRequest<SvcRealMap> {
	private final String name;

	public CmdGetRealMap(String name) {
		this.name = name;
	}

	public String getName() {
		return name;
	}
}
