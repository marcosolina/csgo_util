package com.ixigo.ui.security;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.Optional;

import javax.servlet.http.Cookie;
import javax.servlet.http.HttpServletRequest;

import org.springframework.http.ResponseCookie;

import com.auth0.jwt.JWT;
import com.auth0.jwt.algorithms.Algorithm;
import com.auth0.jwt.exceptions.JWTVerificationException;
import com.auth0.jwt.interfaces.DecodedJWT;

/**
 * Who is signed in: their Steam ID in a cookie that we sign, so nothing is kept here and a restart signs nobody out. The
 * page's scripts cannot read it, and the browser does not send it with a call that another site makes. It says who
 * somebody is, not what they may do: that is asked of the group each time.
 */
public class SiteSession {
	public static final String COOKIE = "ixigo-session";
	public static final Duration LASTS = Duration.ofDays(30);
	private static final String ISSUER = "ixigo-ui";

	private final Algorithm algorithm;
	private final Clock clock;
	private final String path;

	public SiteSession(byte[] key, Clock clock, String path) {
		this.algorithm = Algorithm.HMAC256(key);
		this.clock = clock;
		this.path = path;
	}

	public ResponseCookie start(String steamId, boolean isSecure) {
		Instant now = clock.instant();
		String token = JWT.create().withIssuer(ISSUER).withSubject(steamId).withIssuedAt(Date.from(now)).withExpiresAt(Date.from(now.plus(LASTS))).sign(algorithm);
		return cookie(COOKIE, token, LASTS, isSecure);
	}

	public ResponseCookie end(boolean isSecure) {
		return cookie(COOKIE, "", Duration.ZERO, isSecure);
	}

	/** A cookie of ours: not for scripts, not sent along with what another site asks */
	public ResponseCookie cookie(String name, String value, Duration lasts, boolean isSecure) {
		return ResponseCookie.from(name, value).httpOnly(true).secure(isSecure).sameSite("Lax").path(path).maxAge(lasts).build();
	}

	/** The Steam ID of who is signed in */
	public Optional<String> steamIdOf(HttpServletRequest request) {
		return valueOf(request, COOKIE).flatMap(token -> {
			try {
				DecodedJWT decoded = JWT.require(algorithm).withIssuer(ISSUER).build().verify(token);
				// The library looks at the computer's own clock; ours is the one the tests move
				boolean isOver = decoded.getExpiresAt() == null || !decoded.getExpiresAt().toInstant().isAfter(clock.instant());
				return isOver ? Optional.empty() : Optional.ofNullable(decoded.getSubject());
			} catch (JWTVerificationException e) {
				return Optional.empty();
			}
		});
	}

	public static Optional<String> valueOf(HttpServletRequest request, String name) {
		if (request.getCookies() != null) {
			for (Cookie cookie : request.getCookies()) {
				if (name.equals(cookie.getName()) && !cookie.getValue().isEmpty()) {
					return Optional.of(cookie.getValue());
				}
			}
		}
		return Optional.empty();
	}
}
