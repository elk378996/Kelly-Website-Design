<?php
/**
 * 72-hour countdown. One "request" record per client (captured from any request-time payment request form, or created from this site's own values on a preview clone).
 * At 0/24/48/60/70 hours it sends Content Writer's emails (templates/kwd-starter-countdown-templates.json, generated word for word from emails/countdown.md).
 * At 72 hours with no approval it FLAGS the request "refund due". It never refunds and never calls Square.
 * Safe defaults: kill switch ON = no email is ever sent; test mode ON = emails go only to the test recipient on a compressed clock, and nothing is flagged, blocklisted or alerted for real.
 */
if ( ! defined( 'ABSPATH' ) ) { exit; }

const KWD_SC_WINDOW_HOURS = 72;

add_filter( 'cron_schedules', function ( $s ) {
	$s['kwd_starter_five_min'] = array( 'interval' => 300, 'display' => 'Every 5 minutes (KWD Starter)' );
	return $s;
} );
add_action( 'init', function () {
	if ( ! wp_next_scheduled( 'kwd_starter_tick' ) ) { wp_schedule_event( time() + 60, 'kwd_starter_five_min', 'kwd_starter_tick' ); }
} );
add_action( 'kwd_starter_tick', 'kwd_sc_run' );
add_action( 'wpforms_process_complete', 'kwd_sc_on_form_complete', 10, 4 );

function kwd_sc_requests() { $r = get_option( 'kwd_starter_requests', array() ); return is_array( $r ) ? $r : array(); }
function kwd_sc_save( $reqs ) { update_option( 'kwd_starter_requests', $reqs, false ); }
function kwd_sc_templates() {
	$f = KWD_STARTER_DIR. 'templates/kwd-starter-countdown-templates.json';
	$d = is_readable( $f ) ? json_decode( (string) file_get_contents( $f ), true ) : null;
	return ( is_array( $d ) && isset( $d['templates'] ) && is_array( $d['templates'] ) ) ? $d['templates'] : array();
}
function kwd_sc_blank_request( $id ) {
	return array( 'id' => $id, 'email' => '', 'first_name' => '', 'requested_at' => 0, 'expires_at' => 0, 'terms_agreed_at' => '', 'preview_url' => '',
		'source' => 'form', 'entry_id' => 0, 'sent' => array(), 'sent_test' => array(), 'test_expired' => 0, 'approved_at' => 0, 'refund_due' => null, 'refunded_at' => 0 );
}

/** This site's own values (set on Tools > KWD Starter > This site, or by wpcli.sh) become the request called "site". */
function kwd_sc_sync_site_request() {
	$req = kwd_starter_parse_time( get_option( 'kwd_starter_requested_at', '' ) );
	$exp = kwd_starter_parse_time( get_option( 'kwd_starter_expires_at', '' ) );
	$reqs = kwd_sc_requests();
	if ( ! $req || ! $exp ) { return; }
	$r = isset( $reqs['site'] ) ? $reqs['site'] : kwd_sc_blank_request( 'site' );
	$r['source']          = 'site';
	$r['email']           = sanitize_email( (string) get_option( 'kwd_starter_client_email', '' ) );
	$r['first_name']      = sanitize_text_field( (string) get_option( 'kwd_starter_first_name', '' ) );
	$r['requested_at']    = $req;
	$r['expires_at']      = $exp;
	$r['terms_agreed_at'] = sanitize_text_field( (string) get_option( 'kwd_starter_terms_agreed_at', '' ) );
	$r['preview_url']     = home_url( '/' );
	$reqs['site']         = $r;
	kwd_sc_save( $reqs );
}

