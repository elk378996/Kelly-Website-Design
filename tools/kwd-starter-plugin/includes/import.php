<?php
/**
 * Bundle import: Tools > KWD Starter Import.
 *
 * An admin uploads ONE ZIP (made by build_site.py --bundle-zip) for one client. Flow:
 *   1. Upload  -> the ZIP is unpacked into uploads/kwd-build/stage-xxxx and checked. NOTHING on the site is changed (this is the dry run);
 *                 the page shows exactly what Apply would do.
 *   2. Apply   -> batched AJAX steps (backup, images in chunks of 5, pages in chunks of 3, menu, options, finish). Each step is short
 *                 (limit on the host is 120 s), progress is saved after every step and an interrupted apply can be resumed.
 *   3. Restore -> puts the old page content, Rank Math values, menu and options back (pages the import created go to the Trash).
 * Every action: manage_options + nonce. No secrets are read, stored or printed here.
 * Plugin 0.2.6 writes logo / favicon (as in 0.2.5) and also merges the YOOtheme style id, Less
 * variable values and custom Less (kwd-starter-base + look) into theme_mod 'config'. Style colors
 * and fonts in the Style editor come from those values; they are not pasted by hand.
 * A missing or invalid theme_mod config is left untouched (never replaced with a partial config).
 * The previous theme config is stored in the import backup, in an option kwd_imp_config_backup_<timestamp>,
 * and is restored with Restore. Compiling CSS is still a manual Customizer step (see the report):
 * YOOtheme 5.0.x compiles Less in the browser and POSTs CSS; there is no server-side recompile.
 */
if ( ! defined( 'ABSPATH' ) ) { exit; }

const KWD_IMP_UNSET = '__kwd_imp_unset__';
const KWD_IMP_IMG_CHUNK = 5;
const KWD_IMP_PAGE_CHUNK = 3;
const KWD_IMP_MAX_FILES = 300;
const KWD_IMP_MAX_BYTES = 400 * 1024 * 1024;
const KWD_IMP_LESS_BEGIN = '/* Begin KWD Starter custom Less */';
const KWD_IMP_LESS_END   = '/* End KWD Starter custom Less */';

add_action( 'admin_menu', function () {
	add_management_page( 'KWD Starter Import', 'KWD Starter Import', 'manage_options', 'kwd-starter-import', 'kwd_imp_render_page' );
} );
add_action( 'admin_post_kwd_imp_upload', 'kwd_imp_do_upload' );
add_action( 'admin_post_kwd_imp_discard', 'kwd_imp_do_discard' );
add_action( 'admin_post_kwd_imp_restore', 'kwd_imp_do_restore' );
add_action( 'wp_ajax_kwd_imp_step', 'kwd_imp_ajax' );

/* ------------------------------------------------------------------ small helpers */
function kwd_imp_dir() { $u = wp_upload_dir(); return trailingslashit( $u['basedir'] ). 'kwd-build'; }
function kwd_imp_prepare_dir( $dir ) {
	wp_mkdir_p( $dir );
	$base = kwd_imp_dir();
	if ( ! file_exists( $base. '/index.php' ) ) { file_put_contents( $base. '/index.php', "<?php\n// Silence is golden.\n" ); }
	if ( ! file_exists( $base. '/.htaccess' ) ) { file_put_contents( $base. '/.htaccess', "Require all denied\n<IfModule !mod_authz_core.c>\nOrder allow,deny\nDeny from all\n</IfModule>\n" ); }
}
function kwd_imp_rrmdir( $dir ) {
	if ( ! is_dir( $dir ) || 0 !== strpos( realpath( $dir ), realpath( kwd_imp_dir() ) ) ) { return; } // only ever inside uploads/kwd-build
	foreach ( scandir( $dir ) as $f ) {
		if ( '.' === $f || '..' === $f ) { continue; }
		$p = $dir. '/'. $f; is_dir( $p ) && ! is_link( $p ) ? kwd_imp_rrmdir( $p ) : @unlink( $p );
	}
	@rmdir( $dir );
}
function kwd_imp_guard() {
	if ( ! current_user_can( 'manage_options' ) ) { wp_die( esc_html__( 'You do not have permission to do this.', 'kwd-starter' ), 403 ); }
}
function kwd_imp_back( $msg = '', $type = 'success' ) {
	if ( '' !== $msg ) { set_transient( 'kwd_starter_msg_'. get_current_user_id(), array( $type, $msg ), 120 ); }
	wp_safe_redirect( add_query_arg( array( 'page' => 'kwd-starter-import' ), admin_url( 'tools.php' ) ) );
	exit;
}
function kwd_imp_blocked_host() {
	$h = strtolower( (string) wp_parse_url( home_url(), PHP_URL_HOST ) );
	$blocked = apply_filters( 'kwd_starter_import_blocked_hosts', array( 'kellywebsitedesign.com', 'www.kellywebsitedesign.com', 'jetgreentree.com', 'www.jetgreentree.com' ) );
	return in_array( $h, $blocked, true );
}
function kwd_imp_job() { $j = get_option( 'kwd_starter_import_job', array() ); return is_array( $j ) ? $j : array(); }
function kwd_imp_save_job( $j ) { update_option( 'kwd_starter_import_job', $j, false ); }
function kwd_imp_backups() { $b = get_option( 'kwd_starter_import_backups', array() ); return is_array( $b ) ? $b : array(); }
function kwd_imp_bk_get( $id ) { $b = kwd_imp_backups(); return isset( $b[ $id ] ) ? $b[ $id ] : null; }
function kwd_imp_bk_set( $rec ) {
	$b = kwd_imp_backups(); $b[ $rec['id'] ] = $rec;
	while ( count( $b ) > 3 ) { reset( $b ); unset( $b[ key( $b ) ] ); } // keep the 3 newest
	update_option( 'kwd_starter_import_backups', $b, false );
}
/** Option names the import may write. Nothing else. */
function kwd_imp_option_names() {
	return array( 'blogname', 'blogdescription', 'kwd_starter_requested_at', 'kwd_starter_expires_at', 'kwd_starter_terms_agreed_at', 'kwd_starter_client_email', 'kwd_starter_first_name', 'show_on_front', 'page_on_front' );
}
function kwd_imp_bytes( $n ) { return $n >= 1048576 ? round( $n / 1048576, 1 ). ' MB' : round( $n / 1024 ). ' KB'; }
function kwd_imp_yootheme_version() {
	foreach ( array( 'yootheme', 'yootheme-pro' ) as $t ) {
		$th = wp_get_theme( $t );
		if ( $th->exists() ) { return (string) $th->get( 'Version' ); }
	}
	$cur = wp_get_theme();
	return $cur->parent() ? (string) $cur->parent()->get( 'Version' ) : '';
}
/** Why a WPForms form may NOT be used as a client's contact form ('' = fine). Structure first (page breaks, payments, entry preview), then this site's own request/approve form ids and well-known KWD titles. */
function kwd_imp_form_problem( $id, $title, $content ) {
	$why = array();
	$cfg = json_decode( (string) $content, true );
	if ( is_array( $cfg ) ) {
		foreach ( (array) ( isset( $cfg['fields'] ) ? $cfg['fields'] : array() ) as $f ) {
			$t = isset( $f['type'] ) ? (string) $f['type'] : '';
			if ( 'pagebreak' === $t ) { $why['pagebreak'] = 'has page breaks (multi-step form)'; }
			if ( 'entry-preview' === $t ) { $why['preview'] = 'has an entry preview'; }
			if ( 0 === strpos( $t, 'payment-' ) || in_array( $t, array( 'square', 'stripe-credit-card', 'paypal-commerce', 'authorize_net', 'credit-card' ), true ) ) { $why['pay'] = 'takes payments'; }
		}
		if ( ! empty( $cfg['payments'] ) ) { foreach ( (array) $cfg['payments'] as $p ) { if ( ! empty( $p['enable'] ) || ! empty( $p['enable_one_time'] ) ) { $why['pay'] = 'takes payments'; } } }
	}
	$s = function_exists( 'kwd_starter_settings' ) ? kwd_starter_settings() : array();
	foreach ( array( 'request_form_id' => 'is this site\'s Request a Website form', 'approve_form_id' => 'is this site\'s Approve and Pay form' ) as $k => $msg ) {
		if ( ! empty( $s[ $k ] ) && (int) $s[ $k ] === (int) $id ) { $why[ $k ] = $msg; }
	}
	if ( preg_match( '~request a website|approve and pay|how did we do|questionnaire~i', (string) $title ) ) { $why['title'] = 'is one of the KWD intake forms'; }
	return implode( '; ', $why );
}
/** Published WPForms forms: id => array( title, problem ). */
function kwd_imp_forms() {
	$out = array();
	$q = get_posts( array( 'post_type' => 'wpforms', 'post_status' => 'publish', 'numberposts' => 50, 'orderby' => 'ID', 'order' => 'ASC' ) );
	foreach ( $q as $p ) { $out[ (int) $p->ID ] = array( 'title' => $p->post_title, 'problem' => kwd_imp_form_problem( $p->ID, $p->post_title, $p->post_content ) ); }
	return $out;
}
/** The form to preselect: the only usable form titled "Contact" (0 = none, the person chooses). */
function kwd_imp_default_form( $forms ) {
	$hit = array();
	foreach ( $forms as $id => $f ) { if ( '' === $f['problem'] && 'contact' === strtolower( trim( $f['title'] ) ) ) { $hit[] = (int) $id; } }
	return 1 === count( $hit ) ? $hit[0] : 0;
}
/** WPForms shortcode in a layout: [wpforms id="135"], quotes plain (decoded layout) or JSON-escaped (raw file / encoded content).
 *  The legacy placeholder id that bundles built before Nov 20 2026 carried is matched too, so old ZIPs still import. */
const KWD_IMP_FORM_RE = '~\\[wpforms\\s+id=(\\\\?["\'])(\\d+|CONTACT_FORM_ID)\\1~';
/** The form ID the bundle asks for: manifest contact_form.form_id, else the first numeric id in a page layout's wpforms shortcode (0 = none). */
function kwd_imp_bundle_form_id( $m, $stage = '' ) {
	$cf = isset( $m['contact_form'] ) && is_array( $m['contact_form'] ) ? $m['contact_form'] : array();
	if ( ! empty( $cf['form_id'] ) ) { return absint( $cf['form_id'] ); }
	if ( $stage ) {
		foreach ( (array) ( isset( $m['pages'] ) ? $m['pages'] : array() ) as $p ) {
			$f = $stage. '/'. ( isset( $p['layout'] ) ? $p['layout'] : '' );
			if ( is_readable( $f ) && preg_match( KWD_IMP_FORM_RE, (string) file_get_contents( $f ), $mm ) && ctype_digit( $mm[2] ) ) { return (int) $mm[2]; }
		}
	}
	return 0;
}
/** The form to preselect on the import page: the bundle's form when it is a usable form on this site, else the single usable "Contact" form. */
function kwd_imp_preselect_form( $forms, $m, $stage ) {
	$want = kwd_imp_bundle_form_id( $m, $stage );
	if ( $want && isset( $forms[ $want ] ) && '' === $forms[ $want ]['problem'] ) { return $want; }
	return kwd_imp_default_form( $forms );
}
/** Point every wpforms shortcode in a layout at form $fid (whatever id or placeholder it had). Returns the changed value. */
function kwd_imp_set_form_id( $v, $fid ) {
	if ( is_array( $v ) ) { foreach ( $v as $k => $x ) { $v[ $k ] = kwd_imp_set_form_id( $x, $fid ); } return $v; }
	if ( is_string( $v ) && false !== strpos( $v, '[wpforms' ) ) { $v = preg_replace( KWD_IMP_FORM_RE, '[wpforms id=${1}'. (int) $fid. '${1}', $v ); }
	return $v;
}

