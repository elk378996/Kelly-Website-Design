<?php
/** Admin page: Tools > KWD Starter. Every action: manage_options + nonce, sanitized input, escaped output. */
if ( ! defined( 'ABSPATH' ) ) { exit; }

add_action( 'admin_menu', function () {
	add_management_page( 'KWD Starter', 'KWD Starter', 'manage_options', 'kwd-starter', 'kwd_starter_render_page' );
} );
add_action( 'admin_notices', 'kwd_starter_admin_notices' );
foreach ( array( 'save_settings', 'save_site', 'block_add', 'block_remove', 'export', 'req_action', 'run', 'send_test', 'clear_log' ) as $kwd_a ) {
	add_action( 'admin_post_kwd_starter_'. $kwd_a, 'kwd_starter_do_'. $kwd_a );
}
unset( $kwd_a );

function kwd_starter_guard( $action ) {
	if ( ! current_user_can( 'manage_options' ) ) { wp_die( esc_html__( 'You do not have permission to do this.', 'kwd-starter' ), 403 ); }
	check_admin_referer( 'kwd_starter_'. $action );
}
function kwd_starter_back( $tab, $msg = '', $type = 'success' ) {
	if ( '' !== $msg ) { set_transient( 'kwd_starter_msg_'. get_current_user_id(), array( $type, $msg ), 120 ); }
	wp_safe_redirect( add_query_arg( array( 'page' => 'kwd-starter', 'tab' => $tab ), admin_url( 'tools.php' ) ) );
	exit;
}
function kwd_starter_form_open( $action, $tab ) {
	echo '<form method="post" action="'. esc_url( admin_url( 'admin-post.php' ) ). '">';
	echo '<input type="hidden" name="action" value="kwd_starter_'. esc_attr( $action ). '">';
	echo '<input type="hidden" name="tab" value="'. esc_attr( $tab ). '">';
	wp_nonce_field( 'kwd_starter_'. $action );
}
function kwd_starter_row( $label, $input_html, $help = '' ) {
	echo '<tr><th scope="row">'. esc_html( $label ). '</th><td>'. $input_html; // $input_html is built only from escaped pieces below
	if ( '' !== $help ) { echo '<p class="description">'. esc_html( $help ). '</p>'; }
	echo '</td></tr>';
}
function kwd_starter_in( $name, $value, $type = 'text', $extra = '' ) {
	return '<input type="'. esc_attr( $type ). '" class="regular-text" name="kwd['. esc_attr( $name ). ']" value="'. esc_attr( (string) $value ). '" '. $extra. '>';
}
function kwd_starter_cb( $name, $on ) {
	return '<label><input type="checkbox" name="kwd['. esc_attr( $name ). ']" value="1" '. checked( ! empty( $on ), true, false ). '> ON</label>';
}

function kwd_starter_admin_notices() {
	if ( ! current_user_can( 'manage_options' ) ) { return; }
	$due = 0;
	foreach ( kwd_sc_requests() as $r ) { if ( ! empty( $r['refund_due'] ) && empty( $r['refunded_at'] ) && empty( $r['approved_at'] ) ) { $due++; } }
	if ( $due ) {
		printf( '<div class="notice notice-error"><p><strong>%s</strong> %s <a href="%s">%s</a></p></div>',
			esc_html( sprintf( _n( 'Refund due: %d starter preview expired with no approval.', 'Refund due: %d starter previews expired with no approval.', $due, 'kwd-starter' ), $due ) ),
			esc_html__( 'Refund any request-time payment by hand in Square. Nothing is refunded automatically.', 'kwd-starter' ),
			esc_url( add_query_arg( array( 'page' => 'kwd-starter', 'tab' => 'requests' ), admin_url( 'tools.php' ) ) ), esc_html__( 'Open KWD Starter', 'kwd-starter' ) );
	}
}

