<?php
/**
 * Live domain availability check for the request form.
 *   GET /wp-json/kwd-starter/v1/domain?name=example.com&_kwd=<nonce>
 *   -> {"status":"available"|"taken"|"unknown","name":"example.com"}   (never a price)
 * Server side: the name is validated (letters, digits, hyphens, a TLD;.com is added when there is none), the TLD's RDAP server is found in the IANA
 * bootstrap file, and that server is asked for the domain with an 8-second timeout. 404 = available, 200 = taken, anything else (or a TLD with no RDAP
 * server) = unknown ("couldn't check, we'll confirm"). We do NOT use rdap.org: for a TLD it has no server for (for example.io) it answers 404, which would read as "available".
 * RDAP "available" is not a guarantee; the domain is confirmed at registration.
 * Results are cached 10 minutes (unknown: 1 minute). 20 lookups per IP per 10 minutes. A nonce is required.
 */
if ( ! defined( 'ABSPATH' ) ) { exit; }

const KWD_DOM_BOOTSTRAP = 'https://data.iana.org/rdap/dns.json';
const KWD_DOM_CACHE_TTL = 600;
const KWD_DOM_RATE_MAX  = 20;
const KWD_DOM_RATE_WIN  = 600;

add_action( 'rest_api_init', function () {
	register_rest_route( 'kwd-starter/v1', '/domain', array(
		'methods'             => 'GET',
		'callback'            => 'kwd_dom_rest',
		'permission_callback' => '__return_true',   // public form visitors; protected by nonce + rate limit
		'args'                => array( 'name' => array( 'required' => true, 'sanitize_callback' => 'sanitize_text_field' ), '_kwd' => array( 'required' => false, 'sanitize_callback' => 'sanitize_text_field' ) ),
	) );
} );
add_action( 'wpforms_frontend_output', 'kwd_dom_enqueue', 10, 1 );

/** Words shown next to the box. Stand-ins for Content Writer (copy_overrides.json > form.fields.domain_check); filterable. */
function kwd_dom_labels() {
	return apply_filters( 'kwd_starter_domain_labels', array( 'available' => 'Available', 'taken' => 'Taken, try another', 'checking' => 'Checking...', 'unknown' => "Couldn't check, we'll confirm" ) );
}
function kwd_dom_enqueue( $form_data ) {
	$s = kwd_starter_settings();
	if ( empty( $s['request_form_id'] ) || empty( $form_data['id'] ) || (int) $form_data['id'] !== (int) $s['request_form_id'] || empty( $s['domain_input_field_id'] ) ) { return; }
	wp_enqueue_script( 'kwd-starter-domain', plugins_url( 'assets/domain-check.js', dirname( __FILE__ ) ), array(), KWD_STARTER_VERSION, true );
	wp_localize_script( 'kwd-starter-domain', 'KWD_DOMAIN', array(
		'endpoint'  => esc_url_raw( rest_url( 'kwd-starter/v1/domain' ) ),
		'nonce'     => wp_create_nonce( 'kwd_starter_domain' ),
		'formId'    => (int) $form_data['id'],
		'inputId'   => (int) $s['domain_input_field_id'],
		'requestedId' => (int) $s['domain_requested_field_id'],
		'statusId'  => (int) $s['domain_status_field_id'],
		'choiceId'  => 32,
		'newChoice' => 1,
		'labels'    => kwd_dom_labels(),
	) );
}

