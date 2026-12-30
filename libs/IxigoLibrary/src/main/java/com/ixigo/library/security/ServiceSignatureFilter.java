package com.ixigo.library.security;

import java.io.IOException;
import java.util.List;
import java.util.function.Supplier;

import javax.servlet.FilterChain;
import javax.servlet.ServletException;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerExecutionChain;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import org.springframework.web.util.ServletRequestPathUtils;

/**
 * Lets a call in when it is signed by one of our programs, or when its route is {@link OpenToAll}. It is a filter and not an
 * interceptor so that nothing of what is refused is kept: an upload is refused at its headers, before a file of it is written.
 */
public class ServiceSignatureFilter extends OncePerRequestFilter {
	private static final Logger LOGGER = LoggerFactory.getLogger(ServiceSignatureFilter.class);
	public static final String REFUSED = "IXIGO0401";
	/** Docker and the deploy ask it all the time; it says UP or DOWN */
	private static final String HEALTH = "/actuator/health";

	private final ServiceSignature signature;
	private final SecurityMode mode;
	private final Supplier<List<RequestMappingHandlerMapping>> routes;

	public ServiceSignatureFilter(ServiceSignature signature, SecurityMode mode, Supplier<List<RequestMappingHandlerMapping>> routes) {
		if (mode == SecurityMode.REFUSE && !signature.hasKeys()) {
			throw new IllegalStateException("No key to recognise our programs by: set IXIGO_SECURITY_KEYS, or IXIGO_SECURITY_MODE=off for a service started alone on your PC");
		}
		this.signature = signature;
		this.mode = mode;
		this.routes = routes;
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
		if (mode == SecurityMode.OFF || signature.isOurs(request.getHeader(ServiceSignature.HEADER)) || isOpen(request)) {
			chain.doFilter(request, response);
			return;
		}
		String why = request.getHeader(ServiceSignature.HEADER) == null ? "no signature" : "a signature that is not ours, or too old";
		LOGGER.warn("{} {} {} from {}: {}", mode == SecurityMode.WATCH ? "Would refuse" : "Refused", request.getMethod(), inOneLine(request.getRequestURI()), request.getRemoteAddr(), why);
		if (mode == SecurityMode.WATCH) {
			chain.doFilter(request, response);
			return;
		}
		response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
		response.setContentType("application/json");
		response.setCharacterEncoding("UTF-8");
		response.getWriter().write("{\"http_status\":\"UNAUTHORIZED\",\"error_code\":\"" + REFUSED + "\",\"error_msg\":\"Only IxiGo's own services may call this\"}");
	}

	private boolean isOpen(HttpServletRequest request) {
		String path = request.getServletPath() + (request.getPathInfo() == null ? "" : request.getPathInfo());
		if (path.equals(HEALTH) || path.startsWith(HEALTH + "/")) {
			return true;
		}
		HandlerMethod route = routeOf(request);
		return route != null && (AnnotatedElementUtils.hasAnnotation(route.getMethod(), OpenToAll.class) || AnnotatedElementUtils.hasAnnotation(route.getBeanType(), OpenToAll.class));
	}

	/** The method that will answer; null when none would, as for a file or an address that is not there: those are closed too */
	private HandlerMethod routeOf(HttpServletRequest request) {
		for (RequestMappingHandlerMapping mapping : routes.get()) {
			boolean isParsedHere = mapping.usesPathPatterns() && !ServletRequestPathUtils.hasParsedRequestPath(request);
			try {
				if (isParsedHere) {
					ServletRequestPathUtils.parseAndCache(request);
				}
				HandlerExecutionChain found = mapping.getHandler(request);
				if (found != null && found.getHandler() instanceof HandlerMethod) {
					return (HandlerMethod) found.getHandler();
				}
			} catch (HttpRequestMethodNotSupportedException e) {
				// The address is there, with another method
				return null;
			} catch (Exception e) {
				LOGGER.debug("No route for {}: {}", inOneLine(request.getRequestURI()), e.getMessage());
				return null;
			} finally {
				if (isParsedHere) {
					ServletRequestPathUtils.clearParsedRequestPath(request);
				}
			}
		}
		return null;
	}

	/** What a stranger writes in an address does not write lines of its own in the log */
	private static String inOneLine(String text) {
		String clean = text == null ? "" : text.replaceAll("[\\p{Cntrl}]", "?");
		return clean.length() > 200 ? clean.substring(0, 200) + "..." : clean;
	}
}
