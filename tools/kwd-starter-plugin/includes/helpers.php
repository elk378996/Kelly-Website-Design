<?php
if ( ! defined( 'ABSPATH' ) ) { exit; }

/** Safe defaults: kill switch ON (no emails), test mode ON, blocklist log-only ON. */
function kwd_starter_defaults() {
	return array(
		'kill_switch'            => 1,
		'test_mode'              => 1,
		'test_recipient'         => '',
		'test_minutes_per_hour'  => 1,     // test mode: 1 schedule hour = this many real minutes
		'log_only'               => 1,     // blocklist: log what WOULD be blocked, refuse nothing
		'request_form_id'        => 0,
		'request_email_field_id' => 3,
		'first_name_field_id'    => 1,
		'approve_form_id'        => 0,
		'approve_email_field_id' => 2,
		'domain_input_field_id'     => 35,   // the visible box where the client types the domain (new-domain choice)
		'domain_requested_field_id' => 71,   // hidden: cleaned domain name
		'domain_status_field_id'    => 72,   // hidden: available / taken / unknown
		'alert_email'            => '',    // blank = the site admin email
		'pay_url'                => '',
		'coupon'                 => '',
	);
}
function kwd_starter_settings() {
	$s = get_option( 'kwd_starter_settings', array() );
	return array_merge( kwd_starter_defaults(), is_array( $s ) ? $s : array() );
}
function kwd_starter_setting( $key ) {
	$s = kwd_starter_settings();
	return isset( $s[ $key ] ) ? $s[ $key ] : null;
}
/** Take raw input (e.g. $_POST['kwd']), sanitize every key, merge into the saved settings. Unknown keys are ignored. */
function kwd_starter_save_settings( $raw, $only = null ) {
	$cur = kwd_starter_settings();
	$new = $cur;
	$def = kwd_starter_defaults();
	foreach ( $def as $k => $d ) {
		if ( null !== $only && ! in_array( $k, $only, true ) ) { continue; }
		$v = isset( $raw[ $k ] ) ? wp_unslash( $raw[ $k ] ) : null;
		switch ( $k ) {
			case 'kill_switch':
			case 'test_mode':
			case 'log_only':
				$new[ $k ] = ( null !== $v && '' !== $v && '0' !== (string) $v ) ? 1 : 0; break;
			case 'request_form_id':
			case 'request_email_field_id':
			case 'first_name_field_id':
			case 'approve_form_id':
			case 'approve_email_field_id':
			case 'domain_input_field_id':
			case 'domain_requested_field_id':
			case 'domain_status_field_id':
				$new[ $k ] = absint( $v ); break;
			case 'test_minutes_per_hour':
				$f = (float) $v; $new[ $k ] = ( $f >= 0.05 && $f <= 60 ) ? $f : $cur[ $k ]; break;
			case 'test_recipient':
			case 'alert_email':
				$new[ $k ] = sanitize_email( (string) $v ); break;
			case 'pay_url':
				$new[ $k ] = esc_url_raw( (string) $v ); break;
			default:
				$new[ $k ] = sanitize_text_field( (string) $v );
		}
	}
	update_option( 'kwd_starter_settings', $new, false );
	return $new;
}
function kwd_starter_activate() {
	if ( false === get_option( 'kwd_starter_settings', false ) ) { add_option( 'kwd_starter_settings', kwd_starter_defaults(), '', false ); }
	if ( ! wp_next_scheduled( 'kwd_starter_tick' ) ) { wp_schedule_event( time() + 60, 'kwd_starter_five_min', 'kwd_starter_tick' ); }
}
function kwd_starter_deactivate() { wp_clear_scheduled_hook( 'kwd_starter_tick' ); }

function kwd_starter_log( $msg ) {
	$log = get_option( 'kwd_starter_log', array() );
	if ( ! is_array( $log ) ) { $log = array(); }
	$log[] = kwd_starter_iso( time() ). ' '. sanitize_text_field( (string) $msg );
	update_option( 'kwd_starter_log', array_slice( $log, -200 ), false );
}
function kwd_starter_ny() { return new DateTimeZone( 'America/New_York' ); }
function kwd_starter_iso( $ts ) { $d = new DateTime( '@'. (int) $ts ); $d->setTimezone( kwd_starter_ny() ); return $d->format( 'c' ); }
function kwd_starter_human( $ts ) { $d = new DateTime( '@'. (int) $ts ); $d->setTimezone( kwd_starter_ny() ); return $d->format( 'l, M j \a\t g:i A' ). ' ET'; }
function kwd_starter_short( $ts ) { if ( ! $ts ) { return ''; } $d = new DateTime( '@'. (int) $ts ); $d->setTimezone( kwd_starter_ny() ); return $d->format( 'M j, g:i A' ). ' ET'; }
/** Parse an ISO / readable date; a date without an offset is read as America/New_York. Returns a timestamp or 0. */
function kwd_starter_parse_time( $s ) {
	$s = trim( (string) $s );
	if ( '' === $s ) { return 0; }
	try { $d = new DateTime( $s, kwd_starter_ny() ); } catch ( Exception $e ) { return 0; }
	return (int) $d->format( 'U' );
}
