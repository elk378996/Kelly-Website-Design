<?php
/** Optional WP-CLI commands (everything here is also on Tools > KWD Starter). */
if ( ! defined( 'ABSPATH' ) || ! defined( 'WP_CLI' ) ) { exit; }

class KWD_Starter_Block_Command {
	/**
	 * Add one exact email address to the blocklist.
	 *
	 * ## OPTIONS
	 * <email>
	 * [--preview_site=<site>]
	 * [--reason=<text>]
	 * [--added_et=<iso>]
	 */
	public function add( $args, $assoc ) {
		$res = kwd_sb_add( $args[0], isset( $assoc['preview_site'] ) ? $assoc['preview_site'] : '', isset( $assoc['reason'] ) ? $assoc['reason'] : '', isset( $assoc['added_et'] ) ? $assoc['added_et'] : '' );
		true === $res ? WP_CLI::success( 'Added '. kwd_sb_normalize( $args[0] ) ) : WP_CLI::warning( 'Not added ('. $res. '): '. $args[0] );
	}
	/**
	 * Remove an address (matched after normalization).
	 *
	 * ## OPTIONS
	 * <email>
	 */
	public function remove( $args ) {
		kwd_sb_remove( $args[0] ) ? WP_CLI::success( 'Removed '. kwd_sb_normalize( $args[0] ) ) : WP_CLI::warning( 'Not on the blocklist: '. $args[0] );
	}
	/**
	 * List the blocklist. Columns: email, preview_site, added_et, reason.
	 *
	 * ## OPTIONS
	 * [--format=<format>]
	 * : table, json or csv. Default table.
	 *
	 * @subcommand list
	 */
	public function list_( $args, $assoc ) {
		\WP_CLI\Utils\format_items( isset( $assoc['format'] ) ? $assoc['format'] : 'table', array_values( kwd_sb_list() ), KWD_SB_COLUMNS );
	}
}
class KWD_Starter_Allow_Command {
	/**
	 * Allowlist an address: it is never blocked.
	 *
	 * ## OPTIONS
	 * <email>
	 */
	public function add( $args ) {
		$n = kwd_sb_normalize( $args[0] ); $l = kwd_sb_allow_list();
		if ( ! is_email( $n ) ) { WP_CLI::error( 'Not an email address: '. $args[0] ); }
		if ( ! in_array( $n, $l, true ) ) { $l[] = $n; update_option( 'kwd_starter_allowlist', array_values( $l ), false ); }
		WP_CLI::success( 'Allowlisted '. $n );
	}
	/**
	 * Remove an address from the allowlist.
	 *
	 * ## OPTIONS
	 * <email>
	 */
	public function remove( $args ) {
		update_option( 'kwd_starter_allowlist', array_values( array_diff( kwd_sb_allow_list(), array( kwd_sb_normalize( $args[0] ) ) ) ), false );
		WP_CLI::success( 'Removed from allowlist: '. kwd_sb_normalize( $args[0] ) );
	}
	/**
	 * List allowlisted addresses.
	 *
	 * @subcommand list
	 */
	public function list_( $args, $assoc ) {
		\WP_CLI\Utils\format_items( 'table', array_map( function ( $e ) { return array( 'email' => $e ); }, kwd_sb_allow_list() ), array( 'email' ) );
	}
}
WP_CLI::add_command( 'kwd-starter block', 'KWD_Starter_Block_Command' );
WP_CLI::add_command( 'kwd-starter allow', 'KWD_Starter_Allow_Command' );
