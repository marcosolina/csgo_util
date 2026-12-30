package com.ixigo.ui.handlers;

import java.io.Serializable;
import java.net.MalformedURLException;
import java.net.URI;
import java.net.URISyntaxException;
import java.net.URL;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.reactive.ReactorClientHttpConnector;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.ExchangeStrategies;
import org.springframework.web.reactive.function.client.WebClient;

import com.ixigo.library.config.spring.IxigoStandardServiceBeans;
import com.ixigo.library.errors.IxigoException;
import com.ixigo.library.mediators.web.interfaces.WebCommandHandler;
import com.ixigo.library.messages.IxigoMessageResource;
import com.ixigo.library.rest.interfaces.IxigoWebClientUtils;
import com.ixigo.library.security.OwnAddresses;
import com.ixigo.library.security.ServiceSignature;
import com.ixigo.ui.commands.ForwardHttpReqCmd;
import com.ixigo.ui.config.IxigoEndPoints;
import com.ixigo.ui.constants.ErrorCodes;
import com.ixigo.ui.controllers.Forward;

import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;
import reactor.netty.http.client.HttpClient;

@Component
public class ForwardHttpReqCmdHandler implements WebCommandHandler<ForwardHttpReqCmd, Object> {
	private static final Logger _LOGGER = LoggerFactory.getLogger(ForwardHttpReqCmdHandler.class);
	@Autowired
	private IxigoMessageResource msgSource;
	@Autowired
	private IxigoWebClientUtils webClient;
	@Autowired
	private IxigoEndPoints endPoints;

	/** Signs its calls to the gateway, as the shared client does: rcon-api answers to our programs alone */
	private final WebClient.Builder builderForFileDownload;
	private static final Set<String> HOP_BY_HOP_HEADERS = Set.of("connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailer", "transfer-encoding", "upgrade", "content-length");
	private static final String REPLAYS_PATH = "/demmanager/replays/";
	private static final String REAL_MAPS_PATH = "/demmanager/real-maps/";
	/** What the browser needs to know of a file that passes through: what it is, and for how long it may keep it */
	private static final List<String> FILE_HEADERS = List.of(HttpHeaders.CONTENT_TYPE, HttpHeaders.CONTENT_DISPOSITION, HttpHeaders.CACHE_CONTROL);
	private static final String RCON_COMMAND_PATH = "/ixigo-rcon-api/rcon/cmd";
	private final int size = 100 * 1024 * 1024; // 100MB
	private final ExchangeStrategies strategies = ExchangeStrategies.builder().codecs(codecs -> codecs.defaultCodecs().maxInMemorySize(size)).build();
	/**
	 * The .dem downloads' own client: the JDK's, which hands the body over as a stream on the heap. Reactor Netty
	 * held each whole demo in direct memory, and a download the browser dropped part way never gave it back: after
	 * about 40 of them every download answered 500 (OutOfMemoryError: Direct buffer memory) until a restart.
	 */
	private static final java.net.http.HttpClient DOWNLOADS = java.net.http.HttpClient.newBuilder()
			.followRedirects(java.net.http.HttpClient.Redirect.NORMAL)
			.connectTimeout(Duration.ofSeconds(30))
			.build();

	public ForwardHttpReqCmdHandler(OwnAddresses ownAddresses, ServiceSignature signature) {
		builderForFileDownload = WebClient.builder().clientConnector(new ReactorClientHttpConnector(HttpClient.create().followRedirect(true))).filter(IxigoStandardServiceBeans.signingCallsTo(ownAddresses, signature));
	}

