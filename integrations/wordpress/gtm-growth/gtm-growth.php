<?php
/**
 * Plugin Name:       GTM Growth
 * Plugin URI:        https://gtm.kayroslab.com
 * Description:       Connect your WordPress site to a GTM Growth workspace with scoped authorization, consent-aware GTM/GA4 tracking, white-label display, and clean uninstall revocation.
 * Version:           1.0.0
 * Requires at least: 6.0
 * Requires PHP:      8.0
 * Author:            KayrosLab
 * Author URI:        https://gtm.kayroslab.com
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       gtm-growth
 * Domain Path:       /languages
 *
 * @package GTM_Growth
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'GTM_GROWTH_VERSION', '1.0.0' );
define( 'GTM_GROWTH_MIN_WP', '6.0' );
define( 'GTM_GROWTH_MIN_PHP', '8.0' );
define( 'GTM_GROWTH_PLUGIN_FILE', __FILE__ );
define( 'GTM_GROWTH_PLUGIN_DIR', plugin_dir_path( __FILE__ ) );
define( 'GTM_GROWTH_PLUGIN_URL', plugin_dir_url( __FILE__ ) );
define( 'GTM_GROWTH_OPTION_KEY', 'gtm_growth_settings' );
define( 'GTM_GROWTH_TOKEN_OPTION', 'gtm_growth_workspace_token' );
define( 'GTM_GROWTH_STATUS_OPTION', 'gtm_growth_connection_status' );
define( 'GTM_GROWTH_HEARTBEAT_HOOK', 'gtm_growth_heartbeat_event' );

require_once GTM_GROWTH_PLUGIN_DIR . 'includes/class-gtm-growth-api.php';
require_once GTM_GROWTH_PLUGIN_DIR . 'includes/class-gtm-growth-frontend.php';
require_once GTM_GROWTH_PLUGIN_DIR . 'includes/class-gtm-growth-admin.php';

/**
 * Default plugin settings.
 *
 * @return array<string, mixed>
 */
function gtm_growth_default_settings() {
	return array(
		'api_base_url'          => 'https://gtm.kayroslab.com',
		'gtm_container_id'      => '',
		'ga4_measurement_id'    => '',
		'consent_mode'          => 'wait_for_consent',
		'white_label_enabled'   => false,
		'white_label_name'      => '',
		'white_label_color'     => '#2563eb',
		'dashboard_widget'      => true,
		'report_embed_url'      => '',
	);
}

/**
 * Retrieve sanitized plugin settings merged with defaults.
 *
 * @return array<string, mixed>
 */
function gtm_growth_get_settings() {
	$stored = get_option( GTM_GROWTH_OPTION_KEY, array() );
	if ( ! is_array( $stored ) ) {
		$stored = array();
	}
	return wp_parse_args( $stored, gtm_growth_default_settings() );
}

/**
 * Load translations for the gtm-growth text domain.
 *
 * @return void
 */
function gtm_growth_load_textdomain() {
	load_plugin_textdomain(
		'gtm-growth',
		false,
		dirname( plugin_basename( __FILE__ ) ) . '/languages'
	);
}
add_action( 'init', 'gtm_growth_load_textdomain' );

/**
 * Activation hook: ensure defaults exist and schedule periodic heartbeat.
 *
 * @return void
 */
function gtm_growth_activate() {
	if ( version_compare( PHP_VERSION, GTM_GROWTH_MIN_PHP, '<' ) ) {
		deactivate_plugins( plugin_basename( __FILE__ ) );
		wp_die(
			esc_html__( 'GTM Growth requires PHP 8.0 or higher.', 'gtm-growth' ),
			esc_html__( 'Plugin Activation Error', 'gtm-growth' ),
			array( 'back_link' => true )
		);
	}

	if ( false === get_option( GTM_GROWTH_OPTION_KEY ) ) {
		add_option( GTM_GROWTH_OPTION_KEY, gtm_growth_default_settings(), '', false );
	}

	if ( ! wp_next_scheduled( GTM_GROWTH_HEARTBEAT_HOOK ) ) {
		wp_schedule_event( time() + HOUR_IN_SECONDS, 'twicedaily', GTM_GROWTH_HEARTBEAT_HOOK );
	}
}
register_activation_hook( __FILE__, 'gtm_growth_activate' );

/**
 * Deactivation hook: clear scheduled heartbeat cron.
 *
 * @return void
 */
function gtm_growth_deactivate() {
	$timestamp = wp_next_scheduled( GTM_GROWTH_HEARTBEAT_HOOK );
	if ( $timestamp ) {
		wp_unschedule_event( $timestamp, GTM_GROWTH_HEARTBEAT_HOOK );
	}
}
register_deactivation_hook( __FILE__, 'gtm_growth_deactivate' );

/**
 * Scheduled heartbeat callback.
 *
 * @return void
 */
function gtm_growth_run_heartbeat() {
	$api = new GTM_Growth_API();
	$api->send_heartbeat();
}
add_action( GTM_GROWTH_HEARTBEAT_HOOK, 'gtm_growth_run_heartbeat' );

/**
 * Boot admin and frontend components.
 *
 * @return void
 */
function gtm_growth_bootstrap() {
	$api      = new GTM_Growth_API();
	$frontend = new GTM_Growth_Frontend();
	$frontend->register();

	if ( is_admin() ) {
		$admin = new GTM_Growth_Admin( $api );
		$admin->register();
	}
}
add_action( 'plugins_loaded', 'gtm_growth_bootstrap' );