/* ------------------------------------------------------------------ staging (the dry run) */
function kwd_imp_extract( $zip_file, $stage ) {
	if ( class_exists( 'ZipArchive' ) ) {
		$z = new ZipArchive();
		if ( true !== $z->open( $zip_file ) ) { return new WP_Error( 'zip', 'That file is not a readable ZIP.' ); }
		if ( $z->numFiles > KWD_IMP_MAX_FILES ) { $z->close(); return new WP_Error( 'zip', 'The ZIP has too many files (max '. KWD_IMP_MAX_FILES. ').' ); }
		$total = 0;
		for ( $i = 0; $i < $z->numFiles; $i++ ) { $st = $z->statIndex( $i ); $total += (int) $st['size']; }
		if ( $total > KWD_IMP_MAX_BYTES ) { $z->close(); return new WP_Error( 'zip', 'The ZIP is too big when unpacked (max '. kwd_imp_bytes( KWD_IMP_MAX_BYTES ). ').' ); }
		for ( $i = 0; $i < $z->numFiles; $i++ ) {
			$name = $z->getNameIndex( $i );
			if ( '/' === substr( $name, -1 ) ) { continue; }
			if ( false !== strpos( $name, '..' ) || '/' === $name[0] || false !== strpos( $name, '\\' ) || 0 !== validate_file( $name ) ) { $z->close(); return new WP_Error( 'zip', 'Unsafe path in the ZIP: '. $name ); }
			if ( 0 === strpos( $name, '__MACOSX/' ) || '.DS_Store' === basename( $name ) ) { continue; }
			$less_ok = (bool) preg_match( '~^style/[A-Za-z0-9._-]+\.less$~i', $name );
			if ( ! $less_ok && ! preg_match( '~\.(json|jpe?g|png|webp|gif|md|txt|csv|svg)$~i', $name ) ) { $z->close(); return new WP_Error( 'zip', 'File type not allowed in a bundle: '. $name ); }
			$dest = $stage. '/'. $name; wp_mkdir_p( dirname( $dest ) );
			$in = $z->getStream( $name ); if ( ! $in ) { $z->close(); return new WP_Error( 'zip', 'Could not read '. $name ); }
			$out = fopen( $dest, 'wb' ); stream_copy_to_stream( $in, $out ); fclose( $out ); fclose( $in );
		}
		$z->close();
		return true;
	}
	require_once ABSPATH. 'wp-admin/includes/file.php';
	WP_Filesystem();
	$r = unzip_file( $zip_file, $stage );
	if ( is_wp_error( $r ) ) { return $r; }
	return true;
}
/** Returns array( manifest|null, errors[], warnings[] ). */
function kwd_imp_validate( $stage ) {
	$err = array(); $warn = array();
	$mf = $stage. '/manifest.json';
	if ( ! is_readable( $mf ) ) { return array( null, array( 'manifest.json is missing: this is not a KWD starter bundle.' ), array() ); }
	$m = json_decode( (string) file_get_contents( $mf ), true );
	if ( ! is_array( $m ) || ( isset( $m['kind'] ) ? $m['kind'] : '' ) !== 'kwd-starter-bundle' || (int) ( isset( $m['format'] ) ? $m['format'] : 0 ) !== 1 ) {
		return array( null, array( 'manifest.json is not a kwd-starter-bundle, format 1.' ), array() );
	}
	if ( empty( $m['pages'] ) || ! is_array( $m['pages'] ) || count( $m['pages'] ) > 12 ) { $err[] = 'The bundle needs 1 to 12 pages.'; }
	$keys = array(); $fronts = 0;
	foreach ( (array) ( isset( $m['pages'] ) ? $m['pages'] : array() ) as $i => $p ) {
		$k = isset( $p['key'] ) ? (string) $p['key'] : '';
		if ( ! preg_match( '~^[a-z0-9-]{1,30}$~', $k ) || isset( $keys[ $k ] ) ) { $err[] = "Page #$i has a bad or duplicate key."; continue; }
		$keys[ $k ] = 1;
		$slug = isset( $p['slug'] ) ? (string) $p['slug'] : '';
		if ( '/' !== $slug && ! preg_match( '~^[a-z0-9-]{1,60}$~', $slug ) ) { $err[] = "Page '$k': bad slug."; }
		if ( '/' === $slug || ! empty( $p['front'] ) ) { $fronts++; }
		$lp = isset( $p['layout'] ) ? (string) $p['layout'] : '';
		if ( ! preg_match( '~^layouts/[A-Za-z0-9._-]+\.json$~', $lp ) || ! is_readable( $stage. '/'. $lp ) ) { $err[] = "Page '$k': layout file '$lp' is missing."; continue; }
		$raw = (string) file_get_contents( $stage. '/'. $lp );
		$j = json_decode( $raw, true );
		if ( ! is_array( $j ) || ( isset( $j['type'] ) ? $j['type'] : '' ) !== 'layout' || empty( $j['children'] ) || ! is_array( $j['children'] ) ) { $err[] = "Page '$k': $lp is not a YOOtheme layout."; continue; }
		if ( preg_match( '~<\s*script|javascript:|\bon(error|load|click)\s*=~i', $raw ) ) { $err[] = "Page '$k': the layout contains script-like code. Refused."; }
		if ( empty( $p['title'] ) || ! is_string( $p['title'] ) ) { $err[] = "Page '$k' has no title."; }
	}
	if ( 1 !== $fronts ) { $warn[] = "The bundle has $fronts front pages (expected exactly 1); the front page setting will be left alone."; }
	foreach ( (array) ( isset( $m['images'] ) ? $m['images'] : array() ) as $im ) {
		$f = isset( $im['file'] ) ? (string) $im['file'] : '';
		$role = isset( $im['role'] ) ? (string) $im['role'] : '';
		$svg_ok = (bool) preg_match( '~\.svg$~i', $f ) && in_array( $role, array( 'favicon_svg' ), true );
		if ( $svg_ok ) {
			if ( ! preg_match( '~^images/[A-Za-z0-9._-]+\.svg$~i', $f ) ) { $err[] = "Bad image entry '$f'."; continue; }
		} elseif ( ! preg_match( '~^images/[A-Za-z0-9._-]+\.(jpe?g|png|webp|gif)$~i', $f ) ) { $err[] = "Bad image entry '$f'."; continue; }
		if ( ! is_readable( $stage. '/'. $f ) ) { $warn[] = "Image not in the ZIP: $f (that spot stays empty until the photo is added in Media)."; }
	}
	if ( ! empty( $m['sha256'] ) && is_array( $m['sha256'] ) ) {
		foreach ( $m['sha256'] as $f => $h ) {
			if ( ! is_string( $f ) || 0 !== validate_file( $f ) || ! is_readable( $stage. '/'. $f ) ) { continue; }
			if ( hash_file( 'sha256', $stage. '/'. $f ) !== $h ) { $err[] = "Checksum mismatch: $f (the ZIP is damaged or was edited)."; }
		}
	}
	$ts = isset( $m['this_site'] ) && is_array( $m['this_site'] ) ? $m['this_site'] : array();
	foreach ( array( 'requested_at', 'expires_at' ) as $k ) {
		if ( ! empty( $ts[ $k ] ) && ! kwd_starter_parse_time( $ts[ $k ] ) ) { $err[] = "this_site.$k is not a readable date."; }
	}
	if ( ! empty( $ts['requested_at'] ) && ! empty( $ts['expires_at'] ) && kwd_starter_parse_time( $ts['expires_at'] ) <= kwd_starter_parse_time( $ts['requested_at'] ) ) { $err[] = 'this_site.expires_at must be after requested_at.'; }
	return array( $m, $err, $warn );
}
/** Existing page a bundle page will overwrite (0 = will be created). */
function kwd_imp_find_target( $p ) {
	$slug = isset( $p['slug'] ) ? $p['slug'] : '';
	$front = ( '/' === $slug || ! empty( $p['front'] ) );
	$id = 0;
	if ( $front ) {
		$fid = (int) get_option( 'page_on_front' );
		if ( $fid && 'page' === get_post_type( $fid ) ) { $id = $fid; }
		if ( ! $id ) { $q = get_page_by_path( 'home' ); $id = $q ? (int) $q->ID : 0; }
	} else {
		$q = get_page_by_path( $slug ); $id = $q ? (int) $q->ID : 0;
	}
	if ( $id && in_array( get_post_status( $id ), array( 'trash', 'auto-draft', false ), true ) ) { $id = 0; }
	return $id;
}
function kwd_imp_plan( $m, $stage ) {
	$plan = array( 'pages' => array(), 'images' => array(), 'options' => array(), 'notes' => array() );
	foreach ( $m['pages'] as $p ) {
		$id = kwd_imp_find_target( $p );
		$plan['pages'][] = array( 'key' => $p['key'], 'title' => $p['title'], 'slug' => $p['slug'], 'action' => $id ? 'REPLACE content of #'. $id. ' "'. get_the_title( $id ). '"' : 'CREATE new page',
			'seo' => ! empty( $p['seo'] ), 'layout_kb' => round( filesize( $stage. '/'. $p['layout'] ) / 1024 ) );
	}
	foreach ( (array) ( isset( $m['images'] ) ? $m['images'] : array() ) as $im ) {
		$ok = is_readable( $stage. '/'. $im['file'] );
		$plan['images'][] = array( 'file' => $im['file'], 'alt' => isset( $im['alt'] ) ? $im['alt'] : '', 'in_zip' => $ok, 'kb' => $ok ? round( filesize( $stage. '/'. $im['file'] ) / 1024 ) : 0, 'uses' => isset( $im['path_in_layouts'] ) ? $im['path_in_layouts'] : '(not placed in a layout)' );
	}
	$ts = isset( $m['this_site'] ) && is_array( $m['this_site'] ) ? $m['this_site'] : array();
	$want = array( 'blogname' => isset( $m['site']['title'] ) ? $m['site']['title'] : '', 'blogdescription' => isset( $m['site']['tagline'] ) ? $m['site']['tagline'] : '' );
	foreach ( array( 'requested_at', 'expires_at', 'terms_agreed_at', 'client_email', 'first_name' ) as $k ) { if ( isset( $ts[ $k ] ) && '' !== $ts[ $k ] ) { $want[ 'kwd_starter_'. $k ] = $ts[ $k ]; } }
	foreach ( $want as $k => $v ) { if ( '' !== (string) $v ) { $plan['options'][ $k ] = array( (string) get_option( $k, '' ), (string) $v ); } }
	$tv = isset( $m['yootheme_layout_version'] ) ? (string) $m['yootheme_layout_version'] : ''; $iv = kwd_imp_yootheme_version();
	if ( '' === $iv ) { $plan['notes'][] = 'YOOtheme theme not detected on this site. Layouts would be written with version '. $tv. ' but will not render without YOOtheme Pro.'; }
	elseif ( $tv && version_compare( $tv, $iv, '>' ) ) { $plan['notes'][] = "Layouts were built for YOOtheme $tv, this site has $iv. The layout version stamp will be set to $iv."; }
	else { $plan['notes'][] = "YOOtheme on this site: $iv (layouts built for $tv)."; }
	if ( ! empty( $m['yootheme_logo'] ) || ( ! empty( $m['images'] ) && array_filter( (array) $m['images'], function ( $im ) { return ! empty( $im['role'] ) && in_array( $im['role'], array( 'logo', 'logo_inverse', 'favicon', 'touchicon' ), true ); } ) ) ) {
		$plan['notes'][] = 'Apply will set YOOtheme Layout > Site (Logo Image, Inverse Logo, Logo Text) and Settings > Favicon (favicon PNG, touch icon) when those files are in the ZIP.';
	}
	if ( ! empty( $m['yootheme_style'] ) || ! empty( $m['style_values'] ) || ! empty( $m['custom_less'] ) || is_readable( $stage. '/style/kwd-starter-base.less' ) ) {
		$sid = '';
		if ( isset( $m['yootheme_style'] ) && is_array( $m['yootheme_style'] ) ) { $sid = isset( $m['yootheme_style']['id'] ) ? (string) $m['yootheme_style']['id'] : ''; }
		elseif ( is_string( $m['yootheme_style'] ?? '' ) ) { $sid = (string) $m['yootheme_style']; }
		$plan['notes'][] = 'Apply will merge YOOtheme style'. ( $sid ? ' "'. $sid. '"' : '' ). ', Less variable values and custom Less (Settings > CSS) into theme_mod config. The front-end CSS will not change until you open the YOOtheme Customizer and click Recompile style (or Save) once.';
	}
	if ( get_option( 'blog_public' ) ) { $plan['notes'][] = 'WARNING: Settings > Reading > "Discourage search engines" is OFF. A preview clone must be noindex. The import does not change this.'; }
	if ( ! function_exists( 'wpforms' ) ) { $plan['notes'][] = 'WPForms is not active on this site: the contact form will not show.'; }
	if ( ! defined( 'RANK_MATH_VERSION' ) ) { $plan['notes'][] = 'Rank Math is not active: the SEO fields are stored as post meta and show up when Rank Math is active.'; }
	$plan['notes'][] = 'Per request limits: '. ini_get( 'max_execution_time' ). ' s execution, memory '. ini_get( 'memory_limit' ). '. Apply runs in short steps.';
	return $plan;
}
function kwd_imp_do_upload() {
	kwd_imp_guard(); check_admin_referer( 'kwd_imp_upload' );
	if ( kwd_imp_blocked_host() ) { kwd_imp_back( 'This is the main KWD site. The import only runs on preview clones.', 'error' ); }
	$old = kwd_imp_job();
	if ( ! empty( $old['status'] ) && 'running' === $old['status'] ) { kwd_imp_back( 'An apply is still in progress. Resume it, or discard it first.', 'error' ); }
	if ( empty( $_FILES['bundle'] ) || ! isset( $_FILES['bundle']['error'] ) || UPLOAD_ERR_OK !== (int) $_FILES['bundle']['error'] ) { kwd_imp_back( 'No file received (check the ZIP size against the server upload limit).', 'error' ); }
	$tmp = isset( $_FILES['bundle']['tmp_name'] ) ? (string) $_FILES['bundle']['tmp_name'] : '';
	$nm  = isset( $_FILES['bundle']['name'] ) ? sanitize_file_name( wp_unslash( $_FILES['bundle']['name'] ) ) : '';
	if ( ! is_uploaded_file( $tmp ) || ! preg_match( '~\.zip$~i', $nm ) ) { kwd_imp_back( 'Please choose the.zip bundle.', 'error' ); }
	kwd_imp_prepare_dir( kwd_imp_dir() );
	if ( ! empty( $old['stage'] ) ) { kwd_imp_rrmdir( $old['stage'] ); }
	$stage = kwd_imp_dir(). '/stage-'. strtolower( wp_generate_password( 10, false, false ) );
	wp_mkdir_p( $stage );
	$r = kwd_imp_extract( $tmp, $stage );
	if ( is_wp_error( $r ) ) { kwd_imp_rrmdir( $stage ); kwd_imp_back( $r->get_error_message(), 'error' ); }
	list( $m, $err, $warn ) = kwd_imp_validate( $stage );
	if ( $err ) { kwd_imp_rrmdir( $stage ); delete_option( 'kwd_starter_import_job' ); kwd_imp_back( 'Bundle refused: '. implode( ' | ', array_slice( $err, 0, 6 ) ), 'error' ); }
	$job = array( 'status' => 'staged', 'stage' => $stage, 'file' => $nm, 'manifest' => $m, 'plan' => kwd_imp_plan( $m, $stage ), 'warnings' => $warn, 'created' => time(), 'steps' => array(), 'done' => 0, 'map' => array(), 'pages' => array(), 'log' => array() );
	kwd_imp_save_job( $job );
	kwd_starter_log( 'import: bundle '. $nm. ' staged (dry run) by user '. get_current_user_id() );
	kwd_imp_back( 'Bundle checked. Nothing has been changed yet. Review the plan below, then press Apply.' );
}
function kwd_imp_do_discard() {
	kwd_imp_guard(); check_admin_referer( 'kwd_imp_discard' );
	$j = kwd_imp_job();
	if ( ! empty( $j['stage'] ) ) { kwd_imp_rrmdir( $j['stage'] ); }
	delete_option( 'kwd_starter_import_job' );
	kwd_imp_back( 'Staged bundle discarded.' );
}