function kwd_sc_on_form_complete( $fields, $entry, $form_data, $entry_id = 0 ) {
	if ( ! isset( $form_data['id'] ) ) { return; }
	$form_id = (int) $form_data['id']; $s = kwd_starter_settings();
	if ( $s['request_form_id'] && $form_id === (int) $s['request_form_id'] ) {
		$email = isset( $fields[ (int) $s['request_email_field_id'] ]['value'] ) ? sanitize_email( (string) $fields[ (int) $s['request_email_field_id'] ]['value'] ) : '';
		$name  = isset( $fields[ (int) $s['first_name_field_id'] ]['value'] ) ? trim( (string) $fields[ (int) $s['first_name_field_id'] ]['value'] ) : '';
		$parts = preg_split( '/\s+/', $name );
		$first = sanitize_text_field( $parts ? $parts[0] : '' );
		if ( ! is_email( $email ) ) { kwd_starter_log( "request form {$form_id}: entry {$entry_id} has no valid email at field ". (int) $s['request_email_field_id'] ); return; }
		$now  = time();
		$id   = 'r'. $now. '-'. substr( md5( $email. microtime() ), 0, 6 );
		$r    = kwd_sc_blank_request( $id );
		$r['email'] = $email; $r['first_name'] = $first; $r['requested_at'] = $now; $r['expires_at'] = $now + KWD_SC_WINDOW_HOURS * HOUR_IN_SECONDS;
		$r['entry_id'] = absint( $entry_id ); $r['terms_agreed_at'] = kwd_starter_iso( $now );
		$reqs = kwd_sc_requests(); $reqs[ $id ] = $r; kwd_sc_save( $reqs );
		kwd_starter_log( "request captured: {$email} (entry ". absint( $entry_id ). '), expires '. kwd_starter_iso( $r['expires_at'] ) );
	} elseif ( $s['approve_form_id'] && $form_id === (int) $s['approve_form_id'] ) {
		$email = isset( $fields[ (int) $s['approve_email_field_id'] ]['value'] ) ? sanitize_email( (string) $fields[ (int) $s['approve_email_field_id'] ]['value'] ) : '';
		if ( ! $email ) { return; }
		kwd_sc_mark_approved_by_email( $email );
	}
}
function kwd_sc_mark_approved_by_email( $email ) {
	$n = kwd_sb_normalize( $email ); $reqs = kwd_sc_requests(); $hit = 0;
	foreach ( $reqs as $id => $r ) {
		if ( empty( $r['approved_at'] ) && kwd_sb_normalize( $r['email'] ) === $n ) { $reqs[ $id ]['approved_at'] = time(); $hit++; }
	}
	if ( $hit ) { kwd_sc_save( $reqs ); kwd_starter_log( "approved: {$n} ({$hit} request(s)), countdown stopped" ); }
	return $hit;
}

function kwd_sc_pay_url( $r ) {
	$base = (string) kwd_starter_setting( 'pay_url' );
	if ( '' === $base ) { return ''; }
	return add_query_arg( 'demo', rawurlencode( '' !== $r['preview_url'] ? $r['preview_url'] : $r['id'] ), $base );
}
function kwd_sc_status( $r, $now = null ) {
	$now = $now ? $now : time();
	if ( ! empty( $r['refunded_at'] ) ) { return 'refunded'; }
	if ( ! empty( $r['approved_at'] ) ) { return 'approved'; }
	if ( ! empty( $r['refund_due'] ) ) { return 'refund due'; }
	if ( $now >= $r['expires_at'] ) { return 'expired (waiting for the next check)'; }
	return 'active';
}