// ------------------------------------------------------------------ actions
function kwd_starter_do_save_settings() {
	kwd_starter_guard( 'save_settings' );
	$raw = isset( $_POST['kwd'] ) && is_array( $_POST['kwd'] ) ? $_POST['kwd'] : array(); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput -- sanitized key by key in kwd_starter_save_settings()
	kwd_starter_save_settings( $raw, array( 'kill_switch', 'test_mode', 'test_recipient', 'test_minutes_per_hour', 'log_only', 'request_form_id', 'request_email_field_id', 'first_name_field_id', 'approve_form_id', 'approve_email_field_id', 'domain_input_field_id', 'domain_requested_field_id', 'domain_status_field_id', 'alert_email' ) );
	$allow = isset( $_POST['kwd_allowlist'] ) ? sanitize_textarea_field( wp_unslash( $_POST['kwd_allowlist'] ) ) : '';
	kwd_sb_set_allowlist_text( $allow );
	kwd_starter_log( 'settings saved by user '. get_current_user_id() );
	kwd_starter_back( 'settings', 'Settings saved.' );
}
function kwd_starter_do_save_site() {
	kwd_starter_guard( 'save_site' );
	$in  = isset( $_POST['kwd'] ) && is_array( $_POST['kwd'] ) ? wp_unslash( $_POST['kwd'] ) : array(); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput -- each key sanitized below
	$map = array();
	$paste = isset( $_POST['kwd_paste'] ) ? sanitize_textarea_field( wp_unslash( $_POST['kwd_paste'] ) ) : '';
	if ( '' !== trim( $paste ) && preg_match_all( '/kwd_starter_(requested_at|expires_at|terms_agreed_at|client_email|first_name)\s+"([^"\r\n]*)"/', $paste, $m, PREG_SET_ORDER ) ) {
		foreach ( $m as $x ) { $map[ $x[1] ] = $x[2]; }   // lines from the site's wpcli.sh
	}
	foreach ( array( 'requested_at', 'expires_at', 'terms_agreed_at', 'client_email', 'first_name' ) as $k ) {
		if ( ! isset( $map[ $k ] ) && isset( $in[ $k ] ) ) { $map[ $k ] = (string) $in[ $k ]; }
	}
	$err = '';
	foreach ( array( 'requested_at', 'expires_at' ) as $k ) {
		$v = isset( $map[ $k ] ) ? sanitize_text_field( $map[ $k ] ) : '';
		if ( '' !== $v && ! kwd_starter_parse_time( $v ) ) { $err = "$k is not a readable date (use e.g. 2026-11-18T21:55:00-05:00)."; }
		$map[ $k ] = $v;
	}
	if ( $err ) { kwd_starter_back( 'site', $err, 'error' ); }
	if ( ( '' === $map['requested_at'] ) !== ( '' === $map['expires_at'] ) ) { kwd_starter_back( 'site', 'Fill in both requested_at and expires_at, or leave both blank to clear this site\'s request.', 'error' ); }
	if ( '' !== $map['requested_at'] && kwd_starter_parse_time( $map['expires_at'] ) <= kwd_starter_parse_time( $map['requested_at'] ) ) { kwd_starter_back( 'site', 'expires_at must be after requested_at.', 'error' ); }
	update_option( 'kwd_starter_requested_at', $map['requested_at'], false );
	update_option( 'kwd_starter_expires_at', $map['expires_at'], false );
	update_option( 'kwd_starter_terms_agreed_at', isset( $map['terms_agreed_at'] ) ? sanitize_text_field( $map['terms_agreed_at'] ) : '', false );
	update_option( 'kwd_starter_client_email', isset( $map['client_email'] ) ? sanitize_email( $map['client_email'] ) : '', false );
	update_option( 'kwd_starter_first_name', isset( $map['first_name'] ) ? sanitize_text_field( $map['first_name'] ) : '', false );
	kwd_starter_save_settings( $in, array( 'pay_url', 'coupon' ) );
	if ( '' === $map['requested_at'] ) { $reqs = kwd_sc_requests(); unset( $reqs['site'] ); kwd_sc_save( $reqs ); } else { kwd_sc_sync_site_request(); }
	kwd_starter_log( 'this-site values saved by user '. get_current_user_id() );
	kwd_starter_back( 'site', 'This site\'s values saved.' );
}
function kwd_starter_do_block_add() {
	kwd_starter_guard( 'block_add' );
	$emails = isset( $_POST['kwd_emails'] ) ? sanitize_textarea_field( wp_unslash( $_POST['kwd_emails'] ) ) : '';
	$site   = isset( $_POST['kwd_preview_site'] ) ? sanitize_text_field( wp_unslash( $_POST['kwd_preview_site'] ) ) : '';
	$reason = isset( $_POST['kwd_reason'] ) ? sanitize_text_field( wp_unslash( $_POST['kwd_reason'] ) ) : '';
	$added = 0; $skipped = array();
	foreach ( preg_split( '/[\r\n,;]+/', $emails ) as $e ) {
		$e = trim( $e ); if ( '' === $e ) { continue; }
		$res = kwd_sb_add( $e, $site, '' !== $reason ? $reason : 'added by hand' );
		if ( true === $res ) { $added++; } else { $skipped[] = sanitize_text_field( $e ). ' ('. $res. ')'; }
	}
	$msg = "$added added.". ( $skipped ? ' Skipped: '. implode( ', ', $skipped ) : '' );
	kwd_starter_back( 'blocklist', $msg, $skipped && ! $added ? 'warning' : 'success' );
}
function kwd_starter_do_block_remove() {
	kwd_starter_guard( 'block_remove' );
	$e = isset( $_POST['kwd_email'] ) ? sanitize_email( wp_unslash( $_POST['kwd_email'] ) ) : '';
	kwd_starter_back( 'blocklist', kwd_sb_remove( $e ) ? 'Removed.' : 'That address was not on the list.' );
}
function kwd_starter_do_export() {
	if ( ! current_user_can( 'manage_options' ) ) { wp_die( esc_html__( 'You do not have permission to do this.', 'kwd-starter' ), 403 ); }
	check_admin_referer( 'kwd_starter_export' );
	nocache_headers();
	header( 'Content-Type: text/csv; charset=utf-8' );
	header( 'Content-Disposition: attachment; filename="blocklist.csv"' );
	echo kwd_sb_csv(); // phpcs:ignore WordPress.Security.EscapeOutput -- CSV download, not HTML
	exit;
}
function kwd_starter_do_req_action() {
	kwd_starter_guard( 'req_action' );
	$id   = isset( $_POST['kwd_id'] ) ? sanitize_text_field( wp_unslash( $_POST['kwd_id'] ) ) : '';
	$what = isset( $_POST['kwd_what'] ) ? sanitize_key( wp_unslash( $_POST['kwd_what'] ) ) : '';
	$reqs = kwd_sc_requests();
	if ( ! isset( $reqs[ $id ] ) ) { kwd_starter_back( 'requests', 'That request was not found.', 'error' ); }
	switch ( $what ) {
		case 'approved':   $reqs[ $id ]['approved_at'] = time(); $msg = 'Marked approved. The countdown stopped.'; break;
		case 'refunded':   $reqs[ $id ]['refunded_at'] = time(); $msg = 'Marked refunded.'; break;
		case 'reset_test': $reqs[ $id ]['sent_test'] = array(); $reqs[ $id ]['test_expired'] = 0; $msg = 'Test run reset.'; break;
		case 'preview_url':
			$reqs[ $id ]['preview_url'] = isset( $_POST['kwd_preview_url'] ) ? esc_url_raw( wp_unslash( $_POST['kwd_preview_url'] ) ) : ''; $msg = 'Preview link saved.'; break;
		case 'delete':
			unset( $reqs[ $id ] ); $msg = 'Request removed from this list.'; break;
		default: kwd_starter_back( 'requests', 'Unknown action.', 'error' );
	}
	kwd_sc_save( $reqs );
	kwd_starter_log( "request {$id}: {$what} by user ". get_current_user_id() );
	kwd_starter_back( 'requests', $msg );
}
function kwd_starter_do_run() {
	kwd_starter_guard( 'run' );
	$notes = kwd_sc_run();
	kwd_starter_back( 'requests', $notes ? 'Check done: '. implode( ' | ', array_map( 'sanitize_text_field', $notes ) ) : 'Check done: nothing to do right now.' );
}
function kwd_starter_do_send_test() {
	kwd_starter_guard( 'send_test' );
	$s = kwd_starter_settings(); $h = isset( $_POST['kwd_hours'] ) ? absint( $_POST['kwd_hours'] ) : 0;
	if ( ! empty( $s['kill_switch'] ) ) { kwd_starter_back( 'settings', 'The kill switch is ON, so nothing was sent. Turn it off to send a test email.', 'warning' ); }
	if ( ! is_email( (string) $s['test_recipient'] ) ) { kwd_starter_back( 'settings', 'Set a test recipient first.', 'error' ); }
	foreach ( kwd_sc_templates() as $t ) {
		if ( (int) $t['hours'] !== $h ) { continue; }
		$vars = array( '{{FIRST_NAME}}' => 'Sample', '{{PREVIEW_URL}}' => home_url( '/' ), '{{PAY_URL}}' => '' !== $s['pay_url'] ? $s['pay_url'] : home_url( '/approve/' ), '{{EXPIRES_ET}}' => kwd_starter_human( time() + 3 * HOUR_IN_SECONDS ), '{{COUPON}}' => '' !== $s['coupon'] ? $s['coupon'] : 'SAMPLECODE' );
		$ok = wp_mail( $s['test_recipient'], "[TEST {$h}h] ". strtr( $t['subject'], $vars ), kwd_sc_html_with_escaped_vars( $t['body_html'], $vars ), array( 'Content-Type: text/html; charset=UTF-8' ) );
		kwd_starter_back( 'settings', $ok ? "Sample {$h}-hour email sent to the test recipient." : 'The email could not be sent (check the site mail setup).', $ok ? 'success' : 'error' );
	}
	kwd_starter_back( 'settings', 'Unknown email.', 'error' );
}
function kwd_starter_do_clear_log() { kwd_starter_guard( 'clear_log' ); update_option( 'kwd_starter_log', array(), false ); kwd_starter_back( 'log', 'Log cleared.' ); }

