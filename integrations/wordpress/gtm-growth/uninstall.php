<?php
/**
 * Uninstall handler for GTM Growth.
 * Revokes the workspace token on the server (best-effort) and deletes all plugin options.
 *
 * @package GTM_Growth
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

if ( ! defined( 'GTM_GROWTH_VERSION' ) ) {
	define( 'GTM_GROWTH_VERSION', '1.0.0' );
}
if ( ! defined( 'GTM_GROWTH_OPTION_KEY' ) ) {
	define( 'GTM_GROWTH_OPTION_KEY', 'gtm_growth_settings' );
}
if ( ! defined( 'GTM_GROWTH_TOKEN_OPTION' ) ) {
	define( 'GTM_GROWTH_TOKEN_OPTION', 'gtm_growth_workspace_token' );
}
if ( ! defined( 'GTM_GROWTH_STATUS_OPTION' ) ) {
	define( 'GTM_GROWTH_STATUS_OPTION', 'gtm_growth_connection_status' );
}
if ( ! defined( 'GTM_GROWTH_HEARTBEAT_HOOK' ) ) {
	define( 'GTM_GROWTH_HEARTBEAT_HOOK', 'gtm_growth_heartbeat_event' );
}

require_once __DIR__ . '/includes/class-gtm-growth-api.php';

/**
 * Fallback helper when plugin bootstrap is not loaded during uninstall.
 *
 * @return array<string, mixed>
 */
if ( ! function_exists( 'gtm_growth_get_settings' ) ) {
	function gtm_growth_get_settings() {
		$stored = get_option( GTM_GROWTH_OPTION_KEY, array() );
		return is_array( $stored ) ? $stored : array( 'api_base_url' => 'https://gtm.kayroslab.com' );
	}
}

$gtm_growth_api = new GTM_Growth_API();
$gtm_growth_api->disconnect( true );

delete_option( GTM_GROWTH_OPTION_KEY );
delete_option( GTM_GROWTH_TOKEN_OPTION );
delete_option( GTM_GROWTH_STATUS_OPTION );
delete_transient( 'gtm_growth_last_notice' );

$gtm_growth_next = wp_next_scheduled( GTM_GROWTH_HEARTBEAT_HOOK );
if ( $gtm_growth_next ) {
	wp_unschedule_event( $gtm_growth_next, GTM_GROWTH_HEARTBEAT_HOOK );
}
