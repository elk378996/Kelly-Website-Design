<?php
/**
 * Exact-email blocklist. Never blocks a domain; there is no free-provider list.
 * Live list: option kwd_starter_blocklist (normalized email => row). Columns match blocklist.csv: email, preview_site, added_et, reason.
 * Normalization: trim, lowercase; for gmail.com / googlemail.com also drop dots in the name part and everything after "+", and use gmail.com.
 * The allowlist always wins.
 */
if ( ! defined( 'ABSPATH' ) ) { exit; }

const KWD_SB_COLUMNS = array( 'email', 'preview_site', 'added_et', 'reason' );

function kwd_sb_normalize( $email ) {
	$e = strtolower( trim( (string) $email ) );
	if ( false === strpos( $e, '@' ) ) { return $e; }
	$parts  = explode( '@', $e, 2 );
	$name   = $parts[0];
	$domain = trim( $parts[1] );
	if ( 'googlemail.com' === $domain || 'gmail.com' === $domain ) {
		$domain = 'gmail.com';
		$plus   = strpos( $name, '+' );
		if ( false !== $plus ) { $name = substr( $name, 0, $plus ); }
		$name = str_replace( '.', '', $name );
	}
	return $name. '@'. $domain;
}
function kwd_sb_list() { $l = get_option( 'kwd_starter_blocklist', array() ); return is_array( $l ) ? $l : array(); }
function kwd_sb_allow_list() { $l = get_option( 'kwd_starter_allowlist', array() ); return is_array( $l ) ? $l : array(); }
function kwd_sb_log_only() { return (bool) kwd_starter_setting( 'log_only' ); }

/** Replace the allowlist from a textarea (one email per line). Invalid lines are dropped. Returns the saved list. */
function kwd_sb_set_allowlist_text( $text ) {
	$out = array();
	foreach ( preg_split( '/[\r\n,;]+/', (string) $text ) as $line ) {
		$n = kwd_sb_normalize( sanitize_email( trim( $line ) ) );
		if ( $n && is_email( $n ) ) { $out[ $n ] = $n; }
	}
	$out = array_values( $out );
	update_option( 'kwd_starter_allowlist', $out, false );
	return $out;
}
/** Add one exact address. Returns true when added, or a short reason string when not. */
function kwd_sb_add( $email, $preview_site = '', $reason = '', $added_et = '' ) {
	$n = kwd_sb_normalize( sanitize_email( (string) $email ) );
	if ( ! $n || ! is_email( $n ) ) { return 'not a valid email'; }
	if ( in_array( $n, kwd_sb_allow_list(), true ) ) { kwd_starter_log( "blocklist: not added, allowlisted: $n" ); return 'allowlisted'; }
	$list = kwd_sb_list();
	if ( isset( $list[ $n ] ) ) { return 'already listed'; }
	$list[ $n ] = array(
		'email'        => $n,
		'preview_site' => sanitize_text_field( (string) $preview_site ),
		'added_et'     => $added_et ? sanitize_text_field( (string) $added_et ) : kwd_starter_iso( time() ),
		'reason'       => sanitize_text_field( (string) $reason ),
	);
	update_option( 'kwd_starter_blocklist', $list, false );
	kwd_starter_log( "blocklist: added $n (". $list[ $n ]['reason']. ')' );
	return true;
}
function kwd_sb_remove( $email ) {
	$n = kwd_sb_normalize( (string) $email ); $list = kwd_sb_list();
	if ( ! isset( $list[ $n ] ) ) { return false; }
	unset( $list[ $n ] );
	update_option( 'kwd_starter_blocklist', $list, false );
	kwd_starter_log( "blocklist: removed $n" );
	return true;
}
function kwd_sb_is_blocked( $email ) {
	$n = kwd_sb_normalize( (string) $email );
	if ( in_array( $n, kwd_sb_allow_list(), true ) ) { return false; }   // allowlist always wins
	$list = kwd_sb_list();
	return isset( $list[ $n ] );                                          // exact address only, never a domain
}
/** CSV text in the blocklist.csv columns. Cells starting with = + - @ get a leading apostrophe so spreadsheets do not run them as formulas. */
function kwd_sb_csv() {
	$h = fopen( 'php://temp', 'r+' );
	fputcsv( $h, KWD_SB_COLUMNS );
	foreach ( kwd_sb_list() as $row ) {
		$line = array();
		foreach ( KWD_SB_COLUMNS as $c ) {
			$v = isset( $row[ $c ] ) ? (string) $row[ $c ] : '';
			if ( 'email' !== $c && '' !== $v && false !== strpos( '=+-@', $v[0] ) ) { $v = "'". $v; }
			$line[] = $v;
		}
		fputcsv( $h, $line );
	}
	rewind( $h ); $out = stream_get_contents( $h ); fclose( $h );
	return $out;
}

// Enforcement on any request-time payment request form's email field (only when a request form ID is set).
add_action( 'wpforms_process', 'kwd_sb_enforce', 10, 3 );
function kwd_sb_enforce( $fields, $entry, $form_data ) {
	$form_id = (int) kwd_starter_setting( 'request_form_id' );
	if ( ! $form_id || ! isset( $form_data['id'] ) || (int) $form_data['id'] !== $form_id ) { return; }
	$field_id = (int) kwd_starter_setting( 'request_email_field_id' );
	$email    = isset( $fields[ $field_id ]['value'] ) ? (string) $fields[ $field_id ]['value'] : '';
	if ( '' === $email || ! kwd_sb_is_blocked( $email ) ) { return; }
	if ( kwd_sb_log_only() ) { kwd_starter_log( 'blocklist LOG ONLY: would block '. kwd_sb_normalize( $email ) ); return; }
	kwd_starter_log( 'blocklist: blocked '. kwd_sb_normalize( $email ) );
	// Stand-in wording (Content Writer to replace). It does not say why.
	wpforms()->get( 'process' )->errors[ $form_id ][ $field_id ] = esc_html__( "We can't start a preview with this email address. Please email us if you think this is a mistake.", 'kwd-starter' );
}