// ------------------------------------------------------------------ page
function kwd_starter_render_page() {
	if ( ! current_user_can( 'manage_options' ) ) { wp_die( esc_html__( 'You do not have permission to view this page.', 'kwd-starter' ), 403 ); }
	$tabs = array( 'settings' => 'Settings', 'site' => 'This site', 'requests' => 'Requests', 'blocklist' => 'Blocklist', 'log' => 'Log and help' );
	$tab  = isset( $_GET['tab'] ) ? sanitize_key( wp_unslash( $_GET['tab'] ) ) : 'settings'; // phpcs:ignore WordPress.Security.NonceVerification -- read-only tab choice
	if ( ! isset( $tabs[ $tab ] ) ) { $tab = 'settings'; }
	$s = kwd_starter_settings();
	echo '<div class="wrap"><h1>KWD Starter <small style="font-size:12px;color:#646970">v'. esc_html( KWD_STARTER_VERSION ). '</small></h1>';
	$m = get_transient( 'kwd_starter_msg_'. get_current_user_id() );
	if ( is_array( $m ) ) { delete_transient( 'kwd_starter_msg_'. get_current_user_id() ); printf( '<div class="notice notice-%s is-dismissible"><p>%s</p></div>', esc_attr( in_array( $m[0], array( 'success', 'error', 'warning' ), true ) ? $m[0] : 'info' ), esc_html( $m[1] ) ); }
	if ( ! empty( $s['kill_switch'] ) ) { echo '<div class="notice notice-warning"><p><strong>Kill switch is ON:</strong> no emails are sent. Requests are still tracked and expiry is still flagged.</p></div>'; }
	if ( ! empty( $s['test_mode'] ) ) { echo '<div class="notice notice-info"><p><strong>Test mode is ON:</strong> emails go only to the test recipient, on a compressed clock (1 hour = '. esc_html( (string) $s['test_minutes_per_hour'] ). ' minute(s)). Nothing is flagged, blocklisted or alerted for real.</p></div>'; }
	echo '<h2 class="nav-tab-wrapper">';
	foreach ( $tabs as $k => $label ) { printf( '<a class="nav-tab%s" href="%s">%s</a>', $k === $tab ? ' nav-tab-active' : '', esc_url( add_query_arg( array( 'page' => 'kwd-starter', 'tab' => $k ), admin_url( 'tools.php' ) ) ), esc_html( $label ) ); }
	echo '</h2>';
	call_user_func( 'kwd_starter_tab_'. $tab, $s );
	echo '</div>';
}

