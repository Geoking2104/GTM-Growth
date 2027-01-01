<?php
/**
 * GTM Growth API client for scoped workspace authorization and heartbeats.
 *
 * @package GTM_Growth
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class GTM_Growth_API {

	/**
	 * Validate and normalize the GTM Growth API base URL.
	 * Rejects non-HTTPS endpoints except explicit local development hosts.
	 *
	 * @param string $raw_url Raw URL input.
	 * @return string|WP_Error
	 */
	public static function validate_api_url( $raw_url ) {
		$url = trim( (string) $raw_url );
		if ( '' === $url ) {
			return new WP_Error(
				'gtm_growth_invalid_url',
				__( 'Please enter a valid HTTPS GTM Growth server URL.', 'gtm-growth' )
			);
		}

		$parsed = wp_parse_url( $url );
		if ( ! is_array( $parsed ) || empty( $parsed['scheme'] ) || empty( $parsed['host'] ) ) {
			return new WP_Error(
				'gtm_growth_invalid_url',
				__( 'The GTM Growth server URL is malformed.', 'gtm-growth' )
			);
		}

		$scheme = strtolower( (string) $parsed['scheme'] );
		$host   = strtolower( (string) $parsed['host'] );
		$local  = in_array( $host, array( 'localhost', '127.0.0.1' ), true );

		if ( 'https' !== $scheme && ! ( 'http' === $scheme && $local ) ) {
			return new WP_Error(
				'gtm_growth_https_required',
				__( 'The GTM Growth server URL must use HTTPS.', 'gtm-growth' )
			);
		}

		if ( ! empty( $parsed['user'] ) || ! empty( $parsed['pass'] ) ) {
			return new WP_Error(
				'gtm_growth_invalid_url',
				__( 'Credentials must not be embedded in the server URL.', 'gtm-growth' )
			);
		}

		$port = isset( $parsed['port'] ) ? ':' . (int) $parsed['port'] : '';
		return $scheme . '://' . $host . $port;
	}

	/**
	 * Build the safe telemetry payload sent to connect/heartbeat endpoints.
	 * Never includes user PII, cookies, or secrets.
	 *
	 * @return array<string, mixed>
	 */
	public function build_site_payload() {
		global $wp_version;
		$settings = gtm_growth_get_settings();

		return array(
			'siteUrl'       => home_url( '/' ),
			'siteName'      => wp_strip_all_tags( get_bloginfo( 'name' ) ),
			'wpVersion'     => isset( $wp_version ) ? (string) $wp_version : 'unknown',
			'phpVersion'    => PHP_MAJOR_VERSION . '.' . PHP_MINOR_VERSION . '.' . PHP_RELEASE_VERSION,
			'pluginVersion' => GTM_GROWTH_VERSION,
			'consentMode'   => (string) $settings['consent_mode'],
			'gtmConfigured' => '' !== trim( (string) $settings['gtm_container_id'] ),
			'ga4Configured' => '' !== trim( (string) $settings['ga4_measurement_id'] ),
			'whiteLabel'    => (bool) $settings['white_label_enabled'],
		);
	}

	/**
	 * Send an authenticated POST request to the GTM Growth WordPress API.
	 *
	 * @param string               $endpoint Relative endpoint path (e.g. /connect).
	 * @param array<string, mixed> $payload  JSON body payload.
	 * @param string|null          $token    Optional explicit token override.
	 * @return array<string, mixed>|WP_Error
	 */
	public function post( $endpoint, $payload = array(), $token = null ) {
		$settings = gtm_growth_get_settings();
		$base_url = self::validate_api_url( $settings['api_base_url'] );
		if ( is_wp_error( $base_url ) ) {
			return $base_url;
		}

		$bearer = null !== $token ? trim( (string) $token ) : trim( (string) get_option( GTM_GROWTH_TOKEN_OPTION, '' ) );
		if ( '' === $bearer ) {
			return new WP_Error(
				'gtm_growth_missing_token',
				__( 'No workspace token is configured.', 'gtm-growth' )
			);
		}

		$url      = $base_url . '/api/integrations/wordpress' . $endpoint;
		$response = wp_remote_post(
			$url,
			array(
				'timeout'     => 10,
				'redirection' => 0,
				'sslverify'   => 0 === strpos( $base_url, 'https://' ),
				'headers'     => array(
					'Authorization'               => 'Bearer ' . $bearer,
					'Content-Type'                => 'application/json; charset=utf-8',
					'Accept'                      => 'application/json',
					'X-GTM-Growth-Plugin-Version' => GTM_GROWTH_VERSION,
				),
				'body'        => wp_json_encode( $payload ),
			)
		);

		if ( is_wp_error( $response ) ) {
			return $response;
		}

		$code = (int) wp_remote_retrieve_response_code( $response );
		$body = json_decode( (string) wp_remote_retrieve_body( $response ), true );
		if ( ! is_array( $body ) ) {
			$body = array();
		}

		if ( $code < 200 || $code >= 300 ) {
			$message = isset( $body['error'] ) && is_string( $body['error'] )
				? $body['error']
				: sprintf(
					/* translators: %d: HTTP status code */
					__( 'GTM Growth API returned HTTP %d.', 'gtm-growth' ),
					$code
				);
			return new WP_Error( 'gtm_growth_http_' . $code, $message, array( 'status' => $code ) );
		}

		return $body;
	}

	/**
	 * Verify a workspace token and register this WordPress site.
	 *
	 * @param string $token Raw workspace token.
	 * @return array<string, mixed>|WP_Error
	 */
	public function connect( $token ) {
		$result = $this->post( '/connect', $this->build_site_payload(), $token );
		if ( is_wp_error( $result ) ) {
			return $result;
		}

		update_option( GTM_GROWTH_TOKEN_OPTION, trim( (string) $token ), false );
		$status = array(
			'connected'       => true,
			'workspaceName'   => isset( $result['workspace']['name'] ) ? sanitize_text_field( (string) $result['workspace']['name'] ) : '',
			'scopes'          => isset( $result['scopes'] ) && is_array( $result['scopes'] ) ? array_map( 'sanitize_text_field', $result['scopes'] ) : array(),
			'siteId'          => isset( $result['site']['id'] ) ? sanitize_text_field( (string) $result['site']['id'] ) : '',
			'lastHeartbeatAt' => gmdate( 'c' ),
			'compatibility'   => isset( $result['compatibility']['status'] ) ? sanitize_text_field( (string) $result['compatibility']['status'] ) : 'compatible',
		);
		update_option( GTM_GROWTH_STATUS_OPTION, $status, false );

		return $result;
	}

	/**
	 * Send a periodic health/status heartbeat if connected.
	 *
	 * @return array<string, mixed>|WP_Error
	 */
	public function send_heartbeat() {
		$token = trim( (string) get_option( GTM_GROWTH_TOKEN_OPTION, '' ) );
		if ( '' === $token ) {
			return new WP_Error( 'gtm_growth_not_connected', __( 'Site is not connected.', 'gtm-growth' ) );
		}

		$result = $this->post( '/heartbeat', $this->build_site_payload(), $token );
		if ( is_wp_error( $result ) ) {
			return $result;
		}

		$status = get_option( GTM_GROWTH_STATUS_OPTION, array() );
		if ( ! is_array( $status ) ) {
			$status = array();
		}
		$status['connected']       = true;
		$status['lastHeartbeatAt'] = gmdate( 'c' );
		update_option( GTM_GROWTH_STATUS_OPTION, $status, false );

		return $result;
	}

	/**
	 * Disconnect this site and revoke its scoped token on GTM Growth.
	 *
	 * @param bool $is_uninstall Whether called from uninstall.php.
	 * @return void
	 */
	public function disconnect( $is_uninstall = false ) {
		$token = trim( (string) get_option( GTM_GROWTH_TOKEN_OPTION, '' ) );
		if ( '' !== $token ) {
			$endpoint = $is_uninstall ? '/uninstall' : '/disconnect';
			$this->post(
				$endpoint,
				array(
					'siteUrl'       => home_url( '/' ),
					'pluginVersion' => GTM_GROWTH_VERSION,
				),
				$token
			);
		}

		delete_option( GTM_GROWTH_TOKEN_OPTION );
		delete_option( GTM_GROWTH_STATUS_OPTION );
	}
}
