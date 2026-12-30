package com.ixigo.library.security;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Marks a route that anybody may call. Every other route of a service answers only to our own programs, which sign their
 * calls ({@link ServiceSignature}): a new route is closed until somebody opens it on purpose.
 */
@Documented
@Target({ ElementType.METHOD, ElementType.TYPE })
@Retention(RetentionPolicy.RUNTIME)
public @interface OpenToAll {
	/** Why a stranger may call it */
	String value();
}