/* ------------------------------------------------------------------ apply (AJAX steps) */
function kwd_imp_build_steps( $m ) {
	$steps = array( 'backup' );
	$n = count( isset( $m['images'] ) ? $m['images'] : array() );
	for ( $i = 0; $i < $n; $i += KWD_IMP_IMG_CHUNK ) { $steps[] = 'img:'. $i. ':'. min( $n, $i + KWD_IMP_IMG_CHUNK ); }
	$n = count( $m['pages'] );
	for ( $i = 0; $i < $n; $i += KWD_IMP_PAGE_CHUNK ) { $steps[] = 'pages:'. $i. ':'. min( $n, $i + KWD_IMP_PAGE_CHUNK ); }
	return array_merge( $steps, array( 'menu', 'options', 'finish' ) );
}
function kwd_imp_step_label( $s ) {
	$p = explode( ':', $s );
	switch ( $p[0] ) {
		case 'backup': return 'Backing up current pages, menu and options';
		case 'img': return 'Importing images '. ( $p[1] + 1 ). ' to '. $p[2];
		case 'pages': return 'Writing pages '. ( $p[1] + 1 ). ' to '. $p[2];
		case 'menu': return 'Menu and front page';
		case 'options': return 'Site title and this-site values';
		default: return 'Finishing';
	}
}
function kwd_imp_ajax() {
	if ( ! current_user_can( 'manage_options' ) ) { wp_send_json_error( array( 'message' => 'Not allowed.' ), 403 ); }
	check_ajax_referer( 'kwd_imp_step', '_wpnonce' );
	if ( kwd_imp_blocked_host() ) { wp_send_json_error( array( 'message' => 'Blocked host.' ) ); }
	@set_time_limit( 100 ); // phpcs:ignore WordPress.PHP.NoSilencedErrors
	wp_raise_memory_limit( 'admin' );
	if ( get_transient( 'kwd_imp_lock' ) ) { wp_send_json_error( array( 'message' => 'Another step is still running. Wait a few seconds and press Resume.' ) ); }
	set_transient( 'kwd_imp_lock', 1, 100 );
	$job = kwd_imp_job(); $do = isset( $_POST['do'] ) ? sanitize_key( wp_unslash( $_POST['do'] ) ) : '';
	if ( empty( $job['manifest'] ) || empty( $job['stage'] ) || ! is_dir( $job['stage'] ) ) { delete_transient( 'kwd_imp_lock' ); wp_send_json_error( array( 'message' => 'No staged bundle. Upload the ZIP again.' ) ); }
	if ( 'start' === $do ) {
		if ( 'staged' !== $job['status'] ) { delete_transient( 'kwd_imp_lock' ); wp_send_json_error( array( 'message' => 'Already started. Use Resume.' ) ); }
		$fid = isset( $_POST['form_id'] ) ? absint( wp_unslash( $_POST['form_id'] ) ) : 0;
		$live = kwd_imp_forms();
		if ( $fid && ! isset( $live[ $fid ] ) ) { delete_transient( 'kwd_imp_lock' ); wp_send_json_error( array( 'message' => 'That form id is not a published WPForms form.' ) ); }
		if ( $fid && '' !== $live[ $fid ]['problem'] ) { delete_transient( 'kwd_imp_lock' ); wp_send_json_error( array( 'message' => 'Form #'. $fid. ' "'. $live[ $fid ]['title']. '" cannot be the contact form: it '. $live[ $fid ]['problem']. '. Import dist/wpforms-import-contact.json (WPForms > Tools > Import) and choose that Contact form.' ) ); }
		if ( ! $fid ) { // nothing picked: keep the bundle's own form when it is usable here, so the shortcode and the notification name the same form
			$bf = kwd_imp_bundle_form_id( $job['manifest'], $job['stage'] );
			if ( $bf && isset( $live[ $bf ] ) && '' === $live[ $bf ]['problem'] ) { $fid = $bf; }
		}
		$job['form_id'] = $fid; $job['steps'] = kwd_imp_build_steps( $job['manifest'] ); $job['done'] = 0; $job['status'] = 'running'; $job['started'] = time();
		kwd_imp_save_job( $job ); kwd_starter_log( 'import: apply started by user '. get_current_user_id() );
		delete_transient( 'kwd_imp_lock' );
		wp_send_json_success( array( 'done' => 0, 'total' => count( $job['steps'] ), 'label' => 'Starting', 'log' => array(), 'finished' => false ) );
	}
	if ( 'running' !== $job['status'] ) { delete_transient( 'kwd_imp_lock' ); wp_send_json_error( array( 'message' => 'Nothing to run (status: '. $job['status']. ').' ) ); }
	$total = count( $job['steps'] );
	if ( $job['done'] >= $total ) { delete_transient( 'kwd_imp_lock' ); wp_send_json_success( array( 'done' => $total, 'total' => $total, 'label' => 'Done', 'log' => array(), 'finished' => true ) ); }
	$step = $job['steps'][ $job['done'] ];
	try {
		$lines = kwd_imp_run_step( $job, $step );
	} catch ( Exception $e ) {
		$lines = new WP_Error( 'exc', $e->getMessage() );
	}
	if ( is_wp_error( $lines ) ) {
		kwd_imp_save_job( $job ); delete_transient( 'kwd_imp_lock' );
		kwd_starter_log( 'import: step '. $step. ' failed: '. $lines->get_error_message() );
		wp_send_json_error( array( 'message' => 'Step "'. kwd_imp_step_label( $step ). '" failed: '. $lines->get_error_message(). ' (the backup is saved; press Resume to retry this step, or Restore).' ) );
	}
	$job['log'] = array_merge( isset( $job['log'] ) ? $job['log'] : array(), $lines );
	$job['done']++;
	$finished = $job['done'] >= $total;
	if ( $finished ) { $job['status'] = 'done'; $job['finished'] = time(); }
	kwd_imp_save_job( $job ); delete_transient( 'kwd_imp_lock' );
	wp_send_json_success( array( 'done' => $job['done'], 'total' => $total, 'label' => $finished ? 'Done' : kwd_imp_step_label( $job['steps'][ $job['done'] ] ), 'log' => $lines, 'finished' => $finished ) );
}
function kwd_imp_run_step( &$job, $step ) {
	$m = $job['manifest']; $p = explode( ':', $step );
	switch ( $p[0] ) {
		case 'backup':  return kwd_imp_step_backup( $job );
		case 'img':     return kwd_imp_step_images( $job, (int) $p[1], (int) $p[2] );
		case 'pages':   return kwd_imp_step_pages( $job, (int) $p[1], (int) $p[2] );
		case 'menu':    return kwd_imp_step_menu( $job );
		case 'options': return kwd_imp_step_options( $job );
		case 'finish':  return kwd_imp_step_finish( $job );
	}
	return new WP_Error( 'step', 'Unknown step '. $step );
}
function kwd_imp_step_backup( &$job ) {
	if ( ! empty( $job['backup_id'] ) && kwd_imp_bk_get( $job['backup_id'] ) ) { return array( 'Backup already taken ('. $job['backup_id']. ').' ); } // resume
	$m = $job['manifest'];
	$rec = array( 'id' => 'imp-'. gmdate( 'Ymd-His' ), 'time' => time(), 'time_et' => kwd_starter_human( time() ), 'business' => isset( $m['business_name'] ) ? (string) $m['business_name'] : '', 'bundle' => isset( $job['file'] ) ? $job['file'] : '',
		'status' => 'in_progress', 'pages' => array(), 'created_posts' => array(), 'created_attachments' => array(), 'options' => array(), 'menu' => array(), 'locations' => KWD_IMP_UNSET, 'theme_config' => KWD_IMP_UNSET );
	foreach ( kwd_imp_option_names() as $n ) { $rec['options'][ $n ] = get_option( $n, KWD_IMP_UNSET ); }
	$rec['theme_config'] = get_theme_mod( 'config', KWD_IMP_UNSET );
	$job['targets'] = array(); $count = 0;
	foreach ( $m['pages'] as $pg ) {
		$id = kwd_imp_find_target( $pg ); $job['targets'][ $pg['key'] ] = $id;
		if ( ! $id ) { continue; }
		$po = get_post( $id ); $meta = array();
		foreach ( array( 'rank_math_title', 'rank_math_description', 'rank_math_focus_keyword' ) as $mk ) { $meta[ $mk ] = metadata_exists( 'post', $id, $mk ) ? get_post_meta( $id, $mk, true ) : KWD_IMP_UNSET; }
		$rec['pages'][ $id ] = array( 'title' => $po->post_title, 'name' => $po->post_name, 'status' => $po->post_status, 'content' => $po->post_content, 'meta' => $meta ); $count++;
	}
	$menu = wp_get_nav_menu_object( isset( $m['menu']['name'] ) ? $m['menu']['name'] : 'Main Menu' );
	if ( $menu ) {
		$items = array();
		foreach ( (array) wp_get_nav_menu_items( $menu->term_id, array( 'post_status' => 'any' ) ) as $it ) {
			$items[] = array( 'db_id' => (int) $it->db_id, 'parent' => (int) $it->menu_item_parent, 'type' => $it->type, 'object' => $it->object, 'object_id' => (int) $it->object_id, 'title' => $it->title, 'url' => $it->url, 'order' => (int) $it->menu_order,
				'target' => $it->target, 'attr' => $it->attr_title, 'classes' => implode( ' ', (array) $it->classes ), 'xfn' => $it->xfn, 'desc' => $it->description );
		}
		$rec['menu'] = array( 'existed' => true, 'id' => (int) $menu->term_id, 'items' => $items );
	} else { $rec['menu'] = array( 'existed' => false, 'id' => 0, 'items' => array() ); }
	$loc = get_theme_mod( 'nav_menu_locations', KWD_IMP_UNSET ); $rec['locations'] = $loc;
	kwd_imp_bk_set( $rec ); $job['backup_id'] = $rec['id'];
	return array( "Backup {$rec['id']} saved: $count existing page(s), ". count( $rec['menu']['items'] ). ' menu item(s), '. count( $rec['options'] ). ' option(s).' );
}
function kwd_imp_step_images( &$job, $from, $to ) {
	require_once ABSPATH. 'wp-admin/includes/file.php'; require_once ABSPATH. 'wp-admin/includes/media.php'; require_once ABSPATH. 'wp-admin/includes/image.php';
	$m = $job['manifest']; $imgs = array_values( isset( $m['images'] ) ? $m['images'] : array() ); $log = array();
	$rec = kwd_imp_bk_get( $job['backup_id'] );
	for ( $i = $from; $i < $to && $i < count( $imgs ); $i++ ) {
		$im = $imgs[ $i ]; $src = $job['stage']. '/'. $im['file']; $tag = ( isset( $m['slug'] ) ? $m['slug'] : 'bundle' ). '|'. $im['file'];
		$ex = get_posts( array( 'post_type' => 'attachment', 'post_status' => 'inherit', 'numberposts' => 1, 'meta_key' => '_kwd_imp_src', 'meta_value' => $tag, 'fields' => 'ids' ) );
		$reuse = false;
		if ( $ex ) {
			$aid = (int) $ex[0];
			$prev = get_attached_file( $aid );
			$same = $prev && is_readable( $prev ) && is_readable( $src ) && hash_file( 'sha256', $prev ) === hash_file( 'sha256', $src );
			if ( $same ) { $reuse = true; $log[] = 'Image '. $im['file']. ': already imported (#'. $aid. ').'; }
			else { wp_delete_attachment( $aid, true ); $log[] = 'Image '. $im['file']. ': previous attachment #'. $aid. ' differed and will be replaced.'; }
		}
		if ( $reuse ) { /* keep $aid */ }
		elseif ( ! is_readable( $src ) ) { $log[] = 'Image '. $im['file']. ': NOT IN ZIP, skipped.'; continue; }
		else {
			$role = isset( $im['role'] ) ? (string) $im['role'] : '';
			if ( preg_match( '~\.svg$~i', $src ) ) {
				// Never use media_handle_sideload for SVG (WordPress rejects it, and a raw sideload would skip sanitizing).
				if ( 'favicon_svg' !== $role ) { $log[] = 'Image '. $im['file']. ': SVG is only accepted as a sanitized favicon (role favicon_svg). Skipped.'; continue; }
				$aid = kwd_imp_sideload_svg( $src, ! empty( $im['alt'] ) ? $im['alt'] : '' );
				if ( is_wp_error( $aid ) ) { return new WP_Error( 'img', $im['file']. ': '. $aid->get_error_message() ); }
			} else {
				$chk = wp_check_filetype( basename( $src ) );
				$gi = @getimagesize( $src ); // phpcs:ignore WordPress.PHP.NoSilencedErrors
				if ( empty( $chk['type'] ) || 0 !== strpos( $chk['type'], 'image/' ) || ! $gi ) { $log[] = 'Image '. $im['file']. ': not a valid image, skipped.'; continue; }
				$tmp = wp_tempnam( basename( $src ) ); copy( $src, $tmp );
				$aid = media_handle_sideload( array( 'name' => basename( $src ), 'tmp_name' => $tmp ), 0, ! empty( $im['alt'] ) ? $im['alt'] : null );
				if ( is_wp_error( $aid ) ) { @unlink( $tmp ); return new WP_Error( 'img', $im['file']. ': '. $aid->get_error_message() ); } // phpcs:ignore WordPress.PHP.NoSilencedErrors
			}
			update_post_meta( $aid, '_kwd_imp_src', $tag );
			if ( ! empty( $im['alt'] ) ) { update_post_meta( $aid, '_wp_attachment_image_alt', sanitize_text_field( $im['alt'] ) ); }
			if ( $rec ) { $rec['created_attachments'][] = (int) $aid; }
			$log[] = 'Image '. $im['file']. ': imported as #'. $aid. '.';
		}
		$url = wp_get_attachment_url( $aid ); $rel = $url ? ltrim( (string) str_replace( trailingslashit( home_url() ), '', $url ), '/' ) : '';
		if ( 0 === strpos( $rel, 'http' ) ) { $rel = ltrim( (string) wp_parse_url( $url, PHP_URL_PATH ), '/' ); }
		if ( ! empty( $im['path_in_layouts'] ) && $rel ) { $job['map'][ $im['path_in_layouts'] ] = $rel; }
		if ( ! empty( $im['role'] ) ) { $job['roles'][ $im['role'] ] = array( 'id' => (int) $aid, 'url' => $url ); }
	}
	if ( $rec ) { kwd_imp_bk_set( $rec ); }
	return $log;
}
function kwd_imp_replace_strings( $v, $pairs ) {
	if ( is_array( $v ) ) { foreach ( $v as $k => $x ) { $v[ $k ] = kwd_imp_replace_strings( $x, $pairs ); } return $v; }
	if ( is_string( $v ) && '' !== $v ) { foreach ( $pairs as $a => $b ) { if ( false !== strpos( $v, $a ) ) { $v = str_replace( $a, $b, $v ); } } }
	return $v;
}
/** Same storage shape YOOtheme itself writes: an HTML comment holding the layout JSON ("--" escaped so the comment cannot end early). */
function kwd_imp_layout_content( $layout ) {
	$layout['modified'] = time();
	$json = wp_json_encode( $layout, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
	$json = str_replace( '--', '\u002d\u002d', (string) $json );
	return '<!-- '. $json. ' -->';
}
function kwd_imp_step_pages( &$job, $from, $to ) {
	$m = $job['manifest']; $pages = array_values( $m['pages'] ); $log = array(); $rec = kwd_imp_bk_get( $job['backup_id'] );
	$pairs = $job['map'];
	$fid = ! empty( $job['form_id'] ) ? (int) $job['form_id'] : 0;
	$iv = kwd_imp_yootheme_version();
	for ( $i = $from; $i < $to && $i < count( $pages ); $i++ ) {
		$pg = $pages[ $i ]; $raw = json_decode( (string) file_get_contents( $job['stage']. '/'. $pg['layout'] ), true );
		if ( ! is_array( $raw ) ) { return new WP_Error( 'page', $pg['key']. ': layout unreadable.' ); }
		$lay = kwd_imp_replace_strings( $raw, $pairs );
		if ( $fid ) { $lay = kwd_imp_set_form_id( $lay, $fid ); } // the same form the notification step updates
		if ( $iv && ( empty( $lay['version'] ) || version_compare( (string) $lay['version'], $iv, '>' ) ) ) { $lay['version'] = $iv; }
		$content = kwd_imp_layout_content( $lay );
		$tid = ! empty( $job['pages'][ $pg['key'] ] ) ? (int) $job['pages'][ $pg['key'] ] : ( isset( $job['targets'][ $pg['key'] ] ) ? (int) $job['targets'][ $pg['key'] ] : 0 ); // resume-safe
		if ( $tid && get_post( $tid ) ) {
			$r = wp_update_post( wp_slash( array( 'ID' => $tid, 'post_content' => $content ) ), true ); $act = 'replaced content of';
		} else {
			$r = wp_insert_post( wp_slash( array( 'post_type' => 'page', 'post_status' => isset( $m['status'] ) && 'draft' === $m['status'] ? 'draft' : 'publish', 'post_title' => $pg['title'], 'post_name' => '/' === $pg['slug'] ? 'home' : $pg['slug'], 'post_content' => $content ) ), true ); $act = 'created';
			if ( ! is_wp_error( $r ) && $rec ) { $rec['created_posts'][] = (int) $r; kwd_imp_bk_set( $rec ); }
		}
		if ( is_wp_error( $r ) || ! $r ) { return new WP_Error( 'page', $pg['key']. ': '. ( is_wp_error( $r ) ? $r->get_error_message() : 'could not save' ) ); }
		$pid = (int) $r; $job['pages'][ $pg['key'] ] = $pid;
		$left = ( preg_match_all( KWD_IMP_FORM_RE, $content, $mm ) && ( ! $fid || in_array( 'CONTACT_FORM_ID', $mm[2], true ) ) ) ? 1 : 0;
		$seo = isset( $pg['seo'] ) && is_array( $pg['seo'] ) ? $pg['seo'] : array();
		$map = array( 'title' => 'rank_math_title', 'description' => 'rank_math_description', 'focus_keyword' => 'rank_math_focus_keyword' );
		foreach ( $map as $k => $mk ) { if ( isset( $seo[ $k ] ) && '' !== trim( (string) $seo[ $k ] ) ) { update_post_meta( $pid, $mk, sanitize_text_field( $seo[ $k ] ) ); } }
		$log[] = ucfirst( $act ). ' page #'. $pid. ' "'. $pg['title']. '"'. ( $left ? ' (WARNING: no usable contact form on this site, so the form on this page will not show. Import dist/wpforms-import-contact.json, then run the import again)' : ( $fid && false !== strpos( $content, '[wpforms' ) ? ' (contact form #'. $fid. ')' : '' ) ). '.';
	}
	return $log;
}
function kwd_imp_step_menu( &$job ) {
	$m = $job['manifest']; $log = array(); $name = isset( $m['menu']['name'] ) ? (string) $m['menu']['name'] : 'Main Menu';
	$rec = kwd_imp_bk_get( $job['backup_id'] );
	$menu = wp_get_nav_menu_object( $name );
	if ( $menu ) { $mid = (int) $menu->term_id; foreach ( (array) wp_get_nav_menu_items( $mid, array( 'post_status' => 'any' ) ) as $it ) { wp_delete_post( $it->db_id, true ); } }
	else { $mid = wp_create_nav_menu( $name ); if ( is_wp_error( $mid ) ) { return new WP_Error( 'menu', $mid->get_error_message() ); } $mid = (int) $mid; if ( $rec ) { $rec['menu']['created_id'] = $mid; } }
	$order = isset( $m['menu']['items'] ) && is_array( $m['menu']['items'] ) ? $m['menu']['items'] : array_column( $m['pages'], 'key' );
	$pos = 1; $titles = array(); $by = array(); foreach ( $m['pages'] as $pg ) { $by[ $pg['key'] ] = $pg; }
	foreach ( $order as $key ) {
		if ( empty( $job['pages'][ $key ] ) || empty( $by[ $key ] ) ) { continue; }
		wp_update_nav_menu_item( $mid, 0, array( 'menu-item-type' => 'post_type', 'menu-item-object' => 'page', 'menu-item-object-id' => (int) $job['pages'][ $key ], 'menu-item-title' => $by[ $key ]['title'], 'menu-item-status' => 'publish', 'menu-item-position' => $pos++ ) );
		$titles[] = $by[ $key ]['title'];
	}
	$log[] = 'Menu "'. $name. '" now: '. implode( ' > ', $titles ). '.';
	$locs = get_theme_mod( 'nav_menu_locations', array() ); $locs = is_array( $locs ) ? $locs : array(); $set = array();
	// 0.2.3 (testfix Nov 22 2026): YOOtheme 5 registers navbar, header, toolbar-left/right, dialog, navbar-mobile, header-mobile, dialog-mobile.
	// The old pattern put the menu in Dialog (desktop hamburger next to the navbar items) and in Mobile Navbar + Mobile Header (the menu twice in
	// the 375px header). Main menu goes ONLY to Navbar (desktop) and Mobile Dialog (phone menu behind the hamburger); the other header/dialog
	// locations are cleared when they hold this same menu. Other themes keep the old name match.
	$reg = array_keys( get_registered_nav_menus() ); $cleared = array();
	if ( in_array( 'navbar', $reg, true ) && in_array( 'dialog-mobile', $reg, true ) ) {
		foreach ( array( 'navbar', 'dialog-mobile' ) as $loc ) { $locs[ $loc ] = $mid; $set[] = $loc; }
		foreach ( array( 'dialog', 'navbar-mobile', 'header-mobile', 'header' ) as $loc ) { if ( isset( $locs[ $loc ] ) && (int) $locs[ $loc ] === $mid ) { unset( $locs[ $loc ] ); $cleared[] = $loc; } }
	} else {
		foreach ( $reg as $loc ) { if ( preg_match( '~navbar|mobile|dialog|offcanvas|main|primary~i', $loc ) && ! preg_match( '~footer|social~i', $loc ) ) { $locs[ $loc ] = $mid; $set[] = $loc; } }
	}
	if ( $set ) { set_theme_mod( 'nav_menu_locations', $locs ); $log[] = 'Menu assigned to location(s): '. implode( ', ', $set ). '.'. ( $cleared ? ' Removed it from: '. implode( ', ', $cleared ). ' (no desktop hamburger, no double menu on phones).' : '' ); }
	else { $log[] = 'WARNING: no navbar/mobile menu location is registered by the active theme. Assign the menu in Appearance > Menus or the YOOtheme Customizer.'; }
	$front = null; foreach ( $m['pages'] as $pg ) { if ( '/' === $pg['slug'] || ! empty( $pg['front'] ) ) { $front = $pg['key']; } }
	if ( $front && ! empty( $job['pages'][ $front ] ) ) { update_option( 'show_on_front', 'page' ); update_option( 'page_on_front', (int) $job['pages'][ $front ] ); $log[] = 'Front page set to #'. (int) $job['pages'][ $front ]. '.'; }
	if ( $rec ) { kwd_imp_bk_set( $rec ); }
	return $log;
}
function kwd_imp_step_options( &$job ) {
	$m = $job['manifest']; $plan = $job['plan']['options']; $log = array();
	$ts = isset( $m['this_site'] ) && is_array( $m['this_site'] ) ? $m['this_site'] : array();
	foreach ( $plan as $k => $pair ) {
		if ( ! in_array( $k, kwd_imp_option_names(), true ) ) { continue; }
		$v = $pair[1];
		$v = 'kwd_starter_client_email' === $k ? sanitize_email( $v ) : sanitize_text_field( $v );
		update_option( $k, $v, in_array( $k, array( 'blogname', 'blogdescription' ), true ) ? null : false ); $log[] = 'Set '. $k. '.';
	}
	// Contact form notification address (WPForms keeps the form as JSON in post_content): only when the bundle names an address and a form was chosen.
	$cf = isset( $m['contact_form'] ) && is_array( $m['contact_form'] ) ? $m['contact_form'] : array();
	$to = isset( $cf['notify_email'] ) ? sanitize_email( (string) $cf['notify_email'] ) : '';
	$fid = ! empty( $job['form_id'] ) ? (int) $job['form_id'] : 0;
	if ( $to && $fid && get_post( $fid ) ) {
		$fp = get_post( $fid ); $cfg = json_decode( $fp->post_content, true ); $rec = kwd_imp_bk_get( $job['backup_id'] );
		if ( is_array( $cfg ) && ! empty( $cfg['settings']['notifications'] ) && is_array( $cfg['settings']['notifications'] ) ) {
			if ( $rec && empty( $rec['form'] ) ) { $rec['form'] = array( 'id' => $fid, 'content' => $fp->post_content ); kwd_imp_bk_set( $rec ); }
			$first = (string) key( $cfg['settings']['notifications'] );
			$cfg['settings']['notifications'][ $first ]['email'] = $to;
			wp_update_post( wp_slash( array( 'ID' => $fid, 'post_content' => wp_json_encode( $cfg ) ) ) );
			$log[] = 'Contact form #'. $fid. ' notification email set to '. $to. '.';
		} else { $log[] = 'WARNING: form #'. $fid. ' has no notification settings to change. Set the notification email by hand.'; }
	}
	if ( ! empty( $ts['requested_at'] ) && function_exists( 'kwd_sc_sync_site_request' ) ) { kwd_sc_sync_site_request(); $log[] = 'Countdown request for this site synced (expires '. esc_html( (string) ( isset( $ts['expires_at'] ) ? $ts['expires_at'] : '' ) ). ').'; }
	kwd_imp_backup_theme_config_option();
	$log = array_merge( $log, kwd_imp_apply_yootheme_logo( $job ) );
	$log = array_merge( $log, kwd_imp_apply_yootheme_style( $job ) );
	return $log;
}
function kwd_imp_step_finish( &$job ) {
	$rec = kwd_imp_bk_get( $job['backup_id'] );
	if ( $rec ) { $rec['status'] = 'applied'; $rec['applied_at'] = time(); kwd_imp_bk_set( $rec ); }
	$m = $job['manifest'];
	$report = array( 'time_et' => kwd_starter_human( time() ), 'business' => isset( $m['business_name'] ) ? $m['business_name'] : '', 'backup' => $job['backup_id'], 'pages' => $job['pages'], 'style_colors' => isset( $m['style_colors'] ) ? $m['style_colors'] : array(), 'manual' => isset( $m['manual'] ) ? $m['manual'] : array(), 'roles' => isset( $job['roles'] ) ? $job['roles'] : array(), 'style_applied' => ! empty( $job['style_applied'] ), 'style_id' => isset( $job['style_id'] ) ? $job['style_id'] : '' );
	update_option( 'kwd_starter_import_last_report', $report, false );
	kwd_imp_rrmdir( $job['stage'] );
	kwd_starter_log( 'import: applied bundle '. ( isset( $job['file'] ) ? $job['file'] : '' ). ' (backup '. $job['backup_id']. ')' );
	foreach ( $job['pages'] as $pid ) { clean_post_cache( (int) $pid ); }
	return array( 'All steps finished. Backup '. $job['backup_id']. ' can restore this.' );
}

/* ------------------------------------------------------------------ restore */
function kwd_imp_do_restore() {
	kwd_imp_guard(); check_admin_referer( 'kwd_imp_restore' );
	@set_time_limit( 100 ); // phpcs:ignore WordPress.PHP.NoSilencedErrors
	if ( kwd_imp_blocked_host() ) { kwd_imp_back( 'This is the main KWD site. Restore is for preview clones only.', 'error' ); }
	$id  = isset( $_POST['backup_id'] ) ? sanitize_text_field( wp_unslash( $_POST['backup_id'] ) ) : '';
	$rec = kwd_imp_bk_get( $id );
	if ( ! $rec ) { kwd_imp_back( 'Backup not found.', 'error' ); }
	$n = 0;
	foreach ( $rec['pages'] as $pid => $o ) {
		if ( ! get_post( $pid ) ) { continue; }
		wp_update_post( wp_slash( array( 'ID' => (int) $pid, 'post_content' => $o['content'], 'post_title' => $o['title'], 'post_name' => $o['name'], 'post_status' => $o['status'] ) ) );
		foreach ( $o['meta'] as $mk => $mv ) { KWD_IMP_UNSET === $mv ? delete_post_meta( $pid, $mk ) : update_post_meta( $pid, $mk, $mv ); }
		$n++;
	}
	foreach ( $rec['created_posts'] as $pid ) { if ( get_post( $pid ) ) { wp_trash_post( (int) $pid ); } }
	$menu = isset( $rec['menu'] ) ? $rec['menu'] : array();
	if ( ! empty( $menu['created_id'] ) ) { wp_delete_nav_menu( (int) $menu['created_id'] ); }
	elseif ( ! empty( $menu['existed'] ) ) {
		foreach ( (array) wp_get_nav_menu_items( (int) $menu['id'], array( 'post_status' => 'any' ) ) as $it ) { wp_delete_post( $it->db_id, true ); }
		$map = array();
		foreach ( $menu['items'] as $it ) {
			$new = wp_update_nav_menu_item( (int) $menu['id'], 0, array( 'menu-item-type' => $it['type'], 'menu-item-object' => $it['object'], 'menu-item-object-id' => $it['object_id'], 'menu-item-title' => $it['title'], 'menu-item-url' => 'custom' === $it['type'] ? $it['url'] : '',
				'menu-item-position' => $it['order'], 'menu-item-parent-id' => isset( $map[ $it['parent'] ] ) ? $map[ $it['parent'] ] : 0, 'menu-item-target' => $it['target'], 'menu-item-attr-title' => $it['attr'], 'menu-item-classes' => $it['classes'], 'menu-item-xfn' => $it['xfn'], 'menu-item-description' => $it['desc'], 'menu-item-status' => 'publish' ) );
			if ( ! is_wp_error( $new ) ) { $map[ $it['db_id'] ] = (int) $new; }
		}
	}
	if ( ! empty( $rec['form']['id'] ) && get_post( (int) $rec['form']['id'] ) ) { wp_update_post( wp_slash( array( 'ID' => (int) $rec['form']['id'], 'post_content' => $rec['form']['content'] ) ) ); }
	KWD_IMP_UNSET === $rec['locations'] ? remove_theme_mod( 'nav_menu_locations' ) : set_theme_mod( 'nav_menu_locations', $rec['locations'] );
	if ( array_key_exists( 'theme_config', $rec ) ) {
		KWD_IMP_UNSET === $rec['theme_config'] ? remove_theme_mod( 'config' ) : set_theme_mod( 'config', $rec['theme_config'] );
	}
	foreach ( $rec['options'] as $k => $v ) { if ( in_array( $k, kwd_imp_option_names(), true ) ) { KWD_IMP_UNSET === $v ? delete_option( $k ) : update_option( $k, $v ); } }
	if ( function_exists( 'kwd_sc_sync_site_request' ) ) { kwd_sc_sync_site_request(); }
	$rec['status'] = 'restored'; $rec['restored_at'] = time(); kwd_imp_bk_set( $rec );
	$job = kwd_imp_job(); if ( ! empty( $job['stage'] ) ) { kwd_imp_rrmdir( $job['stage'] ); } delete_option( 'kwd_starter_import_job' );
	kwd_starter_log( 'import: restored backup '. $id. ' by user '. get_current_user_id() );
	$att = count( $rec['created_attachments'] );
	kwd_imp_back( "Restored backup $id: $n page(s) put back, ". count( $rec['created_posts'] ). ' created page(s) moved to the Trash, menu, locations and options put back.'. ( $att ? " The $att imported image(s) stay in Media (delete them there if not wanted)." : '' ) );
}

/* ------------------------------------------------------------------ page */
function kwd_imp_render_page() {
	if ( ! current_user_can( 'manage_options' ) ) { wp_die( esc_html__( 'You do not have permission to view this page.', 'kwd-starter' ), 403 ); }
	$job = kwd_imp_job(); $st = isset( $job['status'] ) ? $job['status'] : '';
	echo '<div class="wrap"><h1>KWD Starter Import</h1>';
	$msg = get_transient( 'kwd_starter_msg_'. get_current_user_id() );
	if ( is_array( $msg ) ) { delete_transient( 'kwd_starter_msg_'. get_current_user_id() ); printf( '<div class="notice notice-%s is-dismissible"><p>%s</p></div>', esc_attr( in_array( $msg[0], array( 'success', 'error', 'warning' ), true ) ? $msg[0] : 'info' ), esc_html( $msg[1] ) ); }
	if ( kwd_imp_blocked_host() ) { echo '<div class="notice notice-error"><p><strong>This is the main KWD site.</strong> The import is disabled here. It only runs on preview clones.</p></div></div>'; return; }
	echo '<p>Applying to <strong>'. esc_html( home_url() ). '</strong>. Upload the client\'s ZIP bundle. Step 1 only checks it (nothing changes). Step 2, Apply, backs up first and then writes pages, images, Rank Math, menu, the countdown values, the logo / favicon, and the YOOtheme style (style id, Less variable values, custom Less). After Apply, open the YOOtheme Customizer and click Recompile style (or Save) once so the front-end CSS catches up.</p>';
	if ( 'running' === $st || 'staged' === $st ) { kwd_imp_render_plan( $job ); }
	if ( 'running' !== $st ) {
		echo '<h2>1. Upload bundle</h2><form method="post" enctype="multipart/form-data" action="'. esc_url( admin_url( 'admin-post.php' ) ). '"><input type="hidden" name="action" value="kwd_imp_upload">';
		wp_nonce_field( 'kwd_imp_upload' );
		echo '<input type="file" name="bundle" accept=".zip" required> ';
		submit_button( 'Upload and check (dry run)', 'secondary', 'submit', false );
		echo '<p class="description">Server upload limit: '. esc_html( size_format( wp_max_upload_size() ) ). '.</p></form>';
	}
	$rep = get_option( 'kwd_starter_import_last_report', array() );
	if ( 'done' === $st && is_array( $rep ) && $rep ) { kwd_imp_render_report( $rep, $job ); }
	elseif ( is_array( $rep ) && $rep && 'staged' !== $st && 'running' !== $st ) { echo '<h2>Last import</h2><p>'. esc_html( $rep['business']. ' on '. $rep['time_et']. ', backup '. $rep['backup'] ). '</p>'; kwd_imp_render_report( $rep, array() ); }
	$bk = array_reverse( kwd_imp_backups() );
	if ( $bk ) {
		echo '<h2>Backups (last 3)</h2><table class="widefat striped" style="max-width:900px"><thead><tr><th>Backup</th><th>When</th><th>Client</th><th>Status</th><th></th></tr></thead><tbody>';
		foreach ( $bk as $b ) {
			echo '<tr><td><code>'. esc_html( $b['id'] ). '</code></td><td>'. esc_html( $b['time_et'] ). '</td><td>'. esc_html( $b['business'] ). '</td><td>'. esc_html( $b['status'] ). '</td><td>';
			echo '<form method="post" action="'. esc_url( admin_url( 'admin-post.php' ) ). '" onsubmit="return confirm(\'Restore this backup? Pages go back to their old content.\');"><input type="hidden" name="action" value="kwd_imp_restore"><input type="hidden" name="backup_id" value="'. esc_attr( $b['id'] ). '">';
			wp_nonce_field( 'kwd_imp_restore' ); submit_button( 'Restore', 'small', 'submit', false ); echo '</form></td></tr>';
		}
		echo '</tbody></table>';
	}
	echo '</div>';
}
function kwd_imp_render_plan( $job ) {
	$m = $job['manifest']; $plan = $job['plan']; $running = 'running' === $job['status'];
	echo '<h2>'. ( $running ? 'Apply in progress' : '2. Dry run: what Apply will do' ). '</h2>';
	echo '<p><strong>'. esc_html( isset( $m['business_name'] ) ? $m['business_name'] : '' ). '</strong> ('. esc_html( $job['file'] ). ')'. ( ! empty( $m['this_site']['expires_at'] ) ? ', expires '. esc_html( $m['this_site']['expires_at'] ) : '' ). '</p>';
	foreach ( array_merge( $job['warnings'], $plan['notes'] ) as $w ) { echo '<div class="notice notice-'. ( 0 === strpos( $w, 'WARNING' ) ? 'warning' : 'info' ). ' inline"><p>'. esc_html( $w ). '</p></div>'; }
	echo '<table class="widefat striped" style="max-width:900px"><thead><tr><th>Page</th><th>Slug</th><th>Action</th><th>Layout</th><th>Rank Math</th></tr></thead><tbody>';
	foreach ( $plan['pages'] as $p ) { echo '<tr><td>'. esc_html( $p['title'] ). '</td><td><code>'. esc_html( $p['slug'] ). '</code></td><td>'. esc_html( $p['action'] ). '</td><td>'. esc_html( $p['layout_kb'] ). ' KB</td><td>'. ( $p['seo'] ? 'yes' : '-' ). '</td></tr>'; }
	echo '</tbody></table>';
	if ( $plan['images'] ) {
		echo '<p style="margin-top:14px"><strong>'. count( $plan['images'] ). ' image(s)</strong> go to Media (alt text set; layout paths rewritten to the real files):</p><ul style="margin-left:18px;list-style:disc">';
		foreach ( $plan['images'] as $i ) { echo '<li><code>'. esc_html( $i['file'] ). '</code> '. ( $i['in_zip'] ? esc_html( $i['kb'] ). ' KB' : '<strong>MISSING in ZIP</strong>' ). '</li>'; }
		echo '</ul>';
	}
	if ( $plan['options'] ) {
		echo '<p><strong>Options</strong></p><table class="widefat striped" style="max-width:900px"><thead><tr><th>Option</th><th>Now</th><th>Will be</th></tr></thead><tbody>';
		foreach ( $plan['options'] as $k => $v ) { echo '<tr><td><code>'. esc_html( $k ). '</code></td><td>'. esc_html( $v[0] ). '</td><td>'. esc_html( $v[1] ). '</td></tr>'; }
		echo '</tbody></table>';
	}
	$forms = kwd_imp_forms(); $default = kwd_imp_preselect_form( $forms, $job['manifest'], $job['stage'] ); $usable = 0;
	$bf = kwd_imp_bundle_form_id( $job['manifest'], $job['stage'] );
	foreach ( $forms as $f ) { if ( '' === $f['problem'] ) { $usable++; } }
	if ( ! $usable ) { echo '<div class="notice notice-error inline"><p><strong>No usable contact form on this site.</strong> Import <code>dist/wpforms-import-contact.json</code> (WPForms > Tools > Import), reload this page, then Apply. Intake forms (Request a Website, Approve and Pay, questionnaire) and any form with page breaks or payments are refused.</p></div>'; }
	elseif ( ! $default ) { echo '<div class="notice notice-warning inline"><p>The bundle\'s contact form'. ( $bf ? ' (#'. (int) $bf. ')' : '' ). ' is not a usable form on this site, and no single form titled "Contact" was found. Choose the contact form by hand below.</p></div>'; }
	elseif ( $bf && $default !== $bf ) { echo '<div class="notice notice-warning inline"><p>The bundle asks for form #'. (int) $bf. ', which is not a usable form on this site. Form #'. (int) $default. ' is preselected instead.</p></div>'; }
	echo '<p style="margin-top:14px"><label><strong>Contact form (the Contact page shows this form, and its notification email is set to the client address):</strong> <select id="kwd-imp-form">';
	echo '<option value="0">'. ( $usable ? '- choose -' : 'no usable form' ). '</option>';
	foreach ( $forms as $id => $f ) { printf( '<option value="%d"%s%s>%s (ID %d)%s</option>', (int) $id, selected( $default, (int) $id, false ), '' !== $f['problem'] ? ' disabled' : '', esc_html( $f['title'] ), (int) $id, '' !== $f['problem'] ? esc_html( ' - NOT ALLOWED: '. $f['problem'] ) : '' ); }
	echo '</select></label></p>';
	$disabled = $running ? '' : '';
	echo '<p><button type="button" class="button button-primary button-hero" id="kwd-imp-go">'. ( $running ? 'Resume apply' : 'Apply now (backup first)' ). '</button> ';
	echo '<span id="kwd-imp-bar" style="display:inline-block;min-width:260px"></span></p><pre id="kwd-imp-log" style="background:#fff;border:1px solid #c3c4c7;padding:8px;max-width:900px;max-height:260px;overflow:auto">'. esc_html( implode( "\n", array_slice( isset( $job['log'] ) ? $job['log'] : array(), -30 ) ) ). '</pre>';
	if ( ! $running ) {
		echo '<form method="post" action="'. esc_url( admin_url( 'admin-post.php' ) ). '"><input type="hidden" name="action" value="kwd_imp_discard">'; wp_nonce_field( 'kwd_imp_discard' ); submit_button( 'Discard this bundle', 'link-delete', 'submit', false ); echo '</form>';
	}
	$cfg = array( 'ajax' => admin_url( 'admin-ajax.php' ), 'nonce' => wp_create_nonce( 'kwd_imp_step' ), 'running' => $running, 'done' => $running ? (int) $job['done'] : 0, 'total' => $running ? count( $job['steps'] ) : 0 );
	echo '<script>window.kwdImp='. wp_json_encode( $cfg, JSON_HEX_TAG | JSON_HEX_AMP ). ';'. kwd_imp_js(). '</script>';
}
function kwd_imp_js() {
	return <<<'JS'
(function(){var c=window.kwdImp,b=document.getElementById('kwd-imp-go'),bar=document.getElementById('kwd-imp-bar'),lg=document.getElementById('kwd-imp-log');if(!b)return;
function say(t){lg.textContent+=(lg.textContent?'\n':'')+t;lg.scrollTop=lg.scrollHeight;}
function prog(d,t,l){bar.textContent=d+' / '+t+'  '+l;}
function post(o){var p=new URLSearchParams();for(var k in o)p.append(k,o[k]);return fetch(c.ajax,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:p}).then(function(r){return r.text();}).then(function(t){try{return JSON.parse(t);}catch(e){throw new Error('Not a normal reply (server error or security challenge): '+t.slice(0,160));}});}
function fail(m){say('STOPPED: '+m);b.disabled=false;b.textContent='Resume apply';}
function loop(){post({action:'kwd_imp_step',_wpnonce:c.nonce,'do':'next'}).then(function(j){if(!j.success){fail((j.data&&j.data.message)||'error');return;}var d=j.data;(d.log||[]).forEach(say);prog(d.done,d.total,d.label);if(d.finished){say('DONE. Reloading for the report...');setTimeout(function(){location.reload();},900);}else{loop();}}).catch(function(e){fail(e.message);});}
b.addEventListener('click',function(){b.disabled=true;if(c.running){say('Resuming...');loop();return;}
var f=document.getElementById('kwd-imp-form');var fid=f?f.value:'0';
if(fid==='0'&&!confirm('No contact form chosen. The Contact page will show no form until one is imported. Continue?')){b.disabled=false;return;}
if(!confirm('Apply this bundle? A backup is taken first.')){b.disabled=false;return;}
post({action:'kwd_imp_step',_wpnonce:c.nonce,'do':'start',form_id:fid}).then(function(j){if(!j.success){fail((j.data&&j.data.message)||'error');return;}c.running=true;say('Started.');prog(0,j.data.total,'');loop();}).catch(function(e){fail(e.message);});});
if(c.running){prog(c.done,c.total,'paused');}})();
JS;
}
function kwd_imp_render_report( $rep, $job ) {
	echo '<h2>'. ( $job ? 'Applied. Remaining manual steps' : 'Remaining manual steps' ). '</h2>';
	if ( ! empty( $rep['style_applied'] ) ) {
		$cust = admin_url( 'admin-ajax.php?action=yootheme&yootheme=customizer' );
		echo '<div class="notice notice-warning inline"><p><strong>One manual step remains (the front end still uses the previously compiled CSS until you do this).</strong> Open the <a href="'. esc_url( $cust ). '">YOOtheme Customizer</a> (WP admin: YOOtheme in the left menu, or the YOOtheme button in the admin bar). In the sidebar open <strong>Style</strong>, then click <strong>Recompile style</strong> at the bottom of that panel (or click <strong>Save</strong> at the top of the Customizer). Flush the SiteGround cache after that.</p></div>';
		if ( ! empty( $rep['style_id'] ) ) { echo '<p>Style id written: <code>'. esc_html( (string) $rep['style_id'] ). '</code>.</p>'; }
	} elseif ( ! empty( $rep['style_colors'] ) ) {
		echo '<p><strong>YOOtheme Customizer > Style: type these values</strong></p><table class="widefat striped" style="max-width:600px"><tbody>';
		foreach ( $rep['style_colors'] as $k => $v ) { if ( is_scalar( $v ) && '' !== (string) $v && 0 === strpos( (string) $v, '#' ) ) { echo '<tr><td>'. esc_html( $k ). '</td><td><code>'. esc_html( $v ). '</code></td></tr>'; } }
		echo '</tbody></table>';
	}
	if ( ! empty( $rep['roles']['logo']['url'] ) ) { echo '<p>Logo imported to Media: <a href="'. esc_url( $rep['roles']['logo']['url'] ). '" target="_blank" rel="noopener">open</a>. Plugin 0.2.6 writes it to Customizer > Layout > Site (Logo, Inverse logo, Logo Text) and Settings > Favicon (favicon PNG and touch icon) when those files were in the ZIP. Confirm the header at 1440px and 375px.</p>'; }
	if ( ! empty( $rep['manual'] ) ) { echo '<ul style="list-style:disc;margin-left:18px">'; foreach ( (array) $rep['manual'] as $x ) { echo '<li>'. esc_html( $x ). '</li>'; } echo '</ul>'; }
	if ( ! empty( $rep['pages'] ) ) {
		echo '<p>Pages: ';
		foreach ( $rep['pages'] as $k => $pid ) { printf( '<a href="%s" target="_blank" rel="noopener">%s</a> &nbsp; ', esc_url( get_permalink( (int) $pid ) ), esc_html( $k ) ); }
		echo '</p>';
	}
}

