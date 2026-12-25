package com.ixigo.serverhelper.commands;

import java.util.List;

import org.springframework.core.io.Resource;

import com.ixigo.library.mediators.web.interfaces.WebCommandRequest;

public class GetSharedGameFilesCmd implements WebCommandRequest<Resource> {
	private final List<String> names;

	public GetSharedGameFilesCmd(List<String> names) {
		this.names = names;
	}

	public List<String> getNames() {
		return names;
	}
}