	@Override
	public Mono<ResponseEntity<Object>> handle(ForwardHttpReqCmd cmd) {
		_LOGGER.trace("Inside ForwardHttpReqCmdHandler.handle");

		try {
			// Update the URI to let it point to the proxy Service
			var stringUri = cmd.getRequestedUri().replace(cmd.getContextPath() + Forward.REQUEST_MAPPING, endPoints.getEndPoints().get("gateway").get("base-url"));
			_LOGGER.debug(cmd.getRequestedUri());
			_LOGGER.debug(cmd.getContextPath());
			_LOGGER.debug(stringUri);
			// The request bodies are never logged: rcon-api's commands carry the RCON password (iteration 11)
			var tmpBody = Serializable.class.cast(cmd.getBody());
			var url = new URL(stringUri);

			Mono<ResponseEntity<Object>> resp = null;

			/*
			 * Dem files requires more http cache, hence I'll use a custom strategy to allow
			 * the request to manage multiple Megabytes of data
			 */
			if (isUnder(url, REAL_MAPS_PATH)) {
				// The maps of the 3D view: read only too, and up to 200 MB, so they stream through
				resp = cmd.getHttpMethod() == HttpMethod.GET ? forwardStream(url, cmd.getQueryParams()) : Mono.just(methodNotAllowed());
			} else if (isUnder(url, REPLAYS_PATH)) {
				// Replays are read only: another method must not reach the .dem download branch below, which
				// sends a GET whatever the method
				resp = cmd.getHttpMethod() == HttpMethod.GET ? forwardReplay(url) : Mono.just(methodNotAllowed());
			} else if (isRconCommand(url, stringUri)) {
				// rcon-api's answers pass through as they are, its errors included: they say what failed (the game
				// server off, the password refused, no answer in time), where the shared client below would put its
				// own 502 naming the gateway in place of any error but a 400
				resp = forwardAsItIs(url, cmd.getHttpMethod(), tmpBody);
			} else if (stringUri.endsWith(".dem") && cmd.getHttpMethod() == HttpMethod.GET) {
				// A download: GET only, so that no other method is ever sent on as a GET
				resp = forwardDownload(url);
			} else {
				resp = webClient.performRequest(Object.class, cmd.getHttpMethod(), url, Optional.empty(), Optional.ofNullable(cmd.getQueryParams()), Optional.empty(), Optional.ofNullable(tmpBody));
			}

			return resp.map(r -> {
				_LOGGER.debug(String.format("Forwarded http resp status: %s", r.getStatusCode().toString()));
				HttpHeaders headers = endToEndHeaders(r.getHeaders());
				if (r.getBody() instanceof InputStreamResource && r.getHeaders().getContentLength() >= 0) {
					// A stream goes on byte for byte, so its length holds; any other body is written anew
					headers.setContentLength(r.getHeaders().getContentLength());
				}
				return new ResponseEntity<Object>(r.getBody(), headers, r.getStatusCode());
			});
		} catch (MalformedURLException ex) {
			_LOGGER.error(ex.getMessage());
			throw new IxigoException(HttpStatus.BAD_REQUEST, msgSource.getMessage(ErrorCodes.MALFORMAT_URI), ErrorCodes.MALFORMAT_URI);
		}
	}

	/**
	 * Whether dem-manager will route the path to its replays, or to its maps: it decodes the path and ignores
	 * ;parameters and repeated slashes, so /demmanager//replays/ and /demmanager;a=b/replays/ are replays too.
	 */
	private static boolean isUnder(URL url, String place) {
		String path = URLDecoder.decode(url.getPath().replace("+", "%2B"), StandardCharsets.UTF_8);
		return path.replaceAll(";[^/]*", "").replaceAll("/{2,}", "/").contains(place);
	}

	/**
	 * Whether the request goes to rcon-api's command route: the gateway's own path followed by exactly
	 * /ixigo-rcon-api/rcon/cmd, read as the gateway will route it.
	 */
	private boolean isRconCommand(URL url, String stringUri) {
		String gatewayPath;
		try {
			gatewayPath = new URL(endPoints.getEndPoints().get("gateway").get("base-url")).getPath().replaceAll("/+$", "");
		} catch (MalformedURLException e) {
			return false;
		}
		String path = URLDecoder.decode(url.getPath().replace("+", "%2B"), StandardCharsets.UTF_8);
		return path.replaceAll(";[^/]*", "").replaceAll("/{2,}", "/").replaceAll("/+$", "").equals(gatewayPath + RCON_COMMAND_PATH);
	}

	/**
	 * Sends the request on and gives back the answer's status, headers and body unchanged, whatever its status; but an
	 * empty 2xx is the gateway's answer for a service that is not registered (Zuul answers 200 to a path without a
	 * route), not rcon-api's, which always has a body: that becomes a 503 saying so.
	 */
	private Mono<ResponseEntity<Object>> forwardAsItIs(URL url, HttpMethod method, Serializable body) {
		try {
			// @formatter:off
			WebClient.RequestBodySpec request = builderForFileDownload
					.exchangeStrategies(strategies)
					.build()
					.method(method)
					.uri(url.toURI())
					.contentType(MediaType.APPLICATION_JSON);
			WebClient.RequestHeadersSpec<?> withBody = body == null ? request : request.bodyValue(body);
			return withBody
					.exchangeToMono(response -> response.toEntity(byte[].class))
					.map(r -> {
						if (r.getStatusCode().is2xxSuccessful() && (r.getBody() == null || r.getBody().length == 0)) {
							throw new IxigoException(HttpStatus.SERVICE_UNAVAILABLE, msgSource.getMessage(ErrorCodes.RCON_API_ABSENT), ErrorCodes.RCON_API_ABSENT);
						}
						return new ResponseEntity<Object>(r.getBody(), endToEndHeaders(r.getHeaders()), r.getStatusCode());
					});
			// @formatter:on
		} catch (URISyntaxException e) {
			throw new IxigoException(HttpStatus.BAD_REQUEST, msgSource.getMessage(ErrorCodes.MALFORMAT_URI), ErrorCodes.MALFORMAT_URI);
		}
	}