/** One pass over every request. Returns lines describing what happened (also shown by "Run check now"). */
function kwd_sc_run( $now = null ) {
	$now   = $now ? (int) $now : time();
	$s     = kwd_starter_settings();
	$test  = ! empty( $s['test_mode'] ); $kill = ! empty( $s['kill_switch'] );
	$scale = $test ? max( 0.05, (float) $s['test_minutes_per_hour'] ) * 60 : 3600;   // real seconds per schedule hour
	$grace = max( 2 * $scale, 900 );
	$notes = array();
	kwd_sc_sync_site_request();
	$reqs = kwd_sc_requests(); $templates = kwd_sc_templates(); $changed = false;
	foreach ( $reqs as $id => $r ) {
		if ( ! empty( $r['approved_at'] ) || ! empty( $r['refunded_at'] ) ) { continue; }
		if ( $test ? ! empty( $r['test_expired'] ) : ! empty( $r['refund_due'] ) ) { continue; }
		$sent_key = $test ? 'sent_test' : 'sent';
		$sent     = isset( $r[ $sent_key ] ) && is_array( $r[ $sent_key ] ) ? $r[ $sent_key ] : array();
		$elapsed  = ( $now - $r['requested_at'] ) / $scale;
		$expired  = $test ? ( $elapsed >= KWD_SC_WINDOW_HOURS ) : ( $now >= $r['expires_at'] );
		$exp_eff  = $test ? $r['requested_at'] + KWD_SC_WINDOW_HOURS * $scale : $r['expires_at'];
		if ( ! $expired ) {
			if ( $kill ) { continue; }   // kill switch: no email at all
			foreach ( $templates as $t ) {
				$h = (int) $t['hours'];
				if ( $elapsed < $h || isset( $sent[ $h ] ) ) { continue; }
				if ( ( $now - ( $r['requested_at'] + $h * $scale ) ) > $grace ) { $sent[ $h ] = 'skipped (late)'; $changed = true; $notes[] = "{$id}: {$h}h email skipped, found too late"; continue; }
				$vars = array(
					'{{FIRST_NAME}}'  => '' !== $r['first_name'] ? $r['first_name'] : 'there',
					'{{PREVIEW_URL}}' => $r['preview_url'],
					'{{PAY_URL}}'     => kwd_sc_pay_url( $r ),
					'{{EXPIRES_ET}}'  => kwd_starter_human( $exp_eff ),
					'{{COUPON}}'      => (string) $s['coupon'],
				);
				$raw = $t['subject']. $t['preview_text']. $t['body_text'];
				$missing = array();
				foreach ( $vars as $k => $v ) { if ( '' === $v && false !== strpos( $raw, $k ) ) { $missing[] = trim( $k, '{}' ); } }
				if ( $missing ) { $notes[] = "{$id}: {$h}h email waiting, not set: ". implode( ', ', $missing ); continue; }
				$to = $test ? (string) $s['test_recipient'] : (string) $r['email'];
				if ( ! is_email( $to ) ) { $notes[] = "{$id}: {$h}h email waiting: ". ( $test ? 'no test recipient set' : 'no client email' ); continue; }
				$subject = ( $test ? "[TEST {$h}h] " : '' ). strtr( $t['subject'], $vars );
				$html    = '<div style="display:none;max-height:0;overflow:hidden">'. esc_html( strtr( $t['preview_text'], $vars ) ). '</div>'. kwd_sc_html_with_escaped_vars( $t['body_html'], $vars );
				$ok = wp_mail( $to, $subject, $html, array( 'Content-Type: text/html; charset=UTF-8' ) );
				$sent[ $h ] = $ok ? kwd_starter_iso( $now ). ( $test ? ' (test)' : '' ) : 'send failed';
				$changed = true;
				$notes[] = "{$id}: {$h}h email ". ( $ok ? 'sent' : 'FAILED' ). ( $test ? ' (test, to the test recipient)' : '' );
				kwd_starter_log( "{$id}: {$h}h email ". ( $ok ? 'sent' : 'FAILED' ). ' to '. $to. ( $test ? ' (test)' : '' ) );
			}
			$reqs[ $id ][ $sent_key ] = $sent;
			continue;
		}
		// 72 hours passed with no approval.
		$changed = true;
		if ( $test ) {
			$reqs[ $id ]['test_expired'] = $now;
			$notes[] = "{$id}: test clock expired (nothing flagged, blocklisted or emailed for real)";
			kwd_starter_log( "{$id}: TEST expiry reached" );
			if ( ! $kill && is_email( (string) $s['test_recipient'] ) ) {
				wp_mail( $s['test_recipient'], '[TEST] Refund due: starter preview expired', "TEST ONLY. This is what the refund-due alert looks like.\n\nClient: {$r['email']}\nSite: ". home_url( '/' ). "\nNothing was flagged or refunded." );
			}
			continue;
		}
		$reqs[ $id ]['refund_due'] = array( 'amount' => '99.00', 'flagged_at' => $now );
		$notes[] = "{$id}: EXPIRED with no approval: refund only if payment posted, to {$r['email']}";
		kwd_starter_log( "{$id}: EXPIRED, refund only if payment posted, to {$r['email']} (refund by hand in Square; nothing was refunded automatically)" );
		if ( function_exists( 'kwd_sb_add' ) && $r['email'] ) {
			kwd_sb_add( $r['email'], (string) wp_parse_url( home_url(), PHP_URL_HOST ), 'expired with no approval; refund only if payment posted', kwd_starter_iso( $now ) );
		}
		if ( ! $kill ) {
			$alert = is_email( (string) $s['alert_email'] ) ? $s['alert_email'] : get_option( 'admin_email' );
			wp_mail( $alert, 'Refund due: starter preview expired ('. home_url( '/' ). ')',
				"The 72 hours ran out with no approval.\n\nClient: {$r['email']}\nSite: ". home_url( '/' ). "\nRequested: ". kwd_starter_iso( $r['requested_at'] ). "\nExpired: ". kwd_starter_iso( $r['expires_at'] ). "\n\nIf a payment posted, refund it by hand in Square (WPForms > Payments), mark it refunded under Tools > KWD Starter > Requests, then delete this preview. Nothing was refunded automatically." );
		}
	}
	if ( $changed ) { kwd_sc_save( $reqs ); }
	return $notes;
}

/** Fill {{TOKENS}} in the HTML body with escaped values (URLs with esc_url) so a client's name cannot inject markup. */
function kwd_sc_html_with_escaped_vars( $html, $vars ) {
	$safe = array();
	foreach ( $vars as $k => $v ) {
		$safe[ $k ] = ( '{{PREVIEW_URL}}' === $k || '{{PAY_URL}}' === $k ) ? esc_url( $v ) : esc_html( $v );
	}
	return strtr( $html, $safe );
}