/** Clean a typed name. Returns the domain (lower-case, no scheme/www/path,.com added when there is no TLD) or '' if it is not valid. */
function kwd_dom_normalize( $raw ) {
	$d = strtolower( trim( (string) $raw ) );
	$d = preg_replace( '#^[a-z][a-z0-9+.-]*://#', '', $d );
	$d = preg_replace( '#[/?\#].*$#', '', $d );
	$d = preg_replace( '#^www\.#', '', $d );
	$d = rtrim( $d, '.' );
	if ( '' === $d ) { return ''; }
	if ( false === strpos( $d, '.' ) ) { $d.= '.com'; }
	if ( strlen( $d ) > 253 ) { return ''; }
	// labels: letters, digits and hyphens, not starting or ending with a hyphen, max 63 characters; the TLD is letters only (2 to 24)
	if ( ! preg_match( '/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/', $d ) ) { return ''; }
	return $d;
}
/** 404 = available, 200 = taken, anything else = unknown. */
function kwd_dom_status_from_code( $code ) {
	if ( 404 === (int) $code ) { return 'available'; }
	if ( 200 === (int) $code ) { return 'taken'; }
	return 'unknown';
}
/** RDAP base URL for a TLD from the IANA bootstrap (cached one day), or '' when the TLD has no RDAP server. */
function kwd_dom_rdap_base( $tld ) {
	$map = get_transient( 'kwd_dom_bootstrap' );
	if ( ! is_array( $map ) ) {
		$res = wp_remote_get( KWD_DOM_BOOTSTRAP, array( 'timeout' => 8, 'headers' => array( 'Accept' => 'application/json' ) ) );
		if ( is_wp_error( $res ) || 200 !== (int) wp_remote_retrieve_response_code( $res ) ) { return ''; }
		$j = json_decode( (string) wp_remote_retrieve_body( $res ), true );
		if ( ! is_array( $j ) || empty( $j['services'] ) ) { return ''; }
		$map = array();
		foreach ( $j['services'] as $svc ) {
			if ( ! isset( $svc[0], $svc[1] ) ) { continue; }
			foreach ( (array) $svc[0] as $t ) {
				$https = '';
				foreach ( (array) $svc[1] as $u ) { if ( 0 === strpos( $u, 'https://' ) ) { $https = $u; break; } }
				if ( '' === $https && ! empty( $svc[1][0] ) ) { $https = preg_replace( '#^http://#', 'https://', (string) $svc[1][0] ); }
				if ( '' !== $https ) { $map[ strtolower( $t ) ] = trailingslashit( $https ); }
			}
		}
		set_transient( 'kwd_dom_bootstrap', $map, DAY_IN_SECONDS );
	}
	return isset( $map[ $tld ] ) ? $map[ $tld ] : '';
}
/** Ask RDAP. Returns available | taken | unknown. */
function kwd_dom_lookup( $name ) {
	$tld  = substr( strrchr( $name, '.' ), 1 );
	$base = kwd_dom_rdap_base( $tld );
	if ( '' === $base ) { return 'unknown'; }
	$res = wp_remote_get( $base. 'domain/'. rawurlencode( $name ), array( 'timeout' => 8, 'redirection' => 3, 'headers' => array( 'Accept' => 'application/rdap+json, application/json' ) ) );
	if ( is_wp_error( $res ) ) { return 'unknown'; }
	return kwd_dom_status_from_code( wp_remote_retrieve_response_code( $res ) );
}
function kwd_dom_client_ip() {
	$ip = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '';   // not X-Forwarded-For: it can be faked
	return apply_filters( 'kwd_starter_client_ip', $ip );
}
/** true if this IP may do another lookup; counts it. Fixed window of 10 minutes from the first lookup. */
function kwd_dom_rate_ok( $ip ) {
	$key = 'kwd_dom_rl_'. md5( (string) $ip );
	$d   = get_transient( $key );
	if ( ! is_array( $d ) ) { $d = array( 'n' => 0, 't' => time() ); }
	if ( $d['n'] >= KWD_DOM_RATE_MAX ) { return false; }
	$d['n']++;
	set_transient( $key, $d, max( 1, KWD_DOM_RATE_WIN - ( time() - $d['t'] ) ) );
	return true;
}
function kwd_dom_rest( $request ) {
	if ( ! wp_verify_nonce( (string) $request->get_param( '_kwd' ), 'kwd_starter_domain' ) ) {
		return new WP_REST_Response( array( 'status' => 'unknown', 'error' => 'bad_nonce' ), 403 );
	}
	if ( ! kwd_dom_rate_ok( kwd_dom_client_ip() ) ) {
		return new WP_REST_Response( array( 'status' => 'unknown', 'error' => 'rate_limited' ), 429 );
	}
	$name = kwd_dom_normalize( (string) $request->get_param( 'name' ) );
	if ( '' === $name ) { return new WP_REST_Response( array( 'status' => 'invalid', 'name' => '' ), 200 ); }
	$ck     = 'kwd_dom_'. md5( $name );
	$cached = get_transient( $ck );
	if ( is_string( $cached ) && '' !== $cached ) { return new WP_REST_Response( array( 'status' => $cached, 'name' => $name ), 200 ); }
	$status = kwd_dom_lookup( $name );
	set_transient( $ck, $status, 'unknown' === $status ? MINUTE_IN_SECONDS : KWD_DOM_CACHE_TTL );
	return new WP_REST_Response( array( 'status' => $status, 'name' => $name ), 200 );
}