/* ------------------------------------------------------------------ YOOtheme logo / favicon (0.2.5) */
/**
 * Tight sanitizer for a generated favicon SVG. Only simple shape tags, no scripts,
 * no external refs, no style blocks. Used so the import can set favicon_svg without
 * an SVG upload plugin (WordPress blocks SVG in media_handle_sideload).
 */
function kwd_imp_sanitize_svg( $xml ) {
	if ( ! is_string( $xml ) || '' === $xml || strlen( $xml ) > 200000 ) { return ''; }
	if ( preg_match( '/<!ENTITY|<!DOCTYPE|<\?php|<script|<foreignObject|<style|javascript:|data:/i', $xml ) ) { return ''; }
	if ( preg_match( '/\bon[a-z]+\s*=/i', $xml ) ) { return ''; }
	if ( PHP_VERSION_ID < 80000 && function_exists( 'libxml_disable_entity_loader' ) ) {
		libxml_disable_entity_loader( true ); // phpcs:ignore PHPCompatibility.FunctionUse.RemovedFunctions.libxml_disable_entity_loaderDeprecated
	}
	$prev = libxml_use_internal_errors( true );
	$dom  = new DOMDocument();
	$ok   = $dom->loadXML( $xml, LIBXML_NONET );
	$has_dtd = (bool) $dom->doctype;
	libxml_clear_errors();
	libxml_use_internal_errors( $prev );
	if ( ! $ok || $has_dtd || ! $dom->documentElement || 'svg' !== strtolower( $dom->documentElement->tagName ) ) { return ''; }
	$allowed = array( 'svg' => 1, 'g' => 1, 'path' => 1, 'title' => 1, 'desc' => 1, 'rect' => 1, 'circle' => 1, 'ellipse' => 1, 'line' => 1, 'polyline' => 1, 'polygon' => 1 );
	$allowed_attr = array( 'viewbox' => 1, 'xmlns' => 1, 'width' => 1, 'height' => 1, 'fill' => 1, 'fill-rule' => 1, 'd' => 1, 'x' => 1, 'y' => 1, 'cx' => 1, 'cy' => 1, 'r' => 1, 'rx' => 1, 'ry' => 1, 'x1' => 1, 'y1' => 1, 'x2' => 1, 'y2' => 1, 'points' => 1, 'transform' => 1, 'role' => 1, 'aria-label' => 1 );
	$walk = function ( $node ) use ( &$walk, $allowed, $allowed_attr ) {
		if ( XML_ELEMENT_NODE === $node->nodeType ) {
			if ( ! isset( $allowed[ strtolower( $node->tagName ) ] ) ) {
				if ( $node->parentNode ) { $node->parentNode->removeChild( $node ); }
				return;
			}
			if ( $node->hasAttributes() ) {
				$remove = array();
				foreach ( $node->attributes as $attr ) {
					$n = strtolower( $attr->name );
					$v = (string) $attr->value;
					if ( 'xmlns' === $n ) {
						if ( 'http://www.w3.org/2000/svg' !== $v ) { $remove[] = $attr->name; }
						continue;
					}
					if ( 'xmlns:xlink' === $n ) {
						if ( 'http://www.w3.org/1999/xlink' !== $v ) { $remove[] = $attr->name; }
						continue;
					}
					if ( ! isset( $allowed_attr[ $n ] ) || 0 === strpos( $n, 'on' ) || false !== strpos( $n, ':' ) ) { $remove[] = $attr->name; continue; }
					if ( preg_match( '/url\s*\(|javascript:|data:|https?:/i', $v ) ) { $remove[] = $attr->name; }
				}
				foreach ( $remove as $n ) { $node->removeAttribute( $n ); }
			}
		}
		if ( $node->hasChildNodes() ) {
			$children = array();
			foreach ( $node->childNodes as $c ) { $children[] = $c; }
			foreach ( $children as $c ) { $walk( $c ); }
		}
	};
	$walk( $dom->documentElement );
	$out = $dom->saveXML();
	return is_string( $out ) ? $out : '';
}
function kwd_imp_sideload_svg( $src, $alt ) {
	$clean = kwd_imp_sanitize_svg( (string) file_get_contents( $src ) );
	if ( '' === $clean ) { return new WP_Error( 'svg', 'SVG failed sanitization (only a simple generated favicon SVG is allowed).' ); }
	$u = wp_upload_dir();
	if ( ! empty( $u['error'] ) ) { return new WP_Error( 'svg', (string) $u['error'] ); }
	$name = sanitize_file_name( basename( $src ) );
	if ( ! preg_match( '~\.svg$~i', $name ) ) { $name .= '.svg'; }
	$chk = wp_check_filetype( $name, array( 'svg' => 'image/svg+xml' ) );
	if ( empty( $chk['type'] ) || 'image/svg+xml' !== $chk['type'] ) { return new WP_Error( 'svg', 'SVG type not accepted.' ); }
	$dest = trailingslashit( $u['path'] ). wp_unique_filename( $u['path'], $name );
	if ( false === file_put_contents( $dest, $clean ) ) { return new WP_Error( 'svg', 'Could not write the sanitized SVG.' ); }
	$aid = wp_insert_attachment( array(
		'post_mime_type' => $chk['type'],
		'post_title'     => $alt ? sanitize_text_field( $alt ) : pathinfo( $name, PATHINFO_FILENAME ),
		'post_content'   => '',
		'post_status'    => 'inherit',
	), $dest, 0, true );
	if ( is_wp_error( $aid ) ) { @unlink( $dest ); return $aid; } // phpcs:ignore WordPress.PHP.NoSilencedErrors
	return $aid;
}
function kwd_imp_set_cfg_path( array &$cfg, $dotted, $value ) {
	$parts = explode( '.', $dotted );
	$ref   =& $cfg;
	$last  = array_pop( $parts );
	foreach ( $parts as $p ) {
		if ( ! isset( $ref[ $p ] ) || ! is_array( $ref[ $p ] ) ) { $ref[ $p ] = array(); }
		$ref =& $ref[ $p ];
	}
	$ref[ $last ] = $value;
}
function kwd_imp_yootheme_rel( $url ) {
	$rel = $url ? ltrim( (string) str_replace( trailingslashit( home_url() ), '', $url ), '/' ) : '';
	if ( 0 === strpos( $rel, 'http' ) ) { $rel = ltrim( (string) wp_parse_url( $url, PHP_URL_PATH ), '/' ); }
	return $rel;
}
/** Merge logo / favicon fields into theme_mod 'config'. Does not write Style colors or Less. */
function kwd_imp_apply_yootheme_logo( &$job ) {
	$roles = isset( $job['roles'] ) && is_array( $job['roles'] ) ? $job['roles'] : array();
	$yl    = isset( $job['manifest']['yootheme_logo'] ) && is_array( $job['manifest']['yootheme_logo'] ) ? $job['manifest']['yootheme_logo'] : array();
	if ( empty( $roles['logo']['url'] ) && empty( $yl['text'] ) ) { return array(); }
	$raw = get_theme_mod( 'config', null );
	$leave = 'WARNING: YOOtheme theme_mod config was missing or not valid JSON. Logo, favicon and touch icon were not written; the theme config was left untouched. Set the logo in Customizer > Layout > Site and the favicon / touch icon in Settings > Favicon.';
	if ( is_array( $raw ) ) { $cfg = $raw; }
	elseif ( is_string( $raw ) && '' !== trim( $raw ) ) {
		$cfg = json_decode( $raw, true );
		if ( ! is_array( $cfg ) ) { $log[] = $leave; return $log; }
	} else { $log[] = $leave; return $log; }
	$set = array();
	if ( ! empty( $yl['text'] ) ) { kwd_imp_set_cfg_path( $cfg, 'logo.text', sanitize_text_field( (string) $yl['text'] ) ); $set[] = 'Logo Text'; }
	$map = array(
		'logo'                 => 'logo.image',
		'logo_inverse'         => 'logo.image_inverse',
		'logo_mobile'          => 'logo.image_mobile',
		'logo_mobile_inverse'  => 'logo.image_mobile_inverse',
		'favicon'              => 'favicon',
		'favicon_svg'          => 'favicon_svg',
		'touchicon'            => 'touchicon',
	);
	foreach ( $map as $role => $path ) {
		if ( empty( $roles[ $role ]['url'] ) ) { continue; }
		$rel = kwd_imp_yootheme_rel( $roles[ $role ]['url'] );
		if ( ! $rel ) { continue; }
		kwd_imp_set_cfg_path( $cfg, $path, $rel ); $set[] = $path;
	}
	if ( ! empty( $roles['logo']['url'] ) ) {
		if ( ! empty( $yl['image_width'] ) ) { kwd_imp_set_cfg_path( $cfg, 'logo.image_width', absint( $yl['image_width'] ) ); }
		if ( ! empty( $yl['image_height'] ) ) { kwd_imp_set_cfg_path( $cfg, 'logo.image_height', absint( $yl['image_height'] ) ); }
	}
	if ( ! empty( $roles['logo_mobile']['url'] ) ) {
		kwd_imp_set_cfg_path( $cfg, 'logo.image_mobile_width', absint( isset( $yl['image_mobile_width'] ) ? $yl['image_mobile_width'] : 32 ) );
		kwd_imp_set_cfg_path( $cfg, 'logo.image_mobile_height', absint( isset( $yl['image_mobile_height'] ) ? $yl['image_mobile_height'] : 32 ) );
	}
	$encoded = wp_json_encode( $cfg, JSON_UNESCAPED_SLASHES );
	if ( ! $encoded ) { return array( 'WARNING: could not write the YOOtheme logo settings (JSON encode failed). Set them in Customizer > Site.' ); }
	set_theme_mod( 'config', $encoded );
	return array( 'YOOtheme Layout > Site and Settings > Favicon updated: '. implode( ', ', $set ). '. Style colors were left unchanged.' );
}

