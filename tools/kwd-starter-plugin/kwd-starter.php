<?php
/**
 * Plugin Name:       KWD Starter (countdown + blocklist)
 * Description:       72-hour countdown emails for the free starter preview, a "refund due" flag at expiry (never an automatic refund), and an exact-email blocklist. Settings live under Tools > KWD Starter; a client bundle ZIP is applied under Tools > KWD Starter Import. Safe by default: the kill switch and test mode are ON until someone turns them off.
 * Version:           0.2.6
 * Author:            Kelly Website Design
 * Author URI:        https://kellywebsitedesign.com
 * License:           GPL-2.0-or-later
 * Text Domain:       kwd-starter
 * Requires at least: 5.8
 * Requires PHP:      7.4
 */
if ( ! defined( 'ABSPATH' ) ) { exit; }

define( 'KWD_STARTER_VERSION', '0.2.6' );
define( 'KWD_STARTER_DIR', plugin_dir_path( __FILE__ ) );

require_once KWD_STARTER_DIR. 'includes/helpers.php';
require_once KWD_STARTER_DIR. 'includes/blocklist.php';
require_once KWD_STARTER_DIR. 'includes/domain.php';      // live domain availability (RDAP) for the request form
require_once KWD_STARTER_DIR. 'includes/countdown.php';   // reads templates/kwd-starter-countdown-templates.json
if ( is_admin() ) { require_once KWD_STARTER_DIR. 'includes/admin.php'; require_once KWD_STARTER_DIR. 'includes/import.php'; }
if ( defined( 'WP_CLI' ) && WP_CLI ) { require_once KWD_STARTER_DIR. 'includes/cli.php'; }

register_activation_hook( __FILE__, 'kwd_starter_activate' );
register_deactivation_hook( __FILE__, 'kwd_starter_deactivate' );
