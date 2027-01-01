<?php
/**
 * WordPress admin settings page and optional dashboard widget for GTM Growth.
 *
 * @package GTM_Growth
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class GTM_Growth_Admin {

	/**
	 * API client instance.
	 *
	 * @var GTM_Growth_API
	 */
	private $api;

	/**
	 * Constructor.
	 *
	 * @param GTM_Growth_API $api API client.
	 */
	public function __construct( GTM_Growth_API $api ) {
		$this->api = $api;
	}

	/**
	 * Register WordPress admin hooks.
	 *
	 * @return void
	 */
	public function register() {
		add_action( 'admin_menu', array( $this, 'add_settings_page' ) );
		add_action( 'admin_enqueue_scripts', array( $this, 'enqueue_assets' ) );
		add_action( 'admin_init', array( $this, 'handle_actions' ) );
		add_action( 'wp_dashboard_setup', array( $this, 'register_dashboard_widget' ) );
	}

	/**
	 * Return the active display label (white-label aware).
	 *
	 * @return string
	 */
	private function brand_label() {
		$settings = gtm_growth_get_settings();
		if ( ! empty( $settings['white_label_enabled'] ) && '' !== trim( (string) $settings['white_label_name'] ) ) {
			return (string) $settings['white_label_name'];
		}
		return 'GTM Growth';
	}

	/**
	 * Register Options -> GTM Growth settings screen.
	 *
	 * @return void
	 */
	public function add_settings_page() {
		$label = $this->brand_label();
		add_options_page(
			$label,
			$label,
			'manage_options',
			'gtm-growth',
			array( $this, 'render_page' )
		);
	}

	/**
	 * Enqueue admin stylesheet only on the plugin settings screen.
	 *
	 * @param string $hook_suffix Current admin page hook.
	 * @return void
	 */
	public function enqueue_assets( $hook_suffix ) {
		if ( 'settings_page_gtm-growth' !== $hook_suffix && 'index.php' !== $hook_suffix ) {
			return;
		}
		wp_enqueue_style(
			'gtm-growth-admin',
			GTM_GROWTH_PLUGIN_URL . 'assets/admin.css',
			array(),
			GTM_GROWTH_VERSION
		);
	}

	/**
	 * Handle nonce-protected POST actions from the settings screen.
	 *
	 * @return void
	 */
	public function handle_actions() {
		if ( ! isset( $_POST['gtm_growth_action'] ) ) {
			return;
		}
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You do not have permission to manage GTM Growth settings.', 'gtm-growth' ), 403 );
		}
		check_admin_referer( 'gtm_growth_admin_action', 'gtm_growth_nonce' );

		$action   = sanitize_key( wp_unslash( $_POST['gtm_growth_action'] ) );
		$settings = gtm_growth_get_settings();

		if ( 'save_settings' === $action ) {
			$raw_url   = isset( $_POST['api_base_url'] ) ? sanitize_text_field( wp_unslash( $_POST['api_base_url'] ) ) : $settings['api_base_url'];
			$valid_url = GTM_Growth_API::validate_api_url( $raw_url );
			if ( is_wp_error( $valid_url ) ) {
				$this->flash( 'error', $valid_url->get_error_message() );
				return;
			}

			$consent_raw = isset( $_POST['consent_mode'] ) ? sanitize_key( wp_unslash( $_POST['consent_mode'] ) ) : 'wait_for_consent';
			$consent     = in_array( $consent_raw, array( 'wait_for_consent', 'wp_consent_api', 'consent_mode_v2' ), true ) ? $consent_raw : 'wait_for_consent';

			$color_raw = isset( $_POST['white_label_color'] ) ? sanitize_text_field( wp_unslash( $_POST['white_label_color'] ) ) : '#2563eb';
			$color     = preg_match( '/^#[0-9a-fA-F]{6}$/', $color_raw ) ? strtolower( $color_raw ) : '#2563eb';

			$report_raw = isset( $_POST['report_embed_url'] ) ? trim( (string) wp_unslash( $_POST['report_embed_url'] ) ) : '';
			$report_url = '' !== $report_raw ? esc_url_raw( $report_raw, array( 'https' ) ) : '';

			$updated = array(
				'api_base_url'        => $valid_url,
				'gtm_container_id'    => isset( $_POST['gtm_container_id'] ) ? GTM_Growth_Frontend::sanitize_gtm_id( wp_unslash( $_POST['gtm_container_id'] ) ) : '',
				'ga4_measurement_id'  => isset( $_POST['ga4_measurement_id'] ) ? GTM_Growth_Frontend::sanitize_ga4_id( wp_unslash( $_POST['ga4_measurement_id'] ) ) : '',
				'consent_mode'        => $consent,
				'white_label_enabled' => ! empty( $_POST['white_label_enabled'] ),
				'white_label_name'    => isset( $_POST['white_label_name'] ) ? sanitize_text_field( substr( wp_unslash( $_POST['white_label_name'] ), 0, 80 ) ) : '',
				'white_label_color'   => $color,
				'dashboard_widget'    => ! empty( $_POST['dashboard_widget'] ),
				'report_embed_url'    => $report_url,
			);
			update_option( GTM_GROWTH_OPTION_KEY, $updated, false );
			$this->flash( 'success', __( 'Settings saved.', 'gtm-growth' ) );
			return;
		}

		if ( 'connect' === $action ) {
			$raw_url = isset( $_POST['api_base_url'] ) ? sanitize_text_field( wp_unslash( $_POST['api_base_url'] ) ) : $settings['api_base_url'];
			$valid   = GTM_Growth_API::validate_api_url( $raw_url );
			if ( is_wp_error( $valid ) ) {
				$this->flash( 'error', $valid->get_error_message() );
				return;
			}
			$settings['api_base_url'] = $valid;
			update_option( GTM_GROWTH_OPTION_KEY, $settings, false );

			$token = isset( $_POST['workspace_token'] ) ? trim( (string) wp_unslash( $_POST['workspace_token'] ) ) : '';
			if ( '' === $token ) {
				$this->flash( 'error', __( 'Please paste a scoped workspace token generated from the GTM Growth console.', 'gtm-growth' ) );
				return;
			}

			$res = $this->api->connect( $token );
			if ( is_wp_error( $res ) ) {
				$this->flash( 'error', $res->get_error_message() );
				return;
			}
			$this->flash( 'success', __( 'Connected to your GTM Growth workspace.', 'gtm-growth' ) );
			return;
		}

		if ( 'heartbeat' === $action ) {
			$res = $this->api->send_heartbeat();
			if ( is_wp_error( $res ) ) {
				$this->flash( 'error', $res->get_error_message() );
				return;
			}
			$this->flash( 'success', __( 'Health heartbeat sent successfully.', 'gtm-growth' ) );
			return;
		}

		if ( 'disconnect' === $action ) {
			$this->api->disconnect( false );
			$this->flash( 'success', __( 'Disconnected and revoked the workspace token.', 'gtm-growth' ) );
		}
	}

	/**
	 * Store a short-lived admin notice in a transient.
	 *
	 * @param string $type    Notice type: success or error.
	 * @param string $message Notice text.
	 * @return void
	 */
	private function flash( $type, $message ) {
		set_transient(
			'gtm_growth_last_notice',
			array(
				'type'    => 'error' === $type ? 'error' : 'success',
				'message' => (string) $message,
			),
			60
		);
	}

	/**
	 * Register optional dashboard SEO/Audit status widget.
	 *
	 * @return void
	 */
	public function register_dashboard_widget() {
		$settings = gtm_growth_get_settings();
		if ( empty( $settings['dashboard_widget'] ) || ! current_user_can( 'manage_options' ) ) {
			return;
		}
		wp_add_dashboard_widget(
			'gtm_growth_status_widget',
			sprintf(
				/* translators: %s: brand name */
				__( '%s — Site Health & Tracking', 'gtm-growth' ),
				$this->brand_label()
			),
			array( $this, 'render_dashboard_widget' )
		);
	}

	/**
	 * Render dashboard widget content.
	 *
	 * @return void
	 */
	public function render_dashboard_widget() {
		$settings  = gtm_growth_get_settings();
		$status    = get_option( GTM_GROWTH_STATUS_OPTION, array() );
		$connected = is_array( $status ) && ! empty( $status['connected'] );
		echo '<div class="gtm-wp-widget">';
		echo '<p><strong>' . esc_html__( 'Workspace connection:', 'gtm-growth' ) . '</strong> ';
		echo $connected ? esc_html__( 'Connected', 'gtm-growth' ) : esc_html__( 'Not connected', 'gtm-growth' );
		echo '</p>';
		echo '<p><strong>' . esc_html__( 'Consent mode:', 'gtm-growth' ) . '</strong> ' . esc_html( (string) $settings['consent_mode'] ) . '</p>';
		echo '<p><strong>' . esc_html__( 'GTM / GA4:', 'gtm-growth' ) . '</strong> ';
		echo esc_html( ( '' !== $settings['gtm_container_id'] ? $settings['gtm_container_id'] : '—' ) . ' / ' . ( '' !== $settings['ga4_measurement_id'] ? $settings['ga4_measurement_id'] : '—' ) );
		echo '</p>';
		echo '<p><a class="button gtm-wp-cta" href="' . esc_url( admin_url( 'options-general.php?page=gtm-growth' ) ) . '">' . esc_html__( 'Open settings', 'gtm-growth' ) . '</a></p>';
		echo '</div>';
	}

	/**
	 * Render the Settings -> GTM Growth page.
	 *
	 * @return void
	 */
	public function render_page() {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}

		$settings  = gtm_growth_get_settings();
		$status    = get_option( GTM_GROWTH_STATUS_OPTION, array() );
		$connected = is_array( $status ) && ! empty( $status['connected'] );
		$notice    = get_transient( 'gtm_growth_last_notice' );
		if ( false !== $notice ) {
			delete_transient( 'gtm_growth_last_notice' );
		}
		?>
		<div class="wrap gtm-wp-wrap">
			<h1><?php echo esc_html( $this->brand_label() ); ?> <span class="gtm-wp-version">v<?php echo esc_html( GTM_GROWTH_VERSION ); ?></span></h1>
			<p class="gtm-wp-lead"><?php esc_html_e( 'Scoped workspace authorization, consent-aware GTM/GA4 tracking, white-label display, and clean uninstall revocation.', 'gtm-growth' ); ?></p>

			<?php if ( is_array( $notice ) && ! empty( $notice['message'] ) ) : ?>
				<div class="notice notice-<?php echo 'error' === $notice['type'] ? 'error' : 'success'; ?> is-dismissible">
					<p><?php echo esc_html( (string) $notice['message'] ); ?></p>
				</div>
			<?php endif; ?>

			<div class="gtm-wp-grid">
				<section class="gtm-wp-card">
					<h2><?php esc_html_e( '1. Workspace connection', 'gtm-growth' ); ?></h2>
					<p class="gtm-wp-status <?php echo $connected ? 'gtm-wp-ok' : 'gtm-wp-off'; ?>">
						<?php
						if ( $connected ) {
							printf(
								/* translators: %s: workspace name */
								esc_html__( 'Connected to workspace: %s', 'gtm-growth' ),
								esc_html( ! empty( $status['workspaceName'] ) ? (string) $status['workspaceName'] : '—' )
							);
						} else {
							esc_html_e( 'Not connected yet. Generate a scoped token in your GTM Growth console (Sources & Workspace → Connections & Status).', 'gtm-growth' );
						}
						?>
					</p>

					<?php if ( $connected ) : ?>
						<ul class="gtm-wp-meta">
							<li><strong><?php esc_html_e( 'Granted scopes:', 'gtm-growth' ); ?></strong> <?php echo esc_html( implode( ', ', isset( $status['scopes'] ) && is_array( $status['scopes'] ) ? $status['scopes'] : array() ) ); ?></li>
							<li><strong><?php esc_html_e( 'Last heartbeat (UTC):', 'gtm-growth' ); ?></strong> <?php echo esc_html( ! empty( $status['lastHeartbeatAt'] ) ? (string) $status['lastHeartbeatAt'] : '—' ); ?></li>
							<li><strong><?php esc_html_e( 'Compatibility:', 'gtm-growth' ); ?></strong> <?php echo esc_html( ! empty( $status['compatibility'] ) ? (string) $status['compatibility'] : 'compatible' ); ?></li>
						</ul>
						<div class="gtm-wp-actions">
							<form method="post">
								<?php wp_nonce_field( 'gtm_growth_admin_action', 'gtm_growth_nonce' ); ?>
								<input type="hidden" name="gtm_growth_action" value="heartbeat">
								<button type="submit" class="button gtm-wp-cta"><?php esc_html_e( 'Send health heartbeat now', 'gtm-growth' ); ?></button>
							</form>
							<form method="post">
								<?php wp_nonce_field( 'gtm_growth_admin_action', 'gtm_growth_nonce' ); ?>
								<input type="hidden" name="gtm_growth_action" value="disconnect">
								<button type="submit" class="button gtm-wp-cta"><?php esc_html_e( 'Disconnect & revoke token', 'gtm-growth' ); ?></button>
							</form>
						</div>
					<?php else : ?>
						<form method="post" class="gtm-wp-form">
							<?php wp_nonce_field( 'gtm_growth_admin_action', 'gtm_growth_nonce' ); ?>
							<input type="hidden" name="gtm_growth_action" value="connect">
							<label class="gtm-wp-field">
								<span><?php esc_html_e( 'GTM Growth server URL (HTTPS)', 'gtm-growth' ); ?></span>
								<input type="url" name="api_base_url" value="<?php echo esc_attr( (string) $settings['api_base_url'] ); ?>" required>
							</label>
							<label class="gtm-wp-field">
								<span><?php esc_html_e( 'Scoped workspace token (shown once in console)', 'gtm-growth' ); ?></span>
								<input type="password" name="workspace_token" autocomplete="off" placeholder="gtmw_..." required>
							</label>
							<div class="gtm-wp-actions">
								<button type="submit" class="button gtm-wp-cta"><?php esc_html_e( 'Connect workspace', 'gtm-growth' ); ?></button>
							</div>
						</form>
					<?php endif; ?>
				</section>

				<section class="gtm-wp-card">
					<h2><?php esc_html_e( '2. Consent-aware GTM / GA4 & white label', 'gtm-growth' ); ?></h2>
					<form method="post" class="gtm-wp-form">
						<?php wp_nonce_field( 'gtm_growth_admin_action', 'gtm_growth_nonce' ); ?>
						<input type="hidden" name="gtm_growth_action" value="save_settings">
						<label class="gtm-wp-field">
							<span><?php esc_html_e( 'GTM Growth server URL (HTTPS)', 'gtm-growth' ); ?></span>
							<input type="url" name="api_base_url" value="<?php echo esc_attr( (string) $settings['api_base_url'] ); ?>" required>
						</label>
						<label class="gtm-wp-field">
							<span><?php esc_html_e( 'Google Tag Manager container ID (optional)', 'gtm-growth' ); ?></span>
							<input type="text" name="gtm_container_id" value="<?php echo esc_attr( (string) $settings['gtm_container_id'] ); ?>" placeholder="GTM-XXXXXXX" pattern="GTM-[A-Za-z0-9]{4,12}">
						</label>
						<label class="gtm-wp-field">
							<span><?php esc_html_e( 'GA4 measurement ID (optional, used if no GTM container)', 'gtm-growth' ); ?></span>
							<input type="text" name="ga4_measurement_id" value="<?php echo esc_attr( (string) $settings['ga4_measurement_id'] ); ?>" placeholder="G-XXXXXXXXXX" pattern="G-[A-Za-z0-9]{6,14}">
						</label>
						<label class="gtm-wp-field">
							<span><?php esc_html_e( 'Consent policy', 'gtm-growth' ); ?></span>
							<select name="consent_mode">
								<option value="wait_for_consent" <?php selected( $settings['consent_mode'], 'wait_for_consent' ); ?>><?php esc_html_e( 'Strict wait for CMP consent (default — no external tag before consent)', 'gtm-growth' ); ?></option>
								<option value="wp_consent_api" <?php selected( $settings['consent_mode'], 'wp_consent_api' ); ?>><?php esc_html_e( 'WP Consent API (loads only when statistics consent is granted)', 'gtm-growth' ); ?></option>
								<option value="consent_mode_v2" <?php selected( $settings['consent_mode'], 'consent_mode_v2' ); ?>><?php esc_html_e( 'Google Consent Mode v2 (defaults denied, updates via your CMP)', 'gtm-growth' ); ?></option>
							</select>
						</label>
						<label class="gtm-wp-check">
							<input type="checkbox" name="white_label_enabled" value="1" <?php checked( ! empty( $settings['white_label_enabled'] ) ); ?>>
							<span><?php esc_html_e( 'White-label display (replace GTM Growth name with your agency name in WP admin & shortcode)', 'gtm-growth' ); ?></span>
						</label>
						<label class="gtm-wp-field">
							<span><?php esc_html_e( 'Agency display name (white label)', 'gtm-growth' ); ?></span>
							<input type="text" name="white_label_name" maxlength="80" value="<?php echo esc_attr( (string) $settings['white_label_name'] ); ?>" placeholder="<?php esc_attr_e( 'Your agency name', 'gtm-growth' ); ?>">
						</label>
						<label class="gtm-wp-field">
							<span><?php esc_html_e( 'Authorized report URL for [gtm_growth_report] shortcode (optional, HTTPS)', 'gtm-growth' ); ?></span>
							<input type="url" name="report_embed_url" value="<?php echo esc_attr( (string) $settings['report_embed_url'] ); ?>" placeholder="https://gtm.kayroslab.com/...">
						</label>
						<label class="gtm-wp-check">
							<input type="checkbox" name="dashboard_widget" value="1" <?php checked( ! empty( $settings['dashboard_widget'] ) ); ?>>
							<span><?php esc_html_e( 'Show site health & tracking widget on the WordPress dashboard', 'gtm-growth' ); ?></span>
						</label>
						<div class="gtm-wp-actions">
							<button type="submit" class="button gtm-wp-cta"><?php esc_html_e( 'Save settings', 'gtm-growth' ); ?></button>
						</div>
					</form>
				</section>

				<section class="gtm-wp-card gtm-wp-wide">
					<h2><?php esc_html_e( '3. Permissions, privacy & uninstall guarantee', 'gtm-growth' ); ?></h2>
					<ul class="gtm-wp-list">
						<li><?php esc_html_e( 'Scoped token only: the workspace token is restricted to the permissions chosen in the GTM Growth console and can be revoked at any time.', 'gtm-growth' ); ?></li>
						<li><?php esc_html_e( 'No silent publication: this plugin never publishes posts, never creates WordPress users, and never injects arbitrary unvalidated JavaScript.', 'gtm-growth' ); ?></li>
						<li><?php esc_html_e( 'Minimal telemetry: heartbeats send only site URL, WordPress/PHP/plugin versions, consent mode, and boolean GTM/GA4 flags — zero visitor PII.', 'gtm-growth' ); ?></li>
						<li><?php esc_html_e( 'Clean uninstall: deleting this plugin automatically notifies GTM Growth to revoke the token and removes all gtm_growth_* options, transients, and scheduled hooks.', 'gtm-growth' ); ?></li>
					</ul>
				</section>
			</div>
		</div>
		<?php
	}
}