/* ------------------------------------------------------------------ YOOtheme style / Less (0.2.6) */
/**
 * Extra snapshot of theme_mod config as option kwd_imp_config_backup_<timestamp>.
 * The import backup already stores theme_config for Restore; this is a second copy.
 * Keeps the five newest rows.
 */
function kwd_imp_backup_theme_config_option() {
	$raw = get_theme_mod( 'config', null );
	if ( ! is_string( $raw ) && ! is_array( $raw ) ) { $raw = ( null === $raw ) ? '' : wp_json_encode( $raw ); }
	if ( is_array( $raw ) ) { $raw = wp_json_encode( $raw, JSON_UNESCAPED_SLASHES ); }
	$key = 'kwd_imp_config_backup_'. gmdate( 'YmdHis' ). '_'. bin2hex( random_bytes( 2 ) );
	update_option( $key, is_string( $raw ) ? $raw : '', false );
	$idx = get_option( 'kwd_imp_config_backup_index', array() );
	if ( ! is_array( $idx ) ) { $idx = array(); }
	$idx[] = $key;
	while ( count( $idx ) > 5 ) {
		$old = array_shift( $idx );
		if ( is_string( $old ) && 0 === strpos( $old, 'kwd_imp_config_backup_' ) ) { delete_option( $old ); }
	}
	update_option( 'kwd_imp_config_backup_index', $idx, false );
	return $key;
}