function kwd_starter_tab_settings( $s ) {
	kwd_starter_form_open( 'save_settings', 'settings' );
	echo '<h2>Safety</h2><table class="form-table" role="presentation">';
	kwd_starter_row( 'Kill switch', kwd_starter_cb( 'kill_switch', $s['kill_switch'] ), 'ON (default): no email is sent, ever. Turn it off only when Edward has approved sending.' );
	kwd_starter_row( 'Test mode', kwd_starter_cb( 'test_mode', $s['test_mode'] ), 'ON (default): emails go only to the test recipient, with [TEST] in the subject, and nothing is flagged, blocklisted or alerted for real.' );
	kwd_starter_row( 'Test recipient', kwd_starter_in( 'test_recipient', $s['test_recipient'], 'email' ), 'Your own address, used in test mode.' );
	kwd_starter_row( 'Test clock: minutes per hour', kwd_starter_in( 'test_minutes_per_hour', $s['test_minutes_per_hour'], 'number', 'step="0.05" min="0.05" max="60"' ), 'In test mode 1 schedule hour = this many real minutes. 1 means the whole 72 hours runs in 72 minutes (emails at minutes 0, 24, 48, 60, 70). Checks run every 5 minutes, or use Run check now.' );
	kwd_starter_row( 'Alert email', kwd_starter_in( 'alert_email', $s['alert_email'], 'email' ), 'Where the refund-due email goes (live only, kill switch off). Blank = the site admin email.' );
	echo '</table><h2>Forms</h2><table class="form-table" role="presentation">';
	kwd_starter_row( 'Request form ID', kwd_starter_in( 'request_form_id', $s['request_form_id'], 'number', 'min="0"' ), 'WPForms ID of any request-time payment request form. 0 = this site does not take requests (a preview clone).' );
	kwd_starter_row( 'Request email field ID', kwd_starter_in( 'request_email_field_id', $s['request_email_field_id'], 'number', 'min="0"' ), 'Default 3 (Email on the request form).' );
	kwd_starter_row( 'First-name field ID', kwd_starter_in( 'first_name_field_id', $s['first_name_field_id'], 'number', 'min="0"' ), 'Default 1 (Your name). The first word is used as {{FIRST_NAME}}.' );
	kwd_starter_row( 'Approve form ID', kwd_starter_in( 'approve_form_id', $s['approve_form_id'], 'number', 'min="0"' ), 'WPForms ID of the Approve and Pay form. Submitting it stops that client\'s countdown.' );
	kwd_starter_row( 'Approve email field ID', kwd_starter_in( 'approve_email_field_id', $s['approve_email_field_id'], 'number', 'min="0"' ), 'Default 2 (Email on the Approve and Pay form).' );
	kwd_starter_row( 'Domain box field ID', kwd_starter_in( 'domain_input_field_id', $s['domain_input_field_id'], 'number', 'min="0"' ), 'Default 35: the box where the client types the domain. The live check (Available / Taken) attaches to it. 0 = no live check.' );
	kwd_starter_row( 'Hidden domain_requested field ID', kwd_starter_in( 'domain_requested_field_id', $s['domain_requested_field_id'], 'number', 'min="0"' ), 'Default 71. The script writes the cleaned domain here.' );
	kwd_starter_row( 'Hidden domain_status field ID', kwd_starter_in( 'domain_status_field_id', $s['domain_status_field_id'], 'number', 'min="0"' ), 'Default 72. The script writes available, taken or unknown here.' );
	echo '</table><h2>Blocklist</h2><table class="form-table" role="presentation">';
	kwd_starter_row( 'Log-only mode', kwd_starter_cb( 'log_only', $s['log_only'] ), 'ON (default): the blocklist only logs "would block" and refuses nothing. Exact email addresses only; never a whole domain.' );
	kwd_starter_row( 'Allowlist', '<textarea name="kwd_allowlist" rows="5" class="large-text code">'. esc_textarea( implode( "\n", kwd_sb_allow_list() ) ). '</textarea>', 'One email per line. An allowlisted address is never blocked, even if it is on the blocklist.' );
	echo '</table>';
	submit_button( 'Save settings' );
	echo '</form><hr><h2>Send a sample email</h2>';
	kwd_starter_form_open( 'send_test', 'settings' );
	echo '<p><select name="kwd_hours">';
	foreach ( kwd_sc_templates() as $t ) { printf( '<option value="%d">%s</option>', (int) $t['hours'], esc_html( (int) $t['hours']. ' hours: '. $t['title'] ) ); }
	echo '</select> ';
	submit_button( 'Send sample to the test recipient', 'secondary', 'submit', false );
	echo '</p><p class="description">Uses sample values. Refused while the kill switch is ON.</p></form>';
}

