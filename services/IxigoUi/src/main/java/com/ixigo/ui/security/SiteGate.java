package com.ixigo.ui.security;

import java.io.IOException;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import javax.servlet.FilterChain;
import javax.servlet.ServletException;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.web.filter.OncePerRequestFilter;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.ixigo.library.errors.IxigoException;
import com.ixigo.library.messages.IxigoMessageResource;
import com.ixigo.library.security.SecurityMode;
import com.ixigo.ui.constants.ErrorCodes;
import com.ixigo.ui.controllers.Forward;

/**
 * Stands before what the site passes on to the services (/services/...): refuses what is not in {@link SiteCalls}, and what
 * is for the group when somebody else asks. As a filter it does so before a body is read. While it only watches, it writes
 * in the log what it would have refused.
 */
public class SiteGate extends OncePerRequestFilter {
	private static final Logger LOGGER = LoggerFactory.getLogger(SiteGate.class);
	/** What the pages send is a few thousand characters at most: a list of players, a command */
	private static final long LARGEST_BODY = 100_000;

	private final SiteCalls calls;
	private final SiteSession session;
	private final Group group;
	private final SiteAddresses addresses;
	private final SecurityMode mode;
	private final IxigoMessageResource messages;
	private final ObjectMapper json = new ObjectMapper();

	/** @param session null when there is no key to sign sessions with: then nobody is signed in */
	public SiteGate(SiteCalls calls, SiteSession session, Group group, SiteAddresses addresses, SecurityMode mode, IxigoMessageResource messages) {
		this.calls = calls;
		this.session = session;
		this.group = group;
		this.addresses = addresses;
		this.mode = mode;
		this.messages = messages;
	}

	@Override
	protected boolean shouldNotFilter(HttpServletRequest request) {
		String path = request.getRequestURI().substring(request.getContextPath().length());
		return !request.getServletPath().startsWith(Forward.REQUEST_MAPPING + "/") && !path.startsWith(Forward.REQUEST_MAPPING + "/");
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
		SiteCalls.Answer answer = calls.of(HttpMethod.resolve(request.getMethod()), pathOf(request), null);
		IxigoException refusal = refusalOf(request, answer);
		if (refusal != null && !isOnlyWatching(request, refusal)) {
			if (refusal.getStatus() == HttpStatus.METHOD_NOT_ALLOWED) {
				response.setHeader(HttpHeaders.ALLOW, answer.getMethods().stream().map(Enum::name).sorted().collect(Collectors.joining(", ")));
			}
			response.setStatus(refusal.getStatus().value());
			response.setContentType("application/json");
			response.setCharacterEncoding("UTF-8");
			response.getWriter().write(json.writeValueAsString(refusal));
			return;
		}
		chain.doFilter(request, response);
	}

	/** For what only the body tells: a command that sets the teams. Throws when it is refused */
	public void check(HttpServletRequest request, Object body) throws IxigoException {
		IxigoException refusal = refusalOf(request, calls.of(HttpMethod.resolve(request.getMethod()), pathOf(request), body));
		if (refusal != null && !isOnlyWatching(request, refusal)) {
			throw refusal;
		}
	}

	private boolean isOnlyWatching(HttpServletRequest request, IxigoException refusal) {
		if (mode == SecurityMode.OFF) {
			return true;
		}
		LOGGER.warn("{} {} {}: {}", mode == SecurityMode.WATCH ? "Would refuse" : "Refused", request.getMethod(), request.getRequestURI().replaceAll("[\\p{Cntrl}]", "?"), refusal.getErrorCode());
		return mode == SecurityMode.WATCH;
	}

	private IxigoException refusalOf(HttpServletRequest request, SiteCalls.Answer answer) {
		if (answer.getAccess() == null) {
			return answer.getMethods().isEmpty() ? refusal(HttpStatus.NOT_FOUND, ErrorCodes.NO_SUCH_CALL) : refusal(HttpStatus.METHOD_NOT_ALLOWED, ErrorCodes.NO_SUCH_CALL);
		}
		if (Set.of("POST", "PUT").contains(request.getMethod()) && (request.getContentLengthLong() > LARGEST_BODY || request.getHeader(HttpHeaders.TRANSFER_ENCODING) != null)) {
			return refusal(HttpStatus.PAYLOAD_TOO_LARGE, ErrorCodes.TOO_LONG);
		}
		return answer.getAccess() == SiteCalls.Access.OPEN ? null : refusalOfTheGroup(request);
	}

	private IxigoException refusalOfTheGroup(HttpServletRequest request) {
		String origin = request.getHeader(HttpHeaders.ORIGIN);
		// The browser says which page asks: another site's cannot use who is signed in here
		Optional<String> steamId = session == null || (origin != null && !addresses.isOrigin(origin)) ? Optional.empty() : session.steamIdOf(request);
		if (steamId.isEmpty()) {
			return refusal(HttpStatus.UNAUTHORIZED, ErrorCodes.SIGN_IN);
		}
		Optional<Boolean> isInGroup = group.has(steamId.get());
		if (isInGroup.isEmpty()) {
			return refusal(HttpStatus.SERVICE_UNAVAILABLE, ErrorCodes.GROUP_UNKNOWN);
		}
		return isInGroup.get() ? null : refusal(HttpStatus.FORBIDDEN, ErrorCodes.NOT_IN_GROUP);
	}

	private IxigoException refusal(HttpStatus status, String code) {
		return new IxigoException(status, messages.getMessage(code), code);
	}

	/** What comes after /services, as it was sent */
	private static String pathOf(HttpServletRequest request) {
		String prefix = request.getContextPath() + Forward.REQUEST_MAPPING;
		String uri = request.getRequestURI();
		return uri.startsWith(prefix + "/") ? uri.substring(prefix.length()) : null;
	}
}