function kwd_imp_style_id_ok( $id ) {
	return is_string( $id ) && (bool) preg_match( '/^[a-z0-9-]+(?::[a-z0-9-]+)?$/', $id );
}

/** Keys become @name; values must be a single Less value (no braces / statements). */
function kwd_imp_normalize_less_map( $arr ) {
	if ( ! is_array( $arr ) ) { return array(); }
	$out = array();
	foreach ( $arr as $k => $v ) {
		if ( ! is_string( $k ) || ! is_scalar( $v ) ) { continue; }
		$name = $k;
		if ( 0 !== strpos( $name, '@' ) ) { $name = '@'. $name; }
		if ( ! preg_match( '/^@[A-Za-z0-9-]+$/', $name ) ) { continue; }
		$val = trim( (string) $v );
		if ( '' === $val || strlen( $val ) > 400 ) { continue; }
		if ( preg_match( '/[;{}]|\/\//', $val ) ) { continue; }
		$out[ $name ] = $val;
	}
	return $out;
}

function kwd_imp_sanitize_custom_less( $less ) {
	if ( ! is_string( $less ) || '' === $less || strlen( $less ) > 200000 ) { return ''; }
	if ( preg_match( '/<\?php|<script|javascript:|data:|expression\s*\(/i', $less ) ) { return ''; }
	if ( preg_match( '/@(import|plugin)\b/i', $less ) ) { return ''; }
	return $less;
}