function kwd_starter_tab_site( $s ) {
	$rq = (string) get_option( 'kwd_starter_requested_at', '' ); $ex = (string) get_option( 'kwd_starter_expires_at', '' );
	echo '<p>Use this on a preview clone (or any site that carries one client\'s request). These are the values <code>wpcli.sh</code> would set; no WP-CLI needed. Dates are ISO with an offset, e.g. <code>2026-11-18T21:55:00-05:00</code>. Leave requested_at and expires_at both blank to clear.</p>';
	kwd_starter_form_open( 'save_site', 'site' );
	echo '<table class="form-table" role="presentation">';
	kwd_starter_row( 'requested_at', kwd_starter_in( 'requested_at', $rq ), 'kwd_starter_requested_at: when the request form was submitted. The 72 hours start here.' );
	kwd_starter_row( 'expires_at', kwd_starter_in( 'expires_at', $ex ), 'kwd_starter_expires_at: requested_at + 72 hours.' );
	kwd_starter_row( 'terms_agreed_at', kwd_starter_in( 'terms_agreed_at', get_option( 'kwd_starter_terms_agreed_at', '' ) ), 'kwd_starter_terms_agreed_at' );
	kwd_starter_row( 'Client email', kwd_starter_in( 'client_email', get_option( 'kwd_starter_client_email', '' ), 'email' ), 'kwd_starter_client_email' );
	kwd_starter_row( 'First name', kwd_starter_in( 'first_name', get_option( 'kwd_starter_first_name', '' ) ), 'kwd_starter_first_name' );
	kwd_starter_row( 'Pay link', kwd_starter_in( 'pay_url', $s['pay_url'], 'url' ), 'Full URL of the Approve and Pay page. ?demo=... is added for the form.' );
	kwd_starter_row( 'Coupon code', kwd_starter_in( 'coupon', $s['coupon'] ), '$50 off $598. Needed for the 60- and 70-hour emails.' );
	kwd_starter_row( 'Or paste wpcli.sh', '<textarea name="kwd_paste" rows="6" class="large-text code" placeholder="wp option update kwd_starter_requested_at &quot;2026-11-18T21:55:00-05:00&quot;"></textarea>', 'Paste the lines from this site\'s wpcli.sh (or plugin-settings.txt in the upload folder). If you paste, those lines win over the boxes above.' );
	echo '</table>';
	submit_button( 'Save this site\'s values' );
	echo '</form>';
	$r = kwd_sc_requests();
	if ( isset( $r['site'] ) ) { echo '<p>This site\'s request: <strong>'. esc_html( kwd_sc_status( $r['site'] ) ). '</strong>, expires '. esc_html( kwd_starter_human( $r['site']['expires_at'] ) ). '.</p>'; }
}

