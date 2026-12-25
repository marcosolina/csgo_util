package com.ixigo.demmanager.handlers.realmaps;

import java.io.BufferedInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.io.UncheckedIOException;
import java.nio.file.Path;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;

import com.ixigo.demmanager.commands.realmaps.CmdGetRealMapFile;
import com.ixigo.demmanager.constants.ErrorCodes;
import com.ixigo.demmanager.services.interfaces.RealMaps;
import com.ixigo.library.errors.IxigoException;
import com.ixigo.library.mediators.web.interfaces.WebCommandHandler;
import com.ixigo.library.messages.IxigoMessageResource;

import reactor.core.publisher.Mono;

/**
 * A map's file as it is on the disk, whole or a part of it: a browser does not keep an answer of many megabytes, but it
 * does keep a small one, for good, since the address holds the stamp of the version.
 *
 * @author marco
 *
 */
@Component
public class GetRealMapFileHandler implements WebCommandHandler<CmdGetRealMapFile, Resource> {
	private static final String FOR_GOOD = "public, max-age=31536000, immutable";
	private static final int READ_AHEAD = 1 << 20;
	/** The page's own number (PART in fetchRealMap.ts) */
	private static final int PART = 4 << 20;

	@Autowired
	private RealMaps service;
	@Autowired
	private IxigoMessageResource msgSource;

	@Override
	public Mono<ResponseEntity<Resource>> handle(CmdGetRealMapFile request) {
		return service.getFile(request.getName(), request.getFileName(), request.getStamp()).map(file -> {
			// An explicit name, or Spring names it f.txt (its protection for URLs ending in an extension)
			ContentDisposition inline = ContentDisposition.inline().filename(request.getFileName()).build();
			return ResponseEntity.ok()
					.contentType(request.getFileName().endsWith(".json") ? MediaType.APPLICATION_JSON : MediaType.APPLICATION_OCTET_STREAM)
					.header(HttpHeaders.CACHE_CONTROL, FOR_GOOD)
					.header(HttpHeaders.CONTENT_DISPOSITION, inline.toString())
					.<Resource>body(request.getPart() == null ? readAhead(file) : partOf(file, request.getPart()));
		});
	}

	private Resource partOf(Path file, int part) {
		try (RandomAccessFile in = new RandomAccessFile(file.toFile(), "r")) {
			long from = (long) part * PART;
			if (part < 0 || from >= in.length()) {
				throw new IxigoException(HttpStatus.NOT_FOUND, msgSource.getMessage(ErrorCodes.ERROR_REAL_MAP_NOT_FOUND), ErrorCodes.ERROR_REAL_MAP_NOT_FOUND);
			}
			byte[] bytes = new byte[(int) Math.min(PART, in.length() - from)];
			in.seek(from);
			in.readFully(bytes);
			return new ByteArrayResource(bytes);
		} catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	/** Spring copies a file by a few kilobytes at a time, which a folder shared into the container answers slowly */
	private static Resource readAhead(Path file) {
		return new FileSystemResource(file) {
			@Override
			public InputStream getInputStream() throws IOException {
				return new BufferedInputStream(super.getInputStream(), READ_AHEAD);
			}
		};
	}

}