/**
 * Concatenate custom Less from the manifest and/or style/*.less in the staged ZIP.
 * Color assignments belong in config.less (style_values), not here.
 */
function kwd_imp_read_custom_less( $job, &$warnings = null ) {
	if ( ! is_array( $warnings ) ) { $warnings = array(); }
	$m = isset( $job['manifest'] ) && is_array( $job['manifest'] ) ? $job['manifest'] : array();
	$parts = array();
	if ( ! empty( $m['custom_less'] ) && is_string( $m['custom_less'] ) ) {
		$raw = $m['custom_less'];
		$clean = kwd_imp_sanitize_custom_less( str_replace( "\r\n", "\n", $raw ) );
		if ( '' === $clean ) { $warnings[] = 'WARNING: manifest custom_less was rejected by the Less sanitizer and was not written.'; }
		else { $parts[] = $clean; }
	}
	$files = array();
	if ( ! empty( $m['custom_less_files'] ) && is_array( $m['custom_less_files'] ) ) {
		$files = $m['custom_less_files'];
	} else {
		$files = array( 'style/kwd-starter-base.less', 'style/style-look.less' );
	}
	$stage = isset( $job['stage'] ) ? (string) $job['stage'] : '';
	foreach ( $files as $rel ) {
		if ( ! is_string( $rel ) || ! preg_match( '~^style/[A-Za-z0-9._-]+\.less$~i', $rel ) ) { continue; }
		$path = $stage. '/'. $rel;
		if ( ! $stage || ! is_readable( $path ) ) { continue; }
		$clean = kwd_imp_sanitize_custom_less( str_replace( "\r\n", "\n", (string) file_get_contents( $path ) ) );
		if ( '' === $clean ) { $warnings[] = 'WARNING: staged '. $rel. ' was rejected by the Less sanitizer and was not written.'; }
		else { $parts[] = $clean; }
	}
	$block = '';
	foreach ( $parts as $p ) {
		$block .= ( '' === $block ? '' : "\n\n" ). trim( $p ). "\n";
	}
	return kwd_imp_sanitize_custom_less( $block );
}