function kwd_starter_tab_requests( $s ) {
	$reqs = kwd_sc_requests(); uasort( $reqs, function ( $a, $b ) { return $b['requested_at'] <=> $a['requested_at']; } );
	kwd_starter_form_open( 'run', 'requests' );
	echo '<p>';
	submit_button( 'Run check now', 'secondary', 'submit', false );
	echo ' <span class="description">The check also runs every 5 minutes.</span></p></form>';
	if ( ! $reqs ) { echo '<p>No requests yet. Requests appear when the request form (Settings > Request form ID) is submitted, or from the This site tab.</p>'; return; }
	echo '<table class="widefat striped"><thead><tr><th>Client</th><th>requested_at</th><th>expires_at</th><th>Status</th><th>Emails sent</th><th>Preview link</th><th>Actions</th></tr></thead><tbody>';
	foreach ( $reqs as $id => $r ) {
		$status = kwd_sc_status( $r ); $due = ( 'refund due' === $status );
		$sent = array(); foreach ( (array) $r['sent'] as $h => $v ) { $sent[] = (int) $h. 'h: '. $v; }
		$tsent = array(); foreach ( (array) $r['sent_test'] as $h => $v ) { $tsent[] = (int) $h. 'h: '. $v; }
		echo '<tr'. ( $due ? ' style="background:#fcf0f1"' : '' ). '><td>'. esc_html( $r['email'] ). '<br><small>'. esc_html( $r['first_name']. ' '. ( 'site' === $r['source'] ? '(this site)' : '' ) ). '</small></td>';
		echo '<td>'. esc_html( kwd_starter_short( $r['requested_at'] ) ). '<br><small>'. esc_html( kwd_starter_iso( $r['requested_at'] ) ). '</small></td>';
		echo '<td>'. esc_html( kwd_starter_short( $r['expires_at'] ) ). '<br><small>'. esc_html( kwd_starter_iso( $r['expires_at'] ) ). '</small></td>';
		echo '<td>'. ( $due ? '<strong style="color:#d63638">EXPIRED: refund only if payment posted</strong>' : esc_html( ucfirst( $status ) ) ). ( ! empty( $r['test_expired'] ) ? '<br><small>test clock expired</small>' : '' ). '</td>';
		echo '<td>'. ( $sent ? esc_html( implode( '; ', $sent ) ) : '&ndash;' ). ( $tsent ? '<br><small>test: '. esc_html( implode( '; ', $tsent ) ). '</small>' : '' ). '</td>';
		echo '<td>';
		if ( 'site' === $r['source'] ) { echo esc_html( $r['preview_url'] ); } else {
			kwd_starter_form_open( 'req_action', 'requests' );
			echo '<input type="hidden" name="kwd_id" value="'. esc_attr( $id ). '"><input type="hidden" name="kwd_what" value="preview_url"><input type="url" name="kwd_preview_url" value="'. esc_attr( $r['preview_url'] ). '" placeholder="https://..." style="width:200px"> <button class="button button-small">Save</button></form>';
		}
		echo '</td><td>';
		foreach ( array( 'approved' => 'Mark approved', 'refunded' => 'Mark refunded', 'reset_test' => 'Reset test run', 'delete' => 'Remove' ) as $what => $label ) {
			if ( 'refunded' === $what && ! $due ) { continue; }
			kwd_starter_form_open( 'req_action', 'requests' );
			echo '<input type="hidden" name="kwd_id" value="'. esc_attr( $id ). '"><input type="hidden" name="kwd_what" value="'. esc_attr( $what ). '"><button class="button button-small" style="margin:1px">'. esc_html( $label ). '</button></form>';
		}
		echo '</td></tr>';
	}
	echo '</tbody></table><p class="description">Refund due means 72 hours passed with no approval. Refund any request-time payment by hand in Square, then click Mark refunded. Nothing is refunded automatically.</p>';
}