	private static ResponseEntity<Object> methodNotAllowed() {
		HttpHeaders headers = new HttpHeaders();
		headers.setAllow(Set.of(HttpMethod.GET));
		return new ResponseEntity<Object>(headers, HttpStatus.METHOD_NOT_ALLOWED);
	}

	/**
	 * The replays of the 2D viewer pass through as bytes, with their status (202 while dem-manager builds
	 * one, 4xx when it refuses) and their headers (application/gzip): nothing on the way parses them, the
	 * browser decompresses them.
	 */
	private Mono<ResponseEntity<Object>> forwardReplay(URL url) {
		// @formatter:off
		return builderForFileDownload
				.exchangeStrategies(strategies)
				.build()
				.get()
				.uri(uriBuilder -> uriBuilder
						.scheme(url.getProtocol())
						.host(url.getHost())
						.port(url.getPort())
						.path(url.getPath())
						.build())
				.exchangeToMono(response -> response.toEntity(byte[].class))
				.map(r -> new ResponseEntity<Object>(r.getBody(), r.getHeaders(), r.getStatusCode()));
		// @formatter:on
	}

	/**
	 * A .dem download streams from the gateway to the browser and is never held whole in memory: the body is
	 * an InputStreamResource, which Spring copies to the response and closes, also when the browser drops the
	 * download part way (the copy fails and the upstream connection is let go). It goes as
	 * application/octet-stream with dem-manager's Content-Disposition; a refusal keeps its status (404 for an
	 * unknown file) with no body.
	 */
	private Mono<ResponseEntity<Object>> forwardDownload(URL url) {
		return Mono.fromCallable(() -> {
			var request = HttpRequest.newBuilder(url.toURI()).timeout(Duration.ofMinutes(10)).GET().build();
			HttpResponse<java.io.InputStream> response = DOWNLOADS.send(request, HttpResponse.BodyHandlers.ofInputStream());
			var status = HttpStatus.valueOf(response.statusCode());
			if (!status.is2xxSuccessful()) {
				response.body().close();
				return new ResponseEntity<Object>(status);
			}
			// The file's name as dem-manager gives it, and the bytes said to be bytes
			var headers = new HttpHeaders();
			headers.setContentType(MediaType.APPLICATION_OCTET_STREAM);
			response.headers().firstValue(HttpHeaders.CONTENT_DISPOSITION).ifPresent(value -> headers.set(HttpHeaders.CONTENT_DISPOSITION, value));
			// How much is to come: a browser shows it, and a download that was cut is known for one
			response.headers().firstValueAsLong(HttpHeaders.CONTENT_LENGTH).ifPresent(headers::setContentLength);
			return new ResponseEntity<Object>(new InputStreamResource(response.body()), headers, status);
		}).subscribeOn(Schedulers.boundedElastic());
	}

	/**
	 * A map of the 3D view, or where it stands: the answer streams through whatever its status (202 while dem-manager
	 * makes the map), with the headers that say what it is and how long the browser may keep it.
	 */
	private Mono<ResponseEntity<Object>> forwardStream(URL url, Map<String, String> queryParams) {
		return Mono.fromCallable(() -> {
			String query = queryParams == null ? "" : queryParams.entrySet().stream()
					.map(p -> URLEncoder.encode(p.getKey(), StandardCharsets.UTF_8) + "=" + URLEncoder.encode(p.getValue(), StandardCharsets.UTF_8))
					.collect(Collectors.joining("&"));
			URI address = URI.create(url.toString().replaceAll("[?#].*$", "") + (query.isEmpty() ? "" : "?" + query));
			var request = HttpRequest.newBuilder(address).timeout(Duration.ofMinutes(10)).GET().build();
			HttpResponse<java.io.InputStream> response = DOWNLOADS.send(request, HttpResponse.BodyHandlers.ofInputStream());
			var headers = new HttpHeaders();
			FILE_HEADERS.forEach(name -> response.headers().firstValue(name).ifPresent(value -> headers.set(name, value)));
			return new ResponseEntity<Object>(new InputStreamResource(response.body()), headers, HttpStatus.valueOf(response.statusCode()));
		}).subscribeOn(Schedulers.boundedElastic());
	}

	/**
	 * Copies the upstream response headers without the hop-by-hop ones. Tomcat writes its own
	 * Transfer-Encoding (and Content-Length, since the body is serialized again), so passing the
	 * upstream ones on duplicates them, and nginx (Nginx Proxy Manager) answers 502 to a duplicate
	 * Transfer-Encoding.
	 */
	private static HttpHeaders endToEndHeaders(HttpHeaders upstream) {
		var headers = new HttpHeaders();
		upstream.forEach((name, values) -> {
			if (!HOP_BY_HOP_HEADERS.contains(name.toLowerCase(Locale.ROOT))) {
				headers.addAll(name, values);
			}
		});
		return headers;
	}
}