/** Replace a previously written KWD block, or append one. Site-specific Less outside the markers is kept. */
function kwd_imp_merge_custom_less( $existing, $block ) {
	$existing = is_string( $existing ) ? $existing : '';
	$block = is_string( $block ) ? trim( $block ) : '';
	if ( '' === $block ) { return $existing; }
	$wrapped = KWD_IMP_LESS_BEGIN. "\n". $block. "\n". KWD_IMP_LESS_END;
	$begin = KWD_IMP_LESS_BEGIN;
	$end   = KWD_IMP_LESS_END;
	$pos = strpos( $existing, $begin );
	if ( false === $pos ) {
		$prefix = rtrim( $existing );
		$suffix = '';
	} else {
		$endpos = strpos( $existing, $end, $pos );
		$prefix = rtrim( substr( $existing, 0, $pos ) );
		$suffix = ( false === $endpos ) ? '' : ltrim( substr( $existing, $endpos + strlen( $end ) ) );
	}
	$out = ( '' === $prefix ? '' : $prefix. "\n\n" ). $wrapped. "\n";
	if ( '' !== $suffix ) { $out .= "\n". $suffix; if ( "\n" !== substr( $out, -1 ) ) { $out .= "\n"; } }
	return $out;
}

/**
 * Merge style id, Less variable values and custom Less into theme_mod 'config'.
 * Same decode guard as 0.2.5: never write if the existing config is missing or invalid.
 * Does not compile CSS (YOOtheme compiles in the Customizer and POSTs the result).
 */
function kwd_imp_apply_yootheme_style( &$job ) {
	$m  = isset( $job['manifest'] ) && is_array( $job['manifest'] ) ? $job['manifest'] : array();
	$ys = isset( $m['yootheme_style'] ) ? $m['yootheme_style'] : array();
	$style_id = '';
	if ( is_array( $ys ) && ! empty( $ys['id'] ) ) { $style_id = (string) $ys['id']; }
	elseif ( is_string( $ys ) ) { $style_id = $ys; }
	$style_id = strtolower( trim( $style_id ) );
	$log = array();
	if ( $style_id && ! kwd_imp_style_id_ok( $style_id ) ) {
		$log[] = 'WARNING: bundle style id "'. $style_id. '" is not a valid YOOtheme style id (expected name or name:variant). The style id was not written; Less values and custom Less will still be merged if present.';
		$style_id = '';
	}

	$vals = array();
	if ( isset( $m['style_values'] ) && is_array( $m['style_values'] ) ) {
		$vals = isset( $m['style_values']['less'] ) && is_array( $m['style_values']['less'] ) ? $m['style_values']['less'] : $m['style_values'];
	}
	$vals = kwd_imp_normalize_less_map( $vals );
	$less_warnings = array();
	$custom = kwd_imp_read_custom_less( $job, $less_warnings );
	if ( $less_warnings ) { $log = array_merge( $log, $less_warnings ); }
	if ( ! $style_id && ! $vals && '' === $custom ) { return $log; }

	$raw = get_theme_mod( 'config', null );
	$leave = 'WARNING: YOOtheme theme_mod config was missing or not valid JSON. Style id, Less values and custom Less were not written; the theme config was left untouched. Set them in the YOOtheme Customizer.';
	if ( is_array( $raw ) ) { $cfg = $raw; }
	elseif ( is_string( $raw ) && '' !== trim( $raw ) ) {
		$cfg = json_decode( $raw, true );
		if ( ! is_array( $cfg ) ) { return array( $leave ); }
	} else { return array( $leave ); }

	$set = array();
	if ( $style_id ) { $cfg['style'] = $style_id; $set[] = 'style='. $style_id; }
	if ( $vals ) {
		$have = isset( $cfg['less'] ) && is_array( $cfg['less'] ) ? $cfg['less'] : array();
		$cfg['less'] = array_merge( $have, $vals );
		$set[] = count( $vals ). ' Less variable(s)';
	}
	if ( '' !== $custom ) {
		$prev = isset( $cfg['custom_less'] ) ? (string) $cfg['custom_less'] : '';
		$cfg['custom_less'] = kwd_imp_merge_custom_less( $prev, $custom );
		$set[] = 'custom Less';
	}
	if ( ! $set ) { return array(); }

	$encoded = wp_json_encode( $cfg, JSON_UNESCAPED_SLASHES );
	if ( ! $encoded ) { $log[] = 'WARNING: could not write the YOOtheme style settings (JSON encode failed). Set them in the Customizer.'; return $log; }
	set_theme_mod( 'config', $encoded );
	$job['style_applied'] = true;
	$job['style_id'] = $style_id;
	$cust = admin_url( 'admin-ajax.php?action=yootheme&yootheme=customizer' );
	$log[] = 'YOOtheme style settings updated: '. implode( ', ', $set ). '. Front-end CSS is unchanged until you open the YOOtheme Customizer ('.$cust.') > Style and click Recompile style (or Save) once. Style colors in the theme config were merged as Less variables; base Less was not given hard-coded hex.';
	return $log;
}