function kwd_starter_tab_blocklist( $s ) {
	$list = kwd_sb_list();
	echo '<p>Exact email addresses only, never a whole domain. Matching ignores case, spaces, and (for Gmail) dots and +tags. Mode: <strong>'. ( ! empty( $s['log_only'] ) ? 'log only (nothing is refused)' : 'enforcing' ). '</strong>. Change it under Settings.</p>';
	kwd_starter_form_open( 'block_add', 'blocklist' );
	echo '<table class="form-table" role="presentation">';
	kwd_starter_row( 'Emails to add', '<textarea name="kwd_emails" rows="4" class="large-text code" placeholder="one@example.com"></textarea>', 'One per line.' );
	kwd_starter_row( 'preview_site', '<input type="text" class="regular-text" name="kwd_preview_site">', 'Optional: the preview site name.' );
	kwd_starter_row( 'reason', '<input type="text" class="regular-text" name="kwd_reason" placeholder="added by hand">' );
	echo '</table>';
	submit_button( 'Add to blocklist' );
	echo '</form><h2>'. esc_html( count( $list ) ). ' blocked</h2>';
	echo '<p><a class="button" href="'. esc_url( wp_nonce_url( admin_url( 'admin-post.php?action=kwd_starter_export' ), 'kwd_starter_export' ) ). '">Export CSV (email, preview_site, added_et, reason)</a></p>';
	if ( ! $list ) { echo '<p>The blocklist is empty.</p>'; return; }
	echo '<table class="widefat striped"><thead><tr><th>email</th><th>preview_site</th><th>added_et</th><th>reason</th><th></th></tr></thead><tbody>';
	foreach ( $list as $row ) {
		echo '<tr><td>'. esc_html( $row['email'] ). '</td><td>'. esc_html( $row['preview_site'] ). '</td><td>'. esc_html( $row['added_et'] ). '</td><td>'. esc_html( $row['reason'] ). '</td><td>';
		kwd_starter_form_open( 'block_remove', 'blocklist' );
		echo '<input type="hidden" name="kwd_email" value="'. esc_attr( $row['email'] ). '"><button class="button button-small">Remove</button></form></td></tr>';
	}
	echo '</tbody></table>';
}

function kwd_starter_tab_log( $s ) {
	$log = get_option( 'kwd_starter_log', array() ); $log = is_array( $log ) ? array_reverse( $log ) : array();
	echo '<h2>Log (latest 200)</h2>';
	if ( $log ) { echo '<pre style="max-height:360px;overflow:auto;background:#fff;border:1px solid #c3c4c7;padding:8px">'. esc_html( implode( "\n", $log ) ). '</pre>'; } else { echo '<p>Nothing logged yet.</p>'; }
	kwd_starter_form_open( 'clear_log', 'log' ); submit_button( 'Clear log', 'secondary', 'submit', false ); echo '</form>';
	echo '<h2>How it works</h2><ul style="list-style:disc;margin-left:20px"><li>Emails (0, 24, 48, 60 and 70 hours) and the refund-due flag follow the 72-hour clock that starts when the request is submitted.</li><li>Nothing is ever refunded automatically and Square is never called.</li><li>Defaults: kill switch ON, test mode ON, blocklist log-only ON.</li><li>WP-CLI still works if available: <code>wp kwd-starter block add|remove|list</code>, <code>wp kwd-starter allow add|remove|list</code>.</li></ul>';
}
