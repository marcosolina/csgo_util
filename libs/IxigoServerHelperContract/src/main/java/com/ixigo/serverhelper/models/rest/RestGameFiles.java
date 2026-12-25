package com.ixigo.serverhelper.models.rest;

import java.util.ArrayList;
import java.util.List;

public class RestGameFiles {
	private List<RestGameFile> files = new ArrayList<>();

	public RestGameFiles() {
	}

	public RestGameFiles(List<RestGameFile> files) {
		this.files = files;
	}

	public List<RestGameFile> getFiles() {
		return files;
	}

	public void setFiles(List<RestGameFile> files) {
		this.files = files;
	}
}
