<?php
/**
 * Front-end consent-aware GTM/GA4 injection and safe report embed shortcode.
 *
 * @package GTM_Growth
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class GTM_Growth_Frontend {

	/**
	 * Register front-end hooks and shortcode.
	 *
	 * @return void
	 */
	public function register() {
		add_action( 'wp_head', array( $this, 'render_head_tracking' ), 20 );
		add_action( 'wp_body_open', array( $this, 'render_body_noscript' ), 5 );
		add_shortcode( 'gtm_growth_report', array( $this, 'render_report_shortcode' ) );
	}

	/**
	 * Validate a GTM container ID (GTM-XXXXXXX).
	 *
	 * @param string $value Container ID.
	 * @return string
	 */
	public static function sanitize_gtm_id( $value ) {
		$clean = strtoupper( trim( (string) $value ) );
		return preg_match( '/^GTM-[A-Z0-9]{4,12}$/', $clean ) ? $clean : '';
	}

	/**
	 * Validate a GA4 measurement ID (G-XXXXXXXXXX).
	 *
	 * @param string $value Measurement ID.
	 * @return string
	 */
	public static function sanitize_ga4_id( $value ) {
		$clean = strtoupper( trim( (string) $value ) );
		return preg_match( '/^G-[A-Z0-9]{6,14}$/', $clean ) ? $clean : '';
	}

	/**
	 * Check whether tracking is permitted under the selected consent mode.
	 *
	 * @param string $mode Consent mode setting.
	 * @return bool
	 */
	private function can_load_tags_now( $mode ) {
		if ( 'wp_consent_api' === $mode ) {
			if ( function_exists( 'wp_has_consent' ) ) {
				return (bool) wp_has_consent( 'statistics' );
			}
			return false;
		}
		return true;
	}

	/**
	 * Output consent-aware Google Consent Mode v2 defaults and GTM/GA4 loader.
	 *
	 * @return void
	 */
	public function render_head_tracking() {
		if ( is_admin() || is_feed() || is_preview() ) {
			return;
		}

		$settings = gtm_growth_get_settings();
		$gtm_id   = self::sanitize_gtm_id( $settings['gtm_container_id'] );
		$ga4_id   = self::sanitize_ga4_id( $settings['ga4_measurement_id'] );
		$mode     = (string) $settings['consent_mode'];

		if ( '' === $gtm_id && '' === $ga4_id ) {
			return;
		}

		if ( ! $this->can_load_tags_now( $mode ) ) {
			return;
		}

		// Always initialize Google Consent Mode v2 defaults to denied before any tag fires.
		echo "<script>\n";
		echo "window.dataLayer = window.dataLayer || [];\n";
		echo "function gtag(){dataLayer.push(arguments);}\n";
		echo "gtag('consent', 'default', {\n";
		echo "  'ad_storage': 'denied',\n";
		echo "  'analytics_storage': 'denied',\n";
		echo "  'ad_user_data': 'denied',\n";
		echo "  'ad_personalization': 'denied',\n";
		echo "  'wait_for_update': 500\n";
		echo "});\n";
		echo "</script>\n";

		if ( 'wait_for_consent' === $mode ) {
			// In strict wait_for_consent mode, defer loading the external script until the site's CMP emits consent.
			echo '<meta name="gtm-growth-consent-mode" content="wait_for_consent">' . "\n";
			return;
		}

		if ( '' !== $gtm_id ) {
			$safe_gtm = esc_js( $gtm_id );
			echo "<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','" . $safe_gtm . "');</script>\n";
		} elseif ( '' !== $ga4_id ) {
			$safe_ga4 = esc_attr( $ga4_id );
			$js_ga4   = esc_js( $ga4_id );
			echo '<script async src="https://www.googletagmanager.com/gtag/js?id=' . $safe_ga4 . '"></script>' . "\n";
			echo "<script>gtag('js', new Date()); gtag('config', '" . $js_ga4 . "', { 'anonymize_ip': true });</script>\n";
		}
	}

	/**
	 * Output GTM noscript fallback only when consent_mode_v2 is active and GTM ID is set.
	 *
	 * @return void
	 */
	public function render_body_noscript() {
		if ( is_admin() ) {
			return;
		}
		$settings = gtm_growth_get_settings();
		$gtm_id   = self::sanitize_gtm_id( $settings['gtm_container_id'] );
		if ( '' === $gtm_id || 'consent_mode_v2' !== (string) $settings['consent_mode'] ) {
			return;
		}
		echo '<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=' . esc_attr( $gtm_id ) . '" height="0" width="0" hidden></iframe></noscript>' . "\n";
	}

	/**
	 * Shortcode [gtm_growth_report]: renders a safe white-label link card to an authorized report.
	 *
	 * @param array<string, mixed> $atts Shortcode attributes.
	 * @return string
	 */
	public function render_report_shortcode( $atts = array() ) {
		$settings = gtm_growth_get_settings();
		$atts     = shortcode_atts(
			array(
				'title' => __( 'SEO & AI Visibility Report', 'gtm-growth' ),
				'url'   => (string) $settings['report_embed_url'],
			),
			$atts,
			'gtm_growth_report'
		);

		$url = esc_url( trim( (string) $atts['url'] ), array( 'https' ) );
		if ( '' === $url ) {
			return '';
		}

		$brand = ! empty( $settings['white_label_enabled'] ) && '' !== trim( (string) $settings['white_label_name'] )
			? (string) $settings['white_label_name']
			: 'GTM Growth';

		return sprintf(
			'<div class="gtm-growth-report-card"><strong>%1$s</strong><p>%2$s</p><a href="%3$s" target="_blank" rel="noopener noreferrer">%4$s</a></div>',
			esc_html( (string) $atts['title'] ),
			esc_html( $brand ),
			$url,
			esc_html__( 'Open authorized report', 'gtm-growth' )
		);
	}
}
