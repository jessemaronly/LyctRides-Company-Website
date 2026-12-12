"""Run with python3 scripts/test-booking-interactions.py (requires playwright and Chromium)."""
import functools
import json
import os
import re
import shutil
import socket
import threading
import unittest
from datetime import datetime, timedelta, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote_plus, urljoin, urlsplit

from playwright.sync_api import expect, sync_playwright


WECHAT_SUPPORT = "https://work.weixin.qq.com/kfid/kfcbf7e794194544e2e"

GOOGLE_REQUEST = re.compile(
    r"^https?://(?:[^/]+\.)?(?:googletagmanager\.com|google-analytics\.com|"
    r"doubleclick\.net|google\.com|googleadservices\.com)/"
)


class BookingInteractions(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        root = Path(__file__).resolve().parents[1]
        handler = functools.partial(SimpleHTTPRequestHandler, directory=str(root))
        class PreviewServer(ThreadingHTTPServer):
            request_queue_size = socket.SOMAXCONN

        server = PreviewServer(("127.0.0.1", 0), handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        cls.addClassCleanup(server.server_close)
        cls.addClassCleanup(server.shutdown)
        cls.base = f"http://127.0.0.1:{server.server_port}"
        pw = sync_playwright().start()
        cls.addClassCleanup(pw.stop)
        cls.browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        cls.addClassCleanup(cls.browser.close)

    def setUp(self):
        context = self.browser.new_context(locale="en-CN")
        context.route("https://data-api.ecb.europa.eu/**", lambda route: route.abort())
        self.addCleanup(context.close)
        self.page = context.new_page()

    def watch_google(self):
        requests = []
        def intercept(route):
            requests.append(route.request.url)
            route.fulfill(content_type="application/javascript", body="")
        self.page.context.route(GOOGLE_REQUEST, intercept)
        return requests

    def hold_quote_until_released(self):
        def hold_quote(route):
            response = route.fetch()
            route.fulfill(response=response, body=response.text() + """
              const quote = LyctBookingApi.quote.bind(LyctBookingApi);
              LyctBookingApi.quote = async body => {
                const pending = quote(body);
                await new Promise(resolve => window.releaseQuote = resolve);
                return pending;
              };
            """)
        self.page.route("**/assets/booking/api.js*", hold_quote)

    def submit_city_ride(self):
        p = self.page
        p.locator('[data-tab=city]').click()
        p.locator('[data-addr-input=origin]').fill("Demo station")
        p.locator('[data-addr-input=dest]').fill("Demo hotel")
        p.locator('.bw-submit-btn').click()
        p.locator('.bk-stage').wait_for()
        p.locator('#bk-pname').fill("Demo Passenger")
        p.locator('#bk-pemail').fill('travel@example.com')
        p.locator('#bk-pphone').fill("13800138000")
        for field in ("consentTerms", "consentPrivacy"):
            p.locator(f'[data-f={field}]').check()
        p.locator('#bk-submit-form [type=submit]').click()
        expect(p.locator('.bk-confirmed')).to_be_visible(timeout=10000)

    def test_default_booking_skips_ad_measurement_without_visiting_policy(self):
        requests = self.watch_google()
        p = self.page
        p.goto(self.base + '/?mock=ok')
        self.submit_city_ride()
        self.assertIsNone(p.evaluate("localStorage.getItem('lyct-ad-consent')"))
        self.assertTrue(p.evaluate("!window.gtag && !window.dataLayer"))
        self.assertEqual(requests, [])

    def test_ad_decline_blocks_requests_across_pages_and_booking(self):
        p = self.page
        requests = self.watch_google()
        for path in ('/', '/services/airport.html', '/booking.html', '/trip.html'):
            p.goto(self.base + path)
            expect(p.locator('[data-ad-banner], [data-ad-settings], [data-ad-choice]')).to_have_count(0)
            self.assertEqual(requests, [])
        p.goto(self.base + '/booking.html')
        p.locator('footer a[href="/privacy.html"]').click()
        expect(p.locator('#advertising')).to_be_visible()
        choices = p.locator('main [data-ad-choice]')
        expect(choices).to_have_count(2)
        expect(p.locator('[data-ad-off]')).to_be_visible()
        choices.first.focus()
        p.keyboard.press('Tab')
        expect(choices.last).to_be_focused()
        p.locator('[data-ad-choice=denied]').press('Enter')
        expect(p.locator('[data-ad-choice=denied]')).to_have_attribute('aria-pressed', 'true')
        record = p.evaluate("JSON.parse(localStorage.getItem('lyct-ad-consent'))")
        self.assertEqual(record['choice'], 'denied')
        self.assertEqual(record['v'], p.locator('script[src*="ad-consent.js"]').get_attribute('data-version'))
        self.assertIsNotNone(datetime.fromisoformat(record['at']).tzinfo)
        p.reload()
        expect(p.locator('[data-ad-choice=denied]')).to_have_attribute('aria-pressed', 'true')
        p.goto(self.base + '/?mock=ok')
        self.submit_city_ride()
        self.assertFalse(p.evaluate("Boolean(window.gtag || window.dataLayer?.find(x => x.event === 'lyct_bookingSubmit'))"))
        self.assertEqual(requests, [])

    def test_ad_withdrawal_and_outdated_version(self):
        p = self.page
        requests = self.watch_google()
        p.goto(self.base + '/privacy.html#advertising')
        with p.expect_request(GOOGLE_REQUEST):
            p.locator('[data-ad-choice=granted]').click()
        expect(p.locator('[data-ad-choice=granted]')).to_have_attribute('aria-pressed', 'true')
        expect(p.locator('[data-ad-on]')).to_be_visible()
        p.locator('[data-ad-choice=denied]').click()
        expect(p.locator('[data-ad-choice=denied]')).to_have_attribute('aria-pressed', 'true')
        expect(p.locator('[data-ad-off]')).to_be_visible()
        count = len(requests)
        p.goto(self.base + '/booking.html')
        expect(p.locator('[data-ad-choice]')).to_have_count(0)
        self.assertEqual(len(requests), count)
        p.evaluate("""() => {
          let record=JSON.parse(localStorage.getItem('lyct-ad-consent'));
          record.v='old'; record.choice='granted';
          localStorage.setItem('lyct-ad-consent', JSON.stringify(record));
        }""")
        p.reload()
        expect(p.locator('[data-ad-choice], [data-ad-banner]')).to_have_count(0)
        p.goto(self.base + '/privacy.html#advertising')
        expect(p.locator('[data-ad-choice=granted]')).to_have_attribute('aria-pressed', 'false')
        self.assertEqual(len(requests), count)
        p.locator('[data-ad-choice=denied]').click()
        p.evaluate("""() => {
          localStorage.removeItem('lyct-ad-consent');
          window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted:true}));
        }""")
        self.assertFalse(p.evaluate('LyctAdConsent.granted()'))
        self.assertEqual(len(requests), count)

    def test_withdraw_previous_grant_when_saved_choice_is_read_only(self):
        p = self.page
        requests = self.watch_google()
        p.goto(self.base + '/privacy.html')
        with p.expect_request(GOOGLE_REQUEST):
            p.locator('[data-ad-choice=granted]').click()
        count = len(requests)
        # The browser can still read its saved grant after storage becomes read-only.
        block_writes = """() => {
          for (const method of ['setItem', 'removeItem']) {
            const original = Storage.prototype[method];
            Storage.prototype[method] = function (...args) {
              if (this === localStorage) throw new DOMException('Read-only storage', 'QuotaExceededError');
              return original.apply(this, args);
            };
          }
        }"""
        p.evaluate(block_writes)
        p.add_init_script('(' + block_writes + ')()')
        p.locator('[data-ad-choice=denied]').click()
        self.assertFalse(p.evaluate("LyctAdConsent.granted()"))
        self.assertEqual(p.evaluate("JSON.parse(localStorage.getItem('lyct-ad-consent')).choice"), "granted")
        p.goto(self.base + "/booking.html")
        expect(p.locator('[data-ad-choice], [data-ad-banner]')).to_have_count(0)
        self.assertFalse(p.evaluate("LyctAdConsent.granted()"))
        self.assertEqual(len(requests), count)

    def test_withdrawal_in_another_tab_preserves_booking_input_and_focus(self):
        p = self.page
        requests = self.watch_google()
        p.goto(self.base + '/privacy.html#advertising')
        with p.expect_request(GOOGLE_REQUEST):
            p.locator('[data-ad-choice=granted]').click()
        p.goto(self.base + '/booking.html?mock=ok')
        vendor_frame_present = """Array.from(document.querySelectorAll('iframe')).some(frame =>
          frame.contentDocument?.querySelector('script[src*="googletagmanager.com"]'))"""
        p.wait_for_function(vendor_frame_present)
        p.locator('.bk-stage').wait_for()
        p.locator('[data-f=consentTerms]').check()
        name = p.locator('#bk-pname')
        name.fill("Unsaved Passenger")
        name.evaluate("e => e.setSelectionRange(1, 5)")
        p.evaluate("window.originalBookingDocument = true")
        settings = p.context.new_page()
        settings.goto(self.base + "/privacy.html")
        settings.locator('[data-ad-choice=denied]').click()
        p.wait_for_function("!LyctAdConsent.granted()")
        p.wait_for_function("!(" + vendor_frame_present + ")")
        self.assertTrue(p.evaluate("window.originalBookingDocument"))
        expect(name).to_have_value("Unsaved Passenger")
        expect(name).to_be_focused()
        self.assertEqual(name.evaluate("e => [e.selectionStart,e.selectionEnd]"), [1, 5])
        expect(p.locator('[data-f=consentTerms]')).to_be_checked()
        count = len(requests)
        p.goto(self.base + "/services.html")
        expect(p.locator('[data-ad-banner]')).to_be_hidden()
        self.assertEqual(len(requests), count)

    def test_ad_settings_are_inline_in_both_policy_languages(self):
        p = self.page
        p.emulate_media(reduced_motion="reduce")
        for width, height in ((1440, 900), (390, 844)):
            for lang in ("en", "zh-CN"):
                with self.subTest(width=width, height=height, lang=lang):
                    p.set_viewport_size({"width": width, "height": height})
                    p.goto(self.base + "/privacy.html#advertising")
                    if p.locator("html").get_attribute("lang") != lang:
                        p.locator("[data-ly-lang-toggle]").click()
                    p.evaluate("document.fonts.ready")
                    expect(p.locator('[data-ad-banner], footer [data-ad-choice]')).to_have_count(0)
                    buttons = p.locator('.legal-body [data-ad-choice]')
                    expect(buttons).to_have_count(2)
                    self.assertFalse(buttons.first.evaluate("""el => {
                      for (; el; el=el.parentElement) {
                        if (['fixed','sticky'].includes(getComputedStyle(el).position)) return true;
                      }
                      return false;
                    }"""))
                    first, second = (buttons.nth(i).bounding_box() for i in (0, 1))
                    self.assertEqual((first['y'], first['width'], first['height']),
                                     (second['y'], second['width'], second['height']))
                    self.assertGreaterEqual(first['height'], 44)

    def test_booking_without_browser_storage(self):
        p = self.page
        requests = self.watch_google()
        errors = []
        p.on("pageerror", lambda error: errors.append(str(error)))
        p.add_init_script("""for (const name of ['localStorage','sessionStorage']) {
          Object.defineProperty(window, name, {get() { throw new DOMException('Storage is disabled','SecurityError'); }});
        }""")
        p.goto(self.base + '/privacy.html#advertising')
        p.locator('[data-ad-choice=granted]').click()
        self.assertFalse(p.evaluate('LyctAdConsent.granted()'))
        p.goto(self.base + '/?mock=ok')
        self.submit_city_ride()
        expect(p.locator('.bk-confirmed')).to_contain_text('Demo station')
        self.assertIsNone(p.evaluate("history.state"))
        self.assertEqual(requests, [])
        self.assertEqual(errors, [])

    def test_public_booking_preselects_service_in_both_languages(self):
        p = self.page
        for prefix in ('', '/zh-cn'):
            path = self.base + prefix + '/book.html'
            checked = p.locator('#public-booking-widget [aria-checked=true]')
            active_tab = p.locator('#public-booking-widget [data-tab][aria-checked=true]')
            with self.subTest(locale=prefix, service='unknown'):
                p.goto(path)
                expect(active_tab).to_have_count(1)
                default = checked.all_text_contents()
                p.goto(path + '?service=unknown')
                expect(active_tab).to_have_count(1)
                self.assertEqual(checked.all_text_contents(), default)
            for service, tab, subtype in (
                ('airport', 'airport', '[data-airport-dir=pickup]'),
                ('city', 'city', None),
                ('hourly', 'charter', '[data-charter-type=HALF_DAY_CHARTER]'),
                ('intercity', 'charter', '[data-charter-type=INTERCITY_TRIP]'),
            ):
                with self.subTest(locale=prefix, service=service):
                    p.goto(path + '?service=' + service)
                    expect(p.locator(f'[data-tab={tab}]')).to_have_attribute('aria-checked', 'true')
                    if subtype:
                        expect(p.locator(subtype)).to_have_attribute('aria-checked', 'true')

    def assert_shenzhen_airport_faq(self, lang_class, title, cross_border_fare, airport_fare):
        faq = self.page.locator('.faq-item[data-faq-price-reference]')
        expect(faq).to_have_count(1)
        expect(faq.locator(f'summary .{lang_class}')).to_have_text(title)
        faq.locator('summary').click()
        body = faq.locator(f'.faq-body[data-price-claim="cross-border-same"] .{lang_class}')
        for key, fare in (
            ('cross-border:HK:shenzhen:GREEN_MPV_7', cross_border_fare),
            ('AIRPORT_TRANSFER', airport_fare),
        ):
            marker = body.locator(f'[data-price-from="{key}"]')
            expect(marker).to_be_visible()
            expect(marker).to_have_text(f'¥{fare}')

    def test_airport_landing_page_localizes_shenzhen_to_hong_kong_faq(self):
        price_file = Path(__file__).resolve().parents[1] / 'data' / 'price-from.json'
        prices = json.loads(price_file.read_text())
        rates = {row['key']: row['from'] for row in prices['crossBorder']}
        for prefix, locale, lang_class, title in (
            ('', 'en', 'lang-en', 'Can I take a private car from Shenzhen Airport (SZX) to Hong Kong?'),
            ('/zh-cn', 'zh-CN', 'lang-cn', '能从深圳机场（SZX）坐专车去香港吗？'),
        ):
            with self.subTest(locale=locale):
                self.page.goto(self.base + prefix + '/services/airport.html')
                expect(self.page.locator('html')).to_have_attribute('lang', locale)
                expect(self.page.locator('.faq-item')).to_have_count(7)
                expect(self.page.locator('[data-price-from^="cross-border:"]')).to_have_count(2)
                self.assert_shenzhen_airport_faq(
                    lang_class, title, rates['cross-border:HK:shenzhen:GREEN_MPV_7'],
                    prices['services']['AIRPORT_TRANSFER']['from'],
                )

    def test_cross_border_landing_page_localizes_faq_and_prefills_booking_cities(self):
        page = self.page
        price_file = Path(__file__).resolve().parents[1] / 'data' / 'price-from.json'
        prices = json.loads(price_file.read_text())
        rates = {row['key']: row['from'] for row in prices['crossBorder']}
        corridors = ('cross-border:HK:shenzhen', 'cross-border:HK:guangzhou', 'cross-border:MO:shenzhen')
        for corridor in corridors:
            self.assertEqual(rates[f'{corridor}:GREEN_MPV_7'], rates[f'{corridor}:LUXURY_MPV_7'])
        for prefix, locale, route, origin, dest in (
            ('', 'en', 'hong-kong-shenzhen', 'Hong Kong', 'Shenzhen'),
            ('/zh-cn', 'zh-CN', 'guangzhou-hong-kong', '广州', '香港'),
            ('', 'en', 'macau-hong-kong', 'Macau', 'Hong Kong'),
            ('', 'en', 'hong-kong-macau', 'Hong Kong', 'Macau'),
            ('/zh-cn', 'zh-CN', 'macau-shenzhen', '澳门', '深圳'),
            ('/zh-cn', 'zh-CN', 'shenzhen-macau', '深圳', '澳门'),
        ):
            with self.subTest(locale=locale):
                page.set_viewport_size({'width': 320, 'height': 700})
                page.goto(self.base + prefix + '/services/citytocity.html')
                expect(page.locator('html')).to_have_attribute('lang', locale)
                seo_description = (
                    'Chauffeur between Hong Kong and Shenzhen, Guangzhou or Macau, and between Macau and Shenzhen. '
                    'Zeekr 009 or Alphard (or similar), same car through the border.'
                    if locale == 'en' else
                    '香港往返深圳、广州，澳门往返香港、深圳的跨境专车，过关不换车，可选极氪 009 或丰田埃尔法（或同级）；也可预约内地城际用车。按地址和用车时间报价。'
                )
                for selector in ('meta[name="description"]', 'meta[property="og:description"]'):
                    expect(page.locator(selector)).to_have_attribute('content', seo_description)
                self.assertTrue(page.evaluate('document.documentElement.scrollWidth <= innerWidth'))
                expect(page.locator('.intercity-directions a')).to_have_count(18)
                book_links = page.locator('.ly-fleet-card a.ly-link-more[href*="vehicle="]')
                expect(book_links).to_have_count(2)
                for index, vehicle in enumerate(('GREEN_MPV_7', 'LUXURY_MPV_7')):
                    link = book_links.nth(index)
                    expect(link).to_have_attribute('href', f'{prefix}/book.html?service=intercity&vehicle={vehicle}')
                    expect(link).to_be_visible()
                    expect(link).to_contain_text('Book this car' if locale == 'en' else '选这款预约')
                macau_routes = page.locator('#macau-routes')
                expect(macau_routes.locator('.intercity-directions a')).to_have_count(4)
                for macau_route in ('macau-hong-kong', 'hong-kong-macau', 'macau-shenzhen', 'shenzhen-macau'):
                    expect(macau_routes.locator(f'a[href$="route={macau_route}"]')).to_be_visible()
                expect(page.locator('section[aria-labelledby="mainland-title"] .intercity-route-grid')).to_contain_text(
                    'Shanghai' if locale == 'en' else '上海')
                markers = page.locator('[data-price-from^="cross-border:"]')
                expect(markers).to_have_count(18)
                for marker in markers.all():
                    self.assertRegex(marker.text_content(), r'^¥[0-9]+$')
                    self.assertEqual(marker.text_content(), f"¥{rates[marker.get_attribute('data-price-from')]}")
                lang_class = 'lang-en' if locale == 'en' else 'lang-cn'
                fleet_prices = page.locator(f'.intercity-fleet--two .{lang_class} [data-price-from]')
                expect(fleet_prices).to_have_count(2)
                for index, vehicle in enumerate(('GREEN_MPV_7', 'LUXURY_MPV_7')):
                    expect(fleet_prices.nth(index)).to_have_attribute('data-price-from', f'{corridors[0]}:{vehicle}')
                self.assertEqual(*fleet_prices.all_text_contents())
                expect(macau_routes.locator('[aria-labelledby="macau-hong-kong-route"] [data-price-from]')).to_have_count(0)
                faq = page.locator('.faq-item')
                expect(faq).to_have_count(10)
                expect(page.locator('.faq-item[open]')).to_have_count(0)
                faq.nth(4).locator('summary').click()
                expect(faq.nth(4).locator('.faq-body')).to_contain_text('24 hours' if locale == 'en' else '24 小时')
                title = (
                    'How do I book a private car from Shenzhen Bao’an Airport (SZX) to Hong Kong?'
                    if locale == 'en' else '深圳宝安机场（SZX）到香港怎么订专车？'
                )
                self.assert_shenzhen_airport_faq(
                    lang_class, title, rates[f'{corridors[0]}:GREEN_MPV_7'],
                    prices['services']['AIRPORT_TRANSFER']['from'],
                )
                graph = json.loads(page.locator('script[type="application/ld+json"]').text_content())['@graph']
                questions = next(item for item in graph if item['@type'] == 'FAQPage')['mainEntity']
                self.assertEqual(len(questions), 10)
                expect(page.locator('.intercity-route p[data-price-claim="cross-border-same"]')).to_have_count(3)
                claim = faq.nth(7).locator(f'.faq-body[data-price-claim="cross-border-same"] .{lang_class}')
                self.assertEqual(questions[7]['acceptedAnswer']['text'], claim.text_content())
                offers = next(item for item in graph if item['@type'] == 'Service')['offers']
                names, description = (
                    (('Hong Kong–Shenzhen one way', 'Hong Kong–Guangzhou one way', 'Shenzhen–Macau one way'),
                     'Zeekr 009 or Toyota Alphard (or similar); excludes night, toll and border fees')
                    if locale == 'en' else
                    (('香港—深圳单程', '香港—广州单程', '深圳—澳门单程'),
                     '极氪 009 或丰田埃尔法（或同级）；不含夜间费、路桥费和口岸费用')
                )
                self.assertEqual(
                    [(offer['name'], offer['description'], offer['priceSpecification']['minPrice']) for offer in offers],
                    [(name, description, min(rates[f'{corridor}:{vehicle}']
                                             for vehicle in ('GREEN_MPV_7', 'LUXURY_MPV_7')))
                     for name, corridor in zip(names, corridors)],
                )
                page.locator(f'.intercity-directions a[href$="route={route}"]').click()
                expect(page).to_have_url(re.compile(rf'/book\.html\?service=intercity&route={route}$'))
                expect(page.locator('[data-charter-type=INTERCITY_TRIP]')).to_have_attribute('aria-checked', 'true', timeout=15000)
                expect(page.locator('[data-picker=origin] button')).to_have_text(origin, timeout=10000)
                expect(page.locator('[data-picker=dest] button')).to_have_text(dest, timeout=10000)
                expect(page.locator('[data-addr-input=origin]')).to_have_value('')
                expect(page.locator('[data-addr-input=dest]')).to_have_value('')

    def open_vehicle_parameter_booking(self, vehicle, storage_disabled=False):
        p = self.page
        p.clock.set_fixed_time(datetime(2026, 12, 4, 0, tzinfo=timezone.utc))
        if storage_disabled:
            p.add_init_script("""Object.defineProperty(window, 'sessionStorage', {
              get() { throw new DOMException('Storage is disabled', 'SecurityError'); }
            });""")
        p.goto(self.base + '/book.html?service=intercity&route=hong-kong-shenzhen&vehicle=' + vehicle + '&mock=ok')
        self.submit_vehicle_parameter_trip()

    def submit_vehicle_parameter_trip(self):
        p = self.page
        for role, address in (('origin', 'Demo pickup'), ('dest', 'Demo drop-off')):
            p.locator(f'[data-addr-input={role}]').fill(address)
            p.locator('.bw-address-results:visible').get_by_role('option', name=re.compile(address + ' Hotel')).click()
        p.locator('[data-open-panel=date]').click()
        p.locator('[data-pick-date="2026-12-10"]').click()
        p.locator('[data-pick-time="16:40"]').click()
        p.locator('.bw-submit-btn').click()
        p.wait_for_url('**/booking.html?**')
        self.assertEqual(parse_qs(urlsplit(p.url).query), {'mock': ['ok']})
        expect(p.locator('.bk-stage')).to_be_visible(timeout=15000)

    def test_vehicle_parameter_preselects_requested_vehicle(self):
        self.open_vehicle_parameter_booking('GREEN_MPV_7')
        expect(self.page.locator('.bk-stage')).to_have_attribute('data-stage-key', 'GREEN_MPV_7')
        expect(self.page.locator('.bk-luggage-note')).to_be_visible()

    def test_luggage_note_follows_selected_vehicle(self):
        p = self.page
        errors = []
        p.on('pageerror', lambda error: errors.append(str(error)))
        self.addCleanup(self.assertEqual, errors, [], 'Uncaught browser errors during vehicle selection')
        self.hold_quote_until_released()
        p.goto(self.base + '/booking.html?mock=ok')
        stage = p.locator('.bk-stage')
        note = p.locator('.bk-luggage-note')
        p.wait_for_function("typeof releaseQuote === 'function'")
        expect(p.locator('.bk-loading')).to_be_visible()
        expect(stage).to_have_count(0)
        expect(note).to_have_count(0)
        p.evaluate('releaseQuote()')

        expect(stage).to_have_attribute('data-stage-key', 'COMFORT_SEDAN')
        p.locator('.bk-tier-picker [data-vehicle-select="ELITE_SEDAN_5"]').click()
        expect(stage).to_have_attribute('data-stage-key', 'ELITE_SEDAN_5')
        expect(note).to_have_count(0)
        p.locator('[data-seat-group="7"]').click()
        p.locator('.bk-tier-picker [data-vehicle-select="GREEN_MPV_7"]').click()
        expect(stage).to_have_attribute('data-stage-key', 'GREEN_MPV_7')
        expect(note).to_be_visible()

        p.reload()
        p.wait_for_function("typeof releaseQuote === 'function'")
        p.evaluate('releaseQuote()')
        expect(stage).to_have_attribute('data-stage-key', 'GREEN_MPV_7')
        expect(note).to_be_visible()
        p.locator('[data-seat-group="5"]').click()
        expect(stage).to_have_attribute('data-stage-key', 'COMFORT_SEDAN')
        expect(note).to_have_count(0)

    def test_disallowed_vehicle_parameter_keeps_first_vehicle(self):
        self.open_vehicle_parameter_booking('BUSINESS_MPV_7')
        expect(self.page.locator('.bk-stage')).to_have_attribute('data-stage-key', 'COMFORT_SEDAN')
        expect(self.page.locator('.bk-luggage-note')).to_have_count(0)

    def test_switching_service_clears_vehicle_parameter(self):
        p = self.page
        p.clock.set_fixed_time(datetime(2026, 12, 4, 0, tzinfo=timezone.utc))
        p.goto(self.base + '/book.html?service=intercity&vehicle=GREEN_MPV_7&mock=ok')
        p.locator('[data-tab=city]').click()
        self.submit_vehicle_parameter_trip()
        self.assertIsNone(p.evaluate("JSON.parse(sessionStorage.getItem('lyct-booking-draft')).preferredVehicle"))

    def test_vehicle_parameter_survives_pushstate_handoff(self):
        self.open_vehicle_parameter_booking('LUXURY_MPV_7', storage_disabled=True)
        expect(self.page.locator('.bk-stage')).to_have_attribute('data-stage-key', 'LUXURY_MPV_7')

    def test_contact_preselects_service_in_both_languages(self):
        p = self.page
        select = p.locator('#cf-service')
        selected = select.locator('option:checked')
        for prefix in ('', '/zh-cn'):
            for service, en, zh in (
                ('corporate', 'Corporate Account', '企业账户'),
                ('transfer', 'Single Transfer', '单次接送'),
                ('hourly', 'Hourly & Daily Hire', '按时按日包车'),
                ('intercity', 'City-to-City & Cross-Border', '跨城与跨境'),
                ('longterm', 'Long-Term Charter', '长期包车'),
                ('events', 'Business & Events', '会议活动用车'),
                ('privatejet', 'Private Jet', '公务机'),
                ('airport-vip', 'Airport & Rail VIP', '机场高铁贵宾通道'),
            ):
                with self.subTest(locale=prefix, service=service):
                    url = self.base + prefix + '/contact.html?service=' + service
                    p.goto(url)
                    value = f'{en} / {zh}'
                    expect(select).to_have_value(value)
                    expect(selected).to_have_text(zh if prefix else en)
                    if service == 'longterm':
                        language = p.locator('[data-ly-lang-toggle]:visible').first
                        language.click()
                        other_prefix = '' if prefix else '/zh-cn'
                        expect(p).to_have_url(self.base + other_prefix + '/contact.html?service=longterm')
                        expect(select).to_have_value(value)
                        expect(selected).to_have_text(en if prefix else zh)
                        edited_value = 'Airport & Rail VIP / 机场高铁贵宾通道'
                        select.select_option(value=edited_value)
                        language.click()
                        expect(p).to_have_url(url)
                        expect(select).to_have_value(edited_value)

    def test_unknown_contact_service_keeps_required_placeholder(self):
        p = self.page
        for prefix, placeholder in (('', 'Please select'), ('/zh-cn', '请选择')):
            with self.subTest(locale=prefix):
                url = self.base + prefix + '/contact.html?service=unknown'
                p.goto(url)
                select = p.locator('#cf-service')
                expect(select).to_have_value('')
                expect(select.locator('option:checked')).to_have_text(placeholder)
                p.locator('#cf-name').fill('Demo Passenger')
                p.locator('#cf-email').fill('travel@example.com')
                p.locator('#contact-submit').click()
                expect(select).to_be_focused()
                self.assertTrue(select.evaluate('field => field.validity.valueMissing && !!field.validationMessage'))
                expect(p).to_have_url(url)

    def test_booking_mail_and_consent_links(self):
        p = self.page
        p.goto(self.base + '/booking.html?mock=pending')
        p.locator('[data-vehicle-select="LUXURY_SEDAN_5"]').click()
        p.locator('[data-bk-concierge]').first.click()
        expect(p.locator('dialog[open] [data-chat-email]')).to_have_attribute('href', re.compile(r'^mailto:booking@lyctai\.com\?'))
        p.keyboard.press("Escape")
        consent = p.locator('.bk-consent')
        expect(consent.get_by_role('checkbox')).to_have_count(2)
        expect(consent.get_by_role('link')).to_have_count(2)
        for label, path, heading in (
            ('Terms of Service', '/terms.html', 'User Agreement'),
            ('Privacy Policy', '/privacy.html', 'Privacy Policy'),
        ):
            with p.expect_popup() as opened:
                consent.get_by_role('link', name=label).click()
            policy = opened.value
            expect(policy).to_have_url(self.base + path)
            expect(policy.get_by_role('heading', name=heading, exact=True)).to_be_visible()
            expect(policy.get_by_role('heading', name=re.compile('Disclaimers and liability'))).to_have_count(0)
            if path == '/terms.html':
                expect(policy.get_by_role('heading', name=re.compile('Liability and events beyond our control'))).to_have_count(1)
            policy.close()
        p.locator('#bk-pname').fill("Sample Passenger")
        p.locator('#bk-pemail').fill('travel@example.com')
        p.locator('#bk-pphone').fill("13800138000")
        p.locator('#bk-flight').fill("CZ3101")
        p.locator('[data-f=consentTerms]').check()
        p.locator('#bk-submit-form [type=submit]').click()
        expect(p.locator('[data-ferr=consent]')).to_contain_text('Please agree to both')
        p.locator('[data-f=consentPrivacy]').check()
        p.locator('#bk-submit-form [type=submit]').click()
        p.locator('.bk-confirmed [data-bk-concierge]').click()
        expect(p.locator('dialog[open] [data-chat-email]')).to_have_attribute('href', re.compile(r'^mailto:booking@lyctai\.com\?'))
        p.keyboard.press("Escape")
        p.get_by_role('link', name='View my trip').click()
        expect(p.get_by_role('link', name='Email the concierge')).to_have_attribute('href', re.compile(r'^mailto:booking@lyctai\.com\?'))

    def test_address_reply_after_focus_changed(self):
        p = self.page
        p.goto(self.base + "/index.html?mock=ok")
        p.locator("[data-tab=city]").click()
        p.evaluate("""() => {
          LyctBookingApi.suggest = () => new Promise(resolve => {
            window.finishLookup = () => resolve({places: [{name:'Hotel', city:'广州'}]});
          });
        }""")
        p.locator('[data-addr-input=origin]').fill("Hotel")
        p.wait_for_function("typeof finishLookup === 'function'")
        dest = p.locator('[data-addr-input=dest]')
        dest.focus()
        p.evaluate("finishLookup()")
        expect(dest).to_be_focused()
        expect(p.locator('.bw-address-results:visible')).to_have_count(0)

    def test_booking_navigation_starts_a_new_itinerary(self):
        p = self.page
        p.goto(self.base + "/")
        p.locator('header a[data-nav-key="booking"]').click()
        expect(p.get_by_role("heading", name="Book a ride")).to_be_visible()
        self.assertEqual(urlsplit(p.url).path, "/book.html")
        expect(p.locator('#ly-mobile-menu a[href*="/book.html"]')).to_have_attribute("aria-current", "page")
        p.locator('[data-tab="charter"]').click()
        p.locator('[data-addr-input="origin"]').fill("Station pickup")
        p.locator('.bw-submit-btn').click()
        expect(p.locator('[data-bk-modify]').first).to_be_visible()
        self.assertEqual(urlsplit(p.url).query, "")
        self.assertEqual(p.evaluate("JSON.parse(sessionStorage.getItem('lyct-booking-draft')).origin.address"), "Station pickup")
        p.locator('header a[data-nav-key="booking"]').click()
        expect(p.get_by_role("heading", name="Book a ride")).to_be_visible()
        expect(p.locator('#bk-submit-form')).to_have_count(0)

    def test_private_trip_refresh_reads_new_status_and_handles_expiry(self):
        p = self.page
        token = "A" * 64
        responses = [
            {"bookingNo": "WEB-TEST", "state": "QUOTED_PENDING", "useTime": (datetime.now(timezone.utc) + timedelta(days=1)).isoformat(),
             "orderType": "CITY_TRIP", "vehicleType": "BUSINESS_MPV_7", "originCity": "广州",
             "originAddress": "珠江新城测试地址", "originNameEn": "QA office",
             "estimate": {"total": 600, "currency": "CNY"}, "quote": {"total": 680, "currency": "CNY"}},
            {"bookingNo": "WEB-TEST", "state": "CONVERTED", "order": {"state": "ASSIGNED", "publicNo": "TRIP-TEST"}},
        ]
        queries = []

        def trip_response(route):
            queries.append(route.request.post_data_json)
            self.assertNotIn(token, route.request.url)
            if responses:
                route.fulfill(json=responses.pop(0))
            else:
                route.fulfill(status=404, json={"code": "TRIP_UNAVAILABLE"})

        p.route("**/api/public/website-bookings/trip", trip_response)
        p.goto(self.base + "/trip.html#" + token)
        expect(p.get_by_role("heading", name="Quote ready to confirm")).to_be_visible()
        expect(p.locator("dl")).to_contain_text("Guangzhou")
        expect(p.locator("dl")).to_contain_text("QA office")
        expect(p.locator(".trip-driver-address")).to_have_text("Chinese address (for your driver) 珠江新城测试地址")
        expect(p.locator("dl")).to_contain_text("680")
        reply = urlsplit(p.get_by_role("link", name="Reply to the quote on WhatsApp").get_attribute("href"))
        self.assertEqual((reply.hostname, reply.path), ("wa.me", "/8615822918415"))
        message = parse_qs(reply.query)["text"][0]
        self.assertIn("WEB-TEST", message)
        self.assertIn("680", message)
        self.assertNotIn(token, message)
        p.get_by_role("button", name="Save trip on this device").click()
        expect(p.get_by_role("status").filter(has_text="Saved on this device")).to_be_visible()
        p.get_by_role("button", name="Refresh status").press("Enter")
        expect(p.get_by_role("heading", name="Dispatch confirmed")).to_be_visible()
        expect(p.get_by_role("button", name="Refresh status")).to_be_focused()
        expect(p.locator("dl")).to_contain_text("TRIP-TEST")
        p.get_by_role("button", name="Refresh status").click()
        expect(p.get_by_role("heading", name="Trip link unavailable")).to_be_visible()
        self.assertEqual(queries, [{"viewToken": token}] * 3)
        p.get_by_role("link", name="My trips on this device").click()
        expect(p.get_by_role("link", name="WEB-TEST", exact=False)).to_be_visible()
        expect(p.get_by_role("link", name="Email the concierge")).to_be_visible()

    def test_completed_round_trip_expires_thirty_days_after_return(self):
        p = self.page
        now = datetime(2026, 12, 3, 12, tzinfo=timezone.utc)
        p.clock.set_fixed_time(now)
        token = "T" * 64
        key = "lyct-guest-trip-v1:WEB-RETURN"
        trip = {"bookingNo": "WEB-RETURN", "state": "CONVERTED", "order": {"state": "COMPLETED"},
                "useTime": (now - timedelta(days=35)).isoformat(), "returnTime": (now - timedelta(days=29)).isoformat()}
        p.route("**/website-bookings/trip", lambda route: route.fulfill(json=trip))
        p.goto(self.base + "/trip.html#" + token)
        save = p.get_by_role("button", name="Save trip on this device")
        p.evaluate("""() => {
          window.restoreStorage = Storage.prototype.setItem;
          Storage.prototype.setItem = () => { throw new Error('Storage unavailable'); };
        }""")
        save.click()
        expect(p.get_by_role("status").filter(has_text="Device storage unavailable")).to_be_visible()
        p.evaluate("() => { Storage.prototype.setItem = window.restoreStorage; }")
        save.click()
        expect(p.get_by_role("status").filter(has_text="Saved on this device")).to_be_visible()
        saved = p.evaluate("key => JSON.parse(localStorage.getItem(key))", key)
        cutoff = now + timedelta(days=1)
        self.assertEqual(saved["expires"], int(cutoff.timestamp() * 1000))
        self.assertEqual(saved["returnTime"], trip["returnTime"])
        p.clock.set_fixed_time(cutoff)
        p.get_by_role("link", name="My trips on this device").click()
        expect(p.get_by_text("No trips saved on this device.", exact=False)).to_be_visible()
        p.goto(self.base + "/trip.html#" + token)
        p.get_by_role("button", name="Save trip on this device").click()
        expect(p.get_by_role("status").filter(has_text="30-day saving period")).to_be_visible()
        self.assertIsNone(p.evaluate("key => localStorage.getItem(key)", key))
        expect(p.get_by_role("heading", name="Ride completed")).to_be_visible()

    def test_old_trip_links_and_missing_dates_keep_their_original_deadlines(self):
        p = self.page
        now = datetime(2026, 12, 3, 12, tzinfo=timezone.utc)
        p.clock.set_fixed_time(now)
        p.goto(self.base + "/trip.html")
        rows = p.evaluate("""() => {
          const day = 86400000, now = Date.now(), token = 'H'.repeat(64);
          const at = days => new Date(now + days * day).toISOString();
          const put = (ref, use, saved, expires) => localStorage.setItem('lyct-guest-trip-v1:' + ref,
            JSON.stringify({ref, token, useTime:at(use), saved:now+saved*day, expires:now+expires*day}));
          put('past', -31, -1, 29);
          put('within', -29, -1, 29);
          put('return', -35, -40, 15);
          const api = window.LyctTripLinks;
          api.remember({bookingNo:'invalid-return', viewToken:token, useTime:at(-29), returnTime:'invalid'});
          api.remember({bookingNo:'undated', viewToken:token});
          return Object.fromEntries(api.recent().map(row => [row.ref, (row.expires-now)/day]));
        }""")
        self.assertEqual(rows, {"within": 1, "return": 15, "invalid-return": 1, "undated": 30})
        self.assertIsNone(p.evaluate("localStorage.getItem('lyct-guest-trip-v1:past')"))
        self.assertEqual(p.evaluate("JSON.parse(localStorage.getItem('lyct-guest-trip-v1:within')).expires"),
                         int((now + timedelta(days=1)).timestamp() * 1000))
        p.clock.set_fixed_time(now + timedelta(days=5))
        save_undated = "() => LyctTripLinks.remember({bookingNo:'undated', viewToken:'H'.repeat(64)})"
        self.assertIs(p.evaluate(save_undated), True)
        self.assertEqual(p.evaluate("JSON.parse(localStorage.getItem('lyct-guest-trip-v1:undated')).expires"),
                         int((now + timedelta(days=30)).timestamp() * 1000))
        p.clock.set_fixed_time(now + timedelta(days=30))
        self.assertIsNone(p.evaluate(save_undated))
        self.assertIsNone(p.evaluate("localStorage.getItem('lyct-guest-trip-v1:undated')"))

    def test_shared_receipt_address_without_local_receipt_uses_trip_recovery(self):
        p = self.page
        p.goto(self.base + "/booking.html?t=CITY_TRIP&at=2027-01-02T10%3A00%3A00%2B08%3A00&o=Mock+Pickup&oc=广州#confirmed")
        p.wait_for_url("**/trip.html")
        expect(p.locator('#bk-submit-form')).to_have_count(0)
        expect(p.get_by_role("link", name="Contact us on WhatsApp")).to_be_visible()

    def test_desktop_airport_picker_clears_its_field_and_returns_focus(self):
        p = self.page
        p.set_viewport_size({"width": 1024, "height": 720})
        p.emulate_media(reduced_motion="reduce")
        p.goto(self.base + "/?mock=ok", wait_until="domcontentloaded")
        picker = p.locator('[data-picker="airport"]')
        trigger = picker.get_by_role("button")
        trigger.press("Enter")
        search = picker.get_by_role("combobox")
        expect(search).to_be_focused()
        panel = picker.locator(".bw-picker-panel").bounding_box()
        label = p.locator(".bw-col").filter(has=picker).locator(".bw-label").bounding_box()
        self.assertLessEqual(panel["y"] + panel["height"], label["y"])
        self.assertGreaterEqual(panel["x"], 0)
        self.assertLessEqual(panel["x"] + panel["width"], 1024)
        search.press("Escape")
        expect(picker.locator(".bw-picker-panel")).to_be_hidden()
        expect(trigger).to_be_focused()

    def test_mobile_keyboard_keeps_address_suggestions_and_concierge_reachable(self):
        # Desktop browser automation can pan and shrink the visual viewport independently
        # of layout here, as happens when a phone shows its keyboard and accessory bar.
        for lang, channel in (("zh-CN", WECHAT_SUPPORT), ("en", "https://wa.me/")):
            with self.subTest(lang=lang):
                context = self.browser.new_context(viewport={"width": 390, "height": 844},
                                                   is_mobile=True, has_touch=True, reduced_motion="reduce")
                self.addCleanup(context.close)
                p = context.new_page()
                p.goto(self.base + "/?mock=ok")
                p.locator("html").evaluate("(el, lang) => { el.lang = lang; }", lang)
                address = p.locator("[data-addr-input=dest]")
                address.tap()
                expect(address).to_be_focused()
                p.evaluate("""() => {
                  Object.defineProperties(visualViewport, {
                    height: {configurable: true, value: 340},
                    offsetTop: {configurable: true, value: 65},
                    pageTop: {configurable: true, get() { return window.scrollY + 65; }}
                  });
                  visualViewport.dispatchEvent(new Event('resize'));
                  visualViewport.dispatchEvent(new Event('scroll'));
                }""")
                link = p.locator("#home-booking-widget [data-bw-quote]:visible")
                hit_test = """el => {
                  const r = el.getBoundingClientRect();
                  const top = visualViewport.pageTop - window.scrollY;
                  const bottom = top + visualViewport.height - 36;
                  return r.top >= top && r.bottom <= bottom &&
                    el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
                }"""
                p.wait_for_function(hit_test, timeout=5000, arg=address.element_handle())
                expect(link).to_have_count(1)
                expect(link).to_have_attribute("href", re.compile("^" + re.escape(channel)))
                p.wait_for_function(hit_test, timeout=5000, arg=link.element_handle())
                address.fill("广州酒店" if lang == "zh-CN" else "Hotel")
                option = p.locator(".bw-address-results:visible [role=option]").first
                expect(option).to_be_visible()
                p.wait_for_function(hit_test, timeout=5000, arg=option.element_handle())
                self.assertTrue(link.evaluate(hit_test))
                # Safari can report an offset that already includes its automatic page pan.
                p.evaluate("""() => {
                  Object.defineProperties(visualViewport, {
                    offsetTop: {configurable: true, value: 290},
                    pageTop: {configurable: true, get() { return window.scrollY; }}
                  });
                  visualViewport.dispatchEvent(new Event('scroll'));
                }""")
                p.evaluate("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
                for control in (address, link, option):
                    p.wait_for_function(hit_test, timeout=5000, arg=control.element_handle())
                expect(address).to_be_focused()
                option.tap()
                expect(option).to_be_hidden()
                self.assertTrue(address.input_value())

    def test_home_guide_expands_on_field_interaction_and_collapses_on_dismissal(self):
        p = self.page
        p.emulate_media(reduced_motion="reduce")
        for width in (1280, 390):
            with self.subTest(width=width):
                p.set_viewport_size({"width": width, "height": 850})
                p.goto(self.base + "/?mock=ok")
                guide = p.locator(".bw-guide")
                bar = p.locator(".bw-glass-bar")
                expect(bar).to_be_visible()
                expect(guide).to_be_hidden()
                p.locator("[data-tab=city]").click()
                p.locator("[data-addr-input=origin]").hover()
                expect(guide).to_be_hidden()
                idle_height = bar.bounding_box()["height"]

                origin = p.locator("[data-addr-input=origin]")
                origin.click()
                expect(guide).to_be_visible()
                expect(guide.locator(".bw-guide__detail")).to_be_in_viewport(ratio=1)
                expect(origin).to_be_in_viewport()
                self.assertGreater(bar.bounding_box()["height"], idle_height)
                origin.fill("Hotel")
                p.mouse.click(3, 400)
                expect(guide).to_be_hidden()
                expect(origin).to_have_value("Hotel")
                self.assertAlmostEqual(bar.bounding_box()["height"], idle_height, delta=1)

                destination = p.locator("[data-addr-input=dest]")
                destination.click()
                expect(guide).to_be_visible()
                p.keyboard.press("Escape")
                expect(guide).to_be_hidden()
                destination.click()
                expect(guide).to_be_visible()
                bar.click(position={"x": 5, "y": 5})
                expect(guide).to_be_hidden()

                p.locator("[data-open-panel=date]").click()
                expect(guide).to_be_visible()
                expect(p.locator(".bw-drawer")).to_be_visible()
                p.mouse.click(3, 400)
                expect(guide).to_be_hidden()
                expect(p.locator(".bw-drawer")).to_be_hidden()

                p.locator("[data-open-panel=time]").press("Enter")
                expect(guide).to_be_visible()
                p.keyboard.press("Escape")
                expect(guide).to_be_hidden()
                self.assertAlmostEqual(bar.bounding_box()["height"], idle_height, delta=1)

    def test_home_expanded_booking_stays_inside_the_current_viewport(self):
        p = self.page
        p.emulate_media(reduced_motion="reduce")
        for width, height, initial_scroll in ((1470, 782, 0), (1280, 650, 120), (768, 780, 0), (375, 667, 90)):
            with self.subTest(width=width, height=height):
                p.set_viewport_size({"width": width, "height": height})
                p.goto(self.base + "/?mock=ok")
                bar = p.locator(".bw-glass-bar")
                expect(bar).to_be_visible()
                p.evaluate("document.fonts.ready")
                p.evaluate("(y) => window.scrollTo({top: y, behavior: 'instant'})", initial_scroll)
                for field in ("[data-addr-input=dest]", "[data-open-panel=date]", "[data-open-panel=time]"):
                    trigger = p.locator(field)
                    expect(trigger).to_be_in_viewport(ratio=1)
                    scroll_before = p.evaluate("window.scrollY")
                    field_box = trigger.bounding_box()
                    p.mouse.click(field_box["x"] + field_box["width"] / 2,
                                  field_box["y"] + field_box["height"] / 2)
                    expect(p.locator(".bw-guide")).to_be_visible()
                    p.evaluate("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
                    self.assertAlmostEqual(p.evaluate("window.scrollY"), scroll_before, delta=1)
                    box = bar.bounding_box()
                    self.assertGreaterEqual(box["x"], -1)
                    self.assertGreaterEqual(box["y"], -1)
                    self.assertLessEqual(box["x"] + box["width"], width + 1)
                    self.assertLessEqual(box["y"] + box["height"], height + 1)
                    p.keyboard.press("Escape")
                    expect(p.locator(".bw-guide")).to_be_hidden()
                    self.assertAlmostEqual(p.evaluate("window.scrollY"), scroll_before, delta=1)

    def test_home_booking_animates_up_and_returns_to_its_original_position(self):
        p = self.page
        p.emulate_media(reduced_motion="no-preference")
        p.set_viewport_size({"width": 1470, "height": 782})
        p.goto(self.base + "/?mock=ok")
        field = p.locator("[data-addr-input=dest]")
        expect(field).to_be_visible()
        p.evaluate("document.fonts.ready")
        bar = p.locator(".bw-glass-bar")
        bar.evaluate("el => Promise.allSettled(el.getAnimations().map(animation => animation.finished))")
        # Sample the real Web Animation on its timeline so a slow browser
        # cannot skip the intermediate layouts we need to verify.
        bar.evaluate("""el => {
          const animate = el.animate.bind(el);
          el.animate = (...args) => {
            const motion = animate(...args);
            motion.pause();
            motion.currentTime = 0;
            el.bookingMotion = motion;
            return motion;
          };
        }""")
        start = bar.bounding_box()
        for opening in (True, False):
            bar.evaluate("el => { delete el.bookingMotion; }")
            if opening:
                field.click()
            else:
                p.mouse.click(3, 400)
            frames = bar.evaluate("""async el => {
              const motion = el.bookingMotion;
              if (!motion) throw new Error('The booking form did not start an animation');
              await motion.ready;
              const finished = new Promise(resolve => motion.addEventListener('finish', resolve, {once: true}));
              const duration = motion.effect.getTiming().duration;
              const frames = Array.from({ length: 9 }, (_, frame) => {
                motion.currentTime = duration * frame / 8;
                const rect = el.getBoundingClientRect();
                return [rect.top, rect.bottom, window.scrollY];
              });
              motion.finish();
              await finished;
              return frames;
            }""")
            tops = [frame[0] for frame in frames]
            self.assertGreater(len({round(y) for y in tops}), 3)
            self.assertEqual(tops, sorted(tops, reverse=opening))
            self.assertTrue(all(top >= -1 and bottom <= 783 and scroll == 0 for top, bottom, scroll in frames))
            settled = bar.bounding_box()
            self.assertAlmostEqual(settled["y"], tops[-1], delta=1)
            self.assertLessEqual(settled["y"] + settled["height"], 783)
            self.assertEqual(p.evaluate("window.scrollY"), 0)
            if opening:
                self.assertLess(tops[-1], start["y"] - 10)
            else:
                self.assertAlmostEqual(tops[-1], start["y"], delta=1)
                self.assertAlmostEqual(settled["height"], start["height"], delta=1)

    def test_booking_types_keep_the_same_bounds(self):
        p = self.page
        p.goto(self.base + "/?mock=ok")
        for width in (320, 390, 768, 1024, 1440):
            p.set_viewport_size({"width": width, "height": 900})
            for lang in ("en", "zh-CN"):
                p.locator("html").evaluate("(el, lang) => { el.lang = lang; }", lang)
                baseline = None
                for mode in ("airport", "city", "charter"):
                    p.locator(f'[data-tab="{mode}"]').click()
                    bounds = p.locator(".bw-glass-bar").bounding_box()
                    if baseline:
                        for dimension in bounds:
                            self.assertAlmostEqual(bounds[dimension], baseline[dimension], delta=1)
                    baseline = bounds

    def test_city_directory_scrolls_to_the_last_city_and_resets_after_search(self):
        p = self.page
        p.goto(self.base + "/?mock=ok")
        p.locator('[data-tab=city]').click()
        for role in ("origin", "dest"):
            picker = p.locator(f'[data-picker={role}]')
            picker.locator('button').click()
            cities = picker.get_by_role("listbox")
            search = picker.get_by_role("combobox")
            last = cities.get_by_role("option").last
            name = last.inner_text()
            self.assertGreater(cities.evaluate("e => e.scrollHeight"), cities.evaluate("e => e.clientHeight"))
            cities.hover()
            p.mouse.wheel(0, cities.evaluate("e => e.scrollHeight"))
            expect(last).to_be_in_viewport()
            search.fill("zhou")
            self.assertGreater(cities.get_by_role("option").count(), 6)
            self.assertEqual(cities.evaluate("e => e.scrollTop"), 0)
            search.fill("")
            search.press("ArrowUp")
            expect(last).to_have_attribute("aria-selected", "true")
            search.press("Enter")
            expect(picker.locator('button')).to_contain_text(name)

    def test_english_city_search_to_vehicle_submission(self):
        p = self.page
        p.goto(self.base + "/?mock=ok")
        p.locator('[data-tab=city]').click()
        p.locator('[data-picker=origin] button').click()
        picker = p.locator('[data-picker=origin]')
        self.assertGreater(picker.get_by_role("option").count(), 6)
        search = picker.get_by_role("combobox")
        search.fill("xianggang")
        expect(picker.get_by_role("option")).to_have_text("Hong Kong")
        search.press("ArrowDown")
        search.press("Enter")
        destination = p.locator('[data-picker=dest]')
        destination.locator('button').click()
        destination.get_by_role('combobox').fill('Hong Kong')
        destination.get_by_role('option', name='Hong Kong').click()
        p.locator('[data-addr-input=origin]').fill("Test hotel")
        p.locator('[data-addr-input=dest]').fill("Test office")
        p.locator('.bw-submit-btn').click()
        p.wait_for_url("**/booking.html?**")
        self.assertEqual(p.evaluate("JSON.parse(sessionStorage.getItem('lyct-booking-draft')).origin.city"), "香港")
        self.assertEqual(parse_qs(urlsplit(p.url).query), {"mock": ["ok"]})
        p.locator('[data-seat-group="7"]').click()
        p.locator('.bk-tier-picker [data-vehicle-select="LUXURY_MPV_7"]').click()
        photo = p.locator('.bk-stage-car')
        expect(photo).to_have_attribute("src", "/assets/fleet/2026-12/alphard-autohome-960.png")
        expect(photo).to_have_attribute("alt", "Toyota Alphard")
        selected_url = photo.evaluate("async img => { await img.decode(); return img.currentSrc; }")
        self.assertRegex(urlsplit(selected_url).path, r"^/assets/fleet/2026-12/alphard-autohome-(480|960|1600|2400)\.webp$")
        p.locator('#bk-pname').fill("Test Rider")
        p.locator('#bk-pemail').fill('travel@example.com')
        p.locator('#bk-pphone').fill("13800000000")
        for field in ("consentTerms", "consentPrivacy"):
            p.locator(f'[data-f={field}]').check()
        p.locator('#bk-submit-form [type=submit]').click()
        expect(p.locator('.bk-confirmed')).to_contain_text("Luxury MPV", timeout=15000)
        self.assertEqual(parse_qs(urlsplit(p.url).query), {"mock": ["ok"]})
        p.reload()
        expect(p.locator('.bk-confirmed')).to_contain_text("Luxury MPV")
        p.locator('[data-ly-lang-toggle]:visible').first.click()
        receipt = p.locator('.bk-confirmed')
        expect(receipt.locator('.bk-concierge-actions [data-bk-chat]')).to_have_attribute('href', WECHAT_SUPPORT)
        expect(receipt.locator('a[href*="wa.me"]')).to_have_count(0)

    def test_receipt_contact_notice_at_four_hour_boundary(self):
        p = self.page
        now = datetime(2027, 1, 2, tzinfo=timezone.utc)
        p.clock.set_fixed_time(now)
        p.goto(self.base + "/booking.html?mock=ok")
        for minutes in (240, 241):
            with self.subTest(minutes=minutes):
                pickup = (now + timedelta(minutes=minutes)).isoformat()
                p.evaluate("""useTime => {
                  const draft = {orderType:'CITY_TRIP', useTime,
                    origin:{address:'Station',city:'广州'}, dest:{address:'Hotel',city:'广州'}};
                  sessionStorage.setItem('lyct-booking-draft', JSON.stringify(draft));
                  sessionStorage.setItem('lyct-booking-confirmed', JSON.stringify({
                    bookingNo:'WEB-BOUNDARY', orderType:draft.orderType, useTime,
                    originAddress:'Station', destAddress:'Hotel'
                  }));
                }""", pickup)
                p.reload()
                receipt = p.locator('.bk-confirmed')
                expect(receipt).to_contain_text("Our concierge will contact you by phone")
                urgent = receipt.locator('.bk-confirmed__lead').filter(has_text="within 15 minutes")
                if minutes == 240:
                    expect(urgent.get_by_role("link", name="+86 158 2291 8415")).to_have_attribute("href", "tel:+8615822918415")
                    expect(urgent.get_by_role("link", name="WhatsApp")).to_be_visible()
                else:
                    expect(urgent).to_have_count(0)

    def test_private_booking_transport_and_shared_link(self):
        p = self.page
        reference = 'WEB202612120001'
        trip_token = 'S' * 64
        records, navigations, frames = [], [], []
        # Offline CI exercises the actual page config with a deterministic tag transport.
        # Set LYCT_TEST_GOOGLE_TAG to a downloaded gtag.js to exercise the vendor build.
        vendor = os.getenv("LYCT_TEST_GOOGLE_TAG")
        probe = """const config = Array.from(window.dataLayer || []).find(c => c[0] === 'config');
          fetch('https://www.google-analytics.com/g/collect', {method:'POST',
            mode:'no-cors',body:JSON.stringify({url:location.href, options:config && config[2]})});"""
        def capture(route):
            req = route.request
            records.append((req.url, req.post_data or "", req.all_headers()))
            frames.append(req.frame.page.url)
            if urlsplit(req.url).hostname == "www.googletagmanager.com" and "/gtag/js?" in req.url:
                route.fulfill(content_type="application/javascript", body=Path(vendor).read_bytes() if vendor else probe)
            else:
                route.fulfill(status=204, headers={"Access-Control-Allow-Origin":"*"})

        p.route(GOOGLE_REQUEST, capture)
        p.on("framenavigated", lambda frame: navigations.append(frame.url) if frame == p.main_frame else None)
        p.goto(self.base + "/privacy.html#advertising")
        self.assertEqual(records, [])
        p.locator('[data-ad-choice=granted]').click()
        p.goto(self.base + "/?mock=ok")
        p.locator('[data-tab=city]').click()
        p.locator('[data-addr-input=origin]').fill("Private Station 711")
        p.locator('[data-addr-input=dest]').fill("Private Office 592")
        p.locator('.bw-submit-btn').click()
        p.locator('.bk-stage').wait_for()
        p.locator('[data-bk-modify]').first.click()
        p.locator('[data-addr-input=origin]').fill('Revised Station 317')
        p.locator('.bw-submit-btn').click()
        p.locator('.bk-stage').wait_for()
        p.reload()
        expect(p.locator('#booking-app')).to_contain_text('Revised Station 317')
        draft = p.evaluate("JSON.parse(sessionStorage.getItem('lyct-booking-draft'))")
        config = p.evaluate("Array.from(dataLayer).find(c=>c[0]==='config')[2]")
        self.assertEqual(config["page_location"], self.base + "/booking.html")
        self.assertEqual(config["page_referrer"], "")
        p.locator('.bk-stage').wait_for()
        p.locator('#bk-pname').fill("Private Rider 319")
        p.locator('#bk-pemail').fill('travel@example.com')
        p.locator('#bk-pphone').fill("13823456789")
        for field in ("consentTerms", "consentPrivacy"):
            p.locator(f'[data-f={field}]').check()
        expect(p.locator('#bk-pphone')).to_have_value("138 2345 6789")
        p.route('**/api/public/website-bookings', lambda route: route.fulfill(json={
            'bookingNo': reference, 'viewToken': trip_token, 'total': 480, 'currency': 'CNY',
        }))
        p.evaluate("history.replaceState(null, '', '/booking.html?mock=off')")
        p.locator('#bk-submit-form [type=submit]').click()
        expect(p.locator('.bk-confirmed')).to_be_visible(timeout=10000)
        event = p.evaluate("dataLayer.find(row=>row.event==='lyct_bookingSubmit')")
        self.assertEqual(set(event) - {"gtm.uniqueEventId"}, {"event","transaction_id"})
        self.assertEqual(event['transaction_id'], reference)
        p.evaluate('(bookingNo) => LyctTracking.reportBookingSubmit({bookingNo})', reference)
        self.assertEqual(p.evaluate("dataLayer.filter(row=>row.event==='lyct_bookingSubmit').length"), 1)
        trip_href = p.get_by_role("link", name="View my trip").get_attribute("href")
        shared = urljoin(p.url, trip_href)
        self.assertEqual(urlsplit(shared).fragment, trip_token)
        self.assertTrue(any("/gtag/js?" in url for url, _, _ in records))
        self.assertTrue(any("/gtag/js?" not in url for url, _, _ in records))
        # Share to a separate browser profile that already permits advertising.
        consent = p.evaluate("localStorage.getItem('lyct-ad-consent')")
        other = self.browser.new_page(storage_state={"cookies": [], "origins": [
            {"origin": self.base, "localStorage": [{"name": "lyct-ad-consent", "value": consent}]}
        ]})
        self.addCleanup(other.close)
        other.route(GOOGLE_REQUEST, capture)
        other.route('**/api/public/website-bookings/trip', lambda route: route.fulfill(json={
            'bookingNo': reference, 'state': 'RECEIVED', 'orderType': 'CITY_TRIP',
            'useTime': draft['useTime'], 'originCity': '广州', 'originAddress': 'Private Station 711',
        }))
        other.goto(shared)
        expect(other.get_by_role("heading", name="Request received")).to_be_visible()
        expect(other.locator('.trip-ref')).to_have_text(event["transaction_id"])
        self.assertFalse(any("/trip.html" in url for url in frames))
        markers = ["Private Station 711", "Revised Station 317", "Private Office 592", "Private Rider 319",
                   "13823456789", "138 2345 6789", draft["origin"]["city"], draft["useTime"][:16], urlsplit(shared).fragment]
        observed = json.dumps([records, navigations], ensure_ascii=False)
        for _ in range(3):
            observed = unquote_plus(observed)
        for private in markers:
            self.assertNotIn(private, observed)
        print(f"Privacy capture: {len(records)} Google requests inspected; no private markers.")

    def test_local_booking_preview_does_not_emit_ads_lead(self):
        p = self.page
        self.watch_google()
        p.goto(self.base + '/privacy.html#advertising')
        with p.expect_request(GOOGLE_REQUEST):
            p.locator('[data-ad-choice=granted]').click()
        p.goto(self.base + '/?mock=ok')
        self.submit_city_ride()
        self.assertTrue(p.evaluate("window.dataLayer.some(row => row[0] === 'config')"))
        self.assertFalse(p.evaluate("window.dataLayer.some(row => row.event === 'lyct_bookingSubmit')"))

    def test_legacy_link_is_clean_before_measurement(self):
        p = self.page
        seen = []
        def inspect_tag(route):
            seen.append((route.request.frame.page.url, route.request.headers.get('referer')))
            route.fulfill(content_type="application/javascript", body="")
        p.route("**/gtag/js?**", inspect_tag)
        p.goto(self.base + "/privacy.html#advertising")
        with p.expect_request("**/gtag/js?**"):
            p.locator('[data-ad-choice=granted]').click()
        seen.clear()
        p.goto(self.base + "/booking.html?t=CITY_TRIP&at=2027-01-02T10:00:00%2B08:00&o=Legacy+Station&d=Legacy+Office&mock=ok")
        expect(p.locator('#booking-app')).to_contain_text('Legacy Station')
        self.assertEqual(seen, [(self.base + "/booking.html?mock=ok", None)])
        p.reload()
        expect(p.locator('#booking-app')).to_contain_text('Legacy Office')

    def test_map_city_matches_directory_and_quote_payload(self):
        p = self.page
        selected_city = {}
        p.route("**/api/public/client-rates/address-suggestions?*",
                lambda route: route.fulfill(json={"places": [selected_city]}))
        p.route("**/api/public/leads/form-token",
                lambda route: route.fulfill(json={"token": "test-quote-token"}))
        p.route("**/api/public/website-bookings/quote",
                lambda route: route.fulfill(json={"vehicles": []}))
        for map_city, canonical, label in [
            ("香港特别行政区", "香港", "Hong Kong"),
            ("澳门特别行政区", "澳门", "Macau"),
            ("喀什地区", "喀什地区", "Kashgar"),
            ("喀什", "喀什地区", "Kashgar"),
            ("Unmapped city", "广州", "Guangzhou"),
        ]:
            with self.subTest(city=map_city):
                selected_city.update(name="Test hotel", city=map_city, lat=23.1, lng=113.2)
                p.goto(self.base + "/?mock=off")
                p.locator('[data-tab=city]').click()
                p.locator('[data-addr-input=origin]').fill("Test station")
                p.locator('[data-addr-input=dest]').fill("Test hotel")
                p.get_by_role("option").filter(has_text="Test hotel").click()
                expect(p.locator('[data-picker=dest]')).to_contain_text(label)
                with p.expect_request("**/api/public/website-bookings/quote") as quote:
                    p.locator('.bw-submit-btn').click()
                self.assertEqual(quote.value.post_data_json["dest"]["city"], canonical)

    def test_ime_commits_one_lookup_and_cached_backspace_reuses_results(self):
        p = self.page
        queries = []
        def lookup(route):
            keyword = parse_qs(urlsplit(route.request.url).query)["keyword"][0]
            queries.append(keyword)
            if keyword == "rate limit":
                route.fulfill(status=429, json={})
            else:
                route.fulfill(json={"places": [{"name": keyword, "city": "广州"}]})
        p.route("**/api/public/client-rates/address-suggestions?*", lookup)
        p.goto(self.base + "/?mock=off")
        p.locator('[data-tab=city]').click()
        address = p.locator('[data-addr-input=origin]')
        address.focus()
        cdp = p.context.new_cdp_session(p)
        cdp.send("Input.imeSetComposition", {"text": "guangzhounan", "selectionStart": 0, "selectionEnd": 12})
        p.wait_for_timeout(350)
        self.assertEqual(queries, [])
        cdp.send("Input.insertText", {"text": "广州南站"})
        results = p.locator('.bw-address-results:visible strong')
        expect(results.first).to_have_text("广州南站")
        p.wait_for_timeout(400)
        self.assertEqual(queries, ["广州南站"])
        address.fill("广州南站酒店")
        expect(results.first).to_have_text("广州南站酒店")
        address.fill("广州南站")
        expect(results.first).to_have_text("广州南站")
        p.wait_for_timeout(350)
        self.assertEqual(queries, ["广州南站", "广州南站酒店"])
        address.fill("rate limit")
        expect(p.get_by_role("status").filter(has_text="Too many searches")).to_be_visible()
        address.fill("广州南站")
        expect(results.first).to_have_text("广州南站")
        expect(p.get_by_role("status").filter(has_text="Too many searches")).to_have_count(0)

    def test_english_railway_station_requires_matching_map_name_and_city(self):
        p = self.page
        queries = []
        places = [
            {"name": "广州南站地上停车场", "city": "广州市"},
            {"name": "广州南站", "city": "深圳市"},
            *[{"name": f"地铁出入口{i}", "city": "广州市"} for i in range(4)],
            {"name": "广州南站", "city": "广州市", "address": "地图返回的站点地址", "lat": 22.98, "lng": 113.26},
        ]

        def lookup(route):
            queries.append(parse_qs(urlsplit(route.request.url).query)["keyword"][0])
            route.fulfill(json={"places": places})

        p.route("**/api/public/client-rates/address-suggestions?*", lookup)
        p.goto(self.base + "/?mock=off")
        p.locator('[data-tab=city]').click()
        address = p.locator('[data-addr-input=origin]')
        results = p.locator('.bw-address-results:visible strong')
        address.fill("Guangzhou South train station")
        expect(results.first).to_have_text("Guangzhou South Railway Station")
        self.assertEqual(queries[-1], "广州南站")
        self.assertEqual(results.all_text_contents()[1:3], ["广州南站地上停车场", "广州南站"])
        results.first.click()
        expect(address).to_have_value("Guangzhou South Railway Station")
        expect(p.locator('.bw-driver-address')).to_contain_text('地图返回的站点地址')

        places.pop()  # The map no longer contains the station in the selected city.
        for term, keyword in [("GUANGZHOU SOUTH RAILWAY STATION", "广州南站"),
                              ("Shenzhen North Railway Station", "Shenzhen North Railway Station"),
                              ("Hotel near Guangzhou South Railway Station", "Hotel near Guangzhou South Railway Station")]:
            address.fill(term)
            expect(results.first).to_have_text("广州南站地上停车场")
            self.assertEqual(queries[-1], keyword)
            self.assertFalse(any("Railway Station" in label for label in results.all_text_contents()))

    def test_hong_kong_supplement_preserves_highlight_and_driver_address(self):
        p = self.page
        seen = []
        def capture_fast(route):
            seen.append(route.request.url)
            route.fulfill(json={"places": [
                {"name": "半岛酒店停车场", "address": "中间道", "city": "香港", "lat": 22.29251, "lng": 114.1768},
                {"name": "香港半岛酒店", "address": "尖沙咀梳士巴利道22号", "city": "香港", "lat": 22.2924, "lng": 114.1767},
                {"name": "Peninsula Boutique", "address": "Hotel arcade", "city": "香港", "lat": 22.2925, "lng": 114.1768},
            ]})
        def capture_supplement(route):
            p.evaluate("""() => {
              const input = document.querySelector('[data-addr-input=origin]');
              input.dispatchEvent(new KeyboardEvent('keydown', {key:'ArrowDown', bubbles:true, cancelable:true}));
              input.dispatchEvent(new KeyboardEvent('keydown', {key:'ArrowDown', bubbles:true, cancelable:true}));
            }""")
            route.fulfill(json={"places": [
                {"name": "香港半島酒店", "nameEn": "The Peninsula Hong Kong", "districtEn": "Yau Tsim Mong",
                 "address": "香港尖沙咀梳士巴利道22號", "city": "香港", "lat": 22.2925, "lng": 114.1768}
            ]})
        p.route("**/api/public/client-rates/address-suggestions?*", capture_fast)
        p.route("**/api/public/client-rates/hong-kong-address-suggestions?*", capture_supplement)
        p.goto(self.base + "/?mock=off")
        p.locator('[data-tab=city]').click()
        picker = p.locator('[data-picker=origin]')
        picker.locator('button').click()
        picker.get_by_role('combobox').fill('Hong Kong')
        picker.get_by_role('option', name='Hong Kong').click()
        p.evaluate("""() => {
          const supplement = LyctBookingApi.suggestHongKong.bind(LyctBookingApi);
          LyctBookingApi.suggestHongKong = async (...args) => {
            await new Promise(resolve => setTimeout(resolve, 700));
            return supplement(...args);
          };
        }""")
        search = p.locator('[data-addr-input=origin]')
        search.fill('Peninsula')
        results = p.locator('.bw-address-results:visible [role=option]')
        expect(results.nth(1)).to_contain_text('香港半岛酒店')
        expect(results.nth(1)).to_contain_text('The Peninsula Hong Kong')
        expect(results.nth(1)).to_contain_text('Yau Tsim Mong, Hong Kong')
        expect(results.nth(1)).to_have_attribute('aria-selected', 'true')
        expect(results).to_have_count(3)
        expect(results.nth(0)).to_contain_text('半岛酒店停车场')
        expect(results.nth(2)).to_contain_text('Peninsula Boutique')
        self.assertEqual(parse_qs(urlsplit(seen[0]).query)['source'], ['website'])
        search.press('Enter')
        expect(search).to_have_value('The Peninsula Hong Kong')
        expect(p.locator('.bw-driver-address')).to_have_text('Chinese address (for your driver) 尖沙咀梳士巴利道22号')

    def test_hong_kong_house_number_keeps_a_hotel_separate_from_nearby_shop(self):
        p = self.page
        shop = {
            "name": "Umai SushiKan(海运大厦店)", "city": "香港", "district": "油尖旺区",
            "address": "尖沙咀广东道3-27号海港城海运大厦地下OTG04号铺",
            "lat": 22.292594, "lng": 114.173796,
        }
        hotel = {
            "name": "THE MARCO POLO HONGKONG HOTEL", "nameEn": "THE MARCO POLO HONGKONG HOTEL",
            "address": "九龍尖沙咀廣東道3號海港城", "addressEn": "Harbour City, 3 Canton Road,Tsim Sha Tsui, Kowloon.",
            "city": "香港", "districtEn": "Yau Tsim Mong District", "lat": 22.2930134736737, "lng": 114.17404013801745,
        }
        p.route("**/api/public/client-rates/address-suggestions?*", lambda route: route.fulfill(json={"places": [
            shop,
            {"name": "Maison Francis Kurkdjian-Canton Road", "address": "尖沙咀广东道3号",
             "city": "香港", "lat": 22.292344, "lng": 114.173935},
            {"name": "Haglofs(海港城)", "city": "香港", "lat": 22.29225, "lng": 114.17121},
            {"name": "Victorinox-Tsim Sha Tsui", "city": "香港", "lat": 22.292168, "lng": 114.171298},
            {"name": "Du Hsiao Yueh(Tsim Sha Tsui)", "city": "香港", "lat": 22.292194, "lng": 114.171311},
            {"name": "Another shop", "city": "香港", "lat": 22.292392, "lng": 114.171392},
        ]}))
        p.route("**/api/public/client-rates/hong-kong-address-suggestions?*", lambda route: route.fulfill(json={"places": [
            {"name": "Another hotel", "nameEn": "Another hotel", "address": "彌敦道3號",
             "city": "香港", "lat": 22.2949, "lng": 114.1786},
            hotel
        ]}))
        p.goto(self.base + "/?mock=off")
        p.locator('[data-tab=city]').click()
        picker = p.locator('[data-picker=origin]')
        picker.locator('button').click()
        picker.get_by_role('combobox').fill('Hong Kong')
        picker.get_by_role('option', name='Hong Kong').click()
        search = p.locator('[data-addr-input=origin]')
        search.fill("3 Canton Road Tsim Sha Tsui")
        results = p.locator('.bw-address-results:visible [role=option]')
        expect(results).to_have_count(8)
        expect(results.first).to_contain_text(shop["name"])
        expect(results.nth(3)).to_contain_text(hotel["nameEn"])
        expect(results.nth(7)).to_contain_text("Another hotel")
        results.nth(3).click()
        expect(search).to_have_value(hotel["nameEn"])
        expect(p.locator('.bw-driver-address')).to_contain_text(hotel["address"])
        p.locator('[data-addr-input=dest]').fill('Destination')
        p.route("**/api/public/leads/form-token", lambda route: route.fulfill(json={"token": "test-quote-token"}))
        p.route("**/api/public/website-bookings/quote", lambda route: route.fulfill(json={"vehicles": []}))
        with p.expect_request("**/api/public/website-bookings/quote") as quote:
            p.locator('.bw-submit-btn').click()
        self.assertEqual(quote.value.post_data_json["origin"]["address"], hotel["address"])
        self.assertAlmostEqual(quote.value.post_data_json["origin"]["lat"], hotel["lat"])

    def test_operational_landmark_matches_punctuation_before_network(self):
        p = self.page
        p.route("**/data/booking-places.json?*", lambda route: route.fulfill(json={"landmarks": [
            {"name": "验收地址", "address": "验收区甲路一号", "nameEn": "QA Center", "aliases": ["QA Building"],
             "city": "广州", "district": "天河区", "lat": 23.1, "lng": 113.2}
        ]}))
        p.route("**/api/public/client-rates/address-suggestions?*", lambda route: route.fulfill(json={"places": []}))
        p.goto(self.base + "/?mock=off")
        p.locator('[data-tab=city]').click()
        address = p.locator('[data-addr-input=origin]')
        address.fill('Q.A. building')
        result = p.locator('.bw-address-results:visible [role=option]').first
        expect(result).to_contain_text('QA Center')
        expect(result).to_contain_text('Tianhe District, Guangzhou')
        result.click()
        expect(address).to_have_value('QA Center')
        address.fill('Missing English address')
        help_link = p.get_by_role('link', name='ask our concierge on WhatsApp')
        expect(help_link).to_be_visible()
        self.assertEqual(urlsplit(help_link.get_attribute('href')).hostname, "wa.me")

    def test_intercity_without_map_result_can_request_a_quote(self):
        p = self.page
        p.goto(self.base + "/?mock=ok")
        p.locator('[data-tab=charter]').click()
        p.locator('[data-charter-type=INTERCITY_TRIP]').click()
        p.locator('[data-addr-input=origin]').fill("Private pickup")
        p.locator('[data-addr-input=dest]').fill("Private drop-off")
        p.locator('.bw-submit-btn').click()
        expect(p.locator('.bw-feedback')).to_contain_text("online pricing")
        p.context.route("https://wa.me/**", lambda route: route.fulfill(status=200, body="WhatsApp handoff"))
        with p.expect_popup() as opened:
            p.locator('[data-bw-quote]').click()
        chat = opened.value
        chat.wait_for_load_state()
        target = urlsplit(chat.url)
        self.assertEqual((target.scheme, target.netloc, target.path), ("https", "wa.me", "/8615822918415"))
        summary = parse_qs(target.query)["text"][0]
        self.assertIn("Intercity", summary)
        self.assertIn("Guangzhou", summary)
        self.assertNotIn("Private", summary)
        chat.close()
        expect(p.locator('[data-addr-input=origin]')).to_have_value("Private pickup")

    def test_language_switch_changes_the_website_quote_channel(self):
        p = self.page
        p.goto(self.base + '/?mock=ok')
        quote = p.locator('[data-bw-quote]')
        english_href = quote.get_attribute('href')
        self.assertEqual(urlsplit(english_href).hostname, 'wa.me')
        expect(quote.locator('img')).to_have_attribute('src', '/assets/booking/whatsapp-brand.svg')
        language = p.locator('[data-ly-lang-toggle]:visible').first
        language.click()
        expect(quote).to_have_attribute('href', WECHAT_SUPPORT)
        expect(quote).to_have_accessible_name(re.compile('微信'))
        wechat_icon = quote.locator('img')
        expect(wechat_icon).to_have_attribute('src', '/assets/booking/wechat-brand.svg')
        self.assertGreater(wechat_icon.evaluate('async img => { await img.decode(); return img.naturalWidth; }'), 0)
        expect(p.locator('.bw-help-line a[href*="wa.me"]')).to_have_count(0)
        p.context.route(WECHAT_SUPPORT, lambda route: route.fulfill(body='WeChat handoff'))
        with p.context.expect_event('request', predicate=lambda req: req.url == WECHAT_SUPPORT):
            quote.click()
        for page in p.context.pages:
            if page != p:
                page.close()
        if p.url == WECHAT_SUPPORT:
            p.go_back()
        language.click()
        expect(quote).to_have_attribute('href', english_href)
        expect(quote).to_have_accessible_name(re.compile('WhatsApp'))

    def test_chinese_booking_and_private_trip_use_the_same_official_account(self):
        p = self.page
        p.goto(self.base + '/booking.html?mock=pending')
        p.locator('[data-vehicle-select="LUXURY_SEDAN_5"]').click()
        p.locator('#bk-pname').fill('Private Rider')
        p.locator('[data-ly-lang-toggle]:visible').first.click()
        action = p.locator('.bk-concierge-actions [data-bk-chat]').first
        expect(action).to_have_attribute('href', WECHAT_SUPPORT)
        p.locator('#bk-pax').fill('22')
        expect(p.locator('[data-capacity-hint] a').first).to_have_attribute('href', WECHAT_SUPPORT)
        expect(p.locator('#booking-app a[href*="wa.me"]')).to_have_count(0)

        token = 'C' * 64
        p.route('**/website-bookings/trip', lambda route: route.fulfill(json={
            'bookingNo': 'PRIVATE-REF', 'state': 'QUOTED_PENDING', 'quote': {'total': 800, 'currency': 'CNY'}
        }))
        p.goto(self.base + '/trip.html#' + token)
        reply = p.locator('.trip-contact .trip-primary')
        expect(reply).to_have_attribute('href', WECHAT_SUPPORT)
        expect(reply).to_have_accessible_name(re.compile('微信'))
        expect(p.locator('#trip-content a[href*="wa.me"]')).to_have_count(0)
        p.locator('#trip-language').click()
        expect(reply).to_have_accessible_name('Reply to the quote on WhatsApp')
        whatsapp = urlsplit(reply.get_attribute('href'))
        self.assertEqual(whatsapp.hostname, 'wa.me')
        self.assertIn('PRIVATE-REF', parse_qs(whatsapp.query)['text'][0])
        self.assertNotIn(token, whatsapp.query)

    def test_pinch_upgrades_only_the_selected_car_photo(self):
        p = self.page
        device = p.context.new_cdp_session(p)
        device.send("Emulation.setDeviceMetricsOverride", {
            "width": 390, "height": 844, "deviceScaleFactor": 3, "mobile": True
        })
        device.send("Emulation.setTouchEmulationEnabled", {"enabled": True, "maxTouchPoints": 5})
        files = []
        p.on("request", lambda req: files.append(req.url) if "/assets/fleet/" in req.url else None)
        p.goto(self.base + "/booking.html?mock=ok", wait_until="domcontentloaded")
        image = p.locator(".bk-stage-car")
        asset = self.base + "/assets/fleet/2026-12/han-l-"
        expect(image).to_have_js_property("currentSrc", asset + "960.webp")
        image.evaluate("img => img.scrollIntoView({block: 'center', behavior: 'instant'})")
        box = image.bounding_box()
        x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        for i, spread in enumerate(range(40, 77, 6)):
            device.send("Input.dispatchTouchEvent", {
                "type": "touchMove" if i else "touchStart",
                "touchPoints": [{"id": 1, "x": x-spread, "y": y}, {"id": 2, "x": x+spread, "y": y}],
            })
            p.evaluate("() => new Promise(requestAnimationFrame)")
        device.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        self.assertGreater(p.evaluate("visualViewport.scale"), 1.25)
        expect(image).to_have_js_property("currentSrc", asset + "1600.webp")
        expect(p.locator(".bk-stage")).to_have_attribute("data-stage-key", "COMFORT_SEDAN")
        self.assertEqual(files, [asset + "960.webp", asset + "1600.webp"])

    def test_capacity_suggestion_preserves_booking_and_large_party_can_request_help(self):
        p = self.page
        p.goto(self.base + "/booking.html?mock=ok")
        p.locator('.bk-stage').wait_for()
        p.locator('#bk-pname').fill("Test Rider")
        p.locator('#bk-pemail').fill('travel@example.com')
        p.locator('#bk-pax').fill("6")
        p.locator('#bk-lug').fill("4")
        p.locator('[data-fit-vehicle]').click()
        expect(p.locator('.bk-stage')).to_have_attribute('data-stage-key', 'BUSINESS_MPV_7')
        expect(p.locator('#bk-pname')).to_have_value("Test Rider")
        p.reload()
        expect(p.locator('.bk-stage')).to_have_attribute('data-stage-key', 'BUSINESS_MPV_7')
        expect(p.locator('#bk-pname')).to_have_value("Test Rider")
        p.locator('#bk-pax').fill("22")
        url = p.locator('[data-capacity-hint] [data-bk-chat]').get_attribute('href')
        self.assertIn("Passengers · 22", parse_qs(urlsplit(url).query)["text"][0])

    def check_submission(self, mode):
        p = self.page
        p.goto(self.base + "/booking.html?mock=" + mode)
        p.locator('.bk-tier-picker [data-vehicle-select=ELITE_SEDAN_5]').click()
        p.locator('#bk-pname').fill("Test Rider")
        p.locator('#bk-pemail').fill('travel@example.com')
        p.locator('#bk-pphone').fill("13800000000")
        p.locator('#bk-flight').fill("CX123")
        for field in ("consentTerms", "consentPrivacy"):
            p.locator(f'[data-f={field}]').check()
        p.evaluate("""() => {
          window.payloads = [];
          const submit = LyctBookingApi.submit.bind(LyctBookingApi);
          LyctBookingApi.submit = payload => { payloads.push(payload); return submit(payload); };
        }""")
        p.locator('#bk-submit-form [type=submit]').click()
        for control in ('[data-vehicle-select]', '[data-stage-nav]', '#bk-pname', '[data-bk-modify]'):
            expect(p.locator(control).first).to_be_disabled()
        p.locator('[data-vehicle-select]').nth(1).dispatch_event("click")
        receipt = p.locator('.bk-confirmed')
        expect(receipt).to_contain_text("Elite Sedan", timeout=15000)
        expect(receipt).to_contain_text("680")
        payloads = p.evaluate("payloads")
        self.assertEqual(len(payloads), 2 if mode == "token_expired" else 1)
        for payload in payloads:
            self.assertEqual(payload["vehicleType"], "ELITE_SEDAN_5")
            self.assertEqual(payload["displayedTotal"], 680)
            self.assertEqual(payload["passenger"]["name"], "Test Rider")
            self.assertEqual(payload["clientRequestId"], payloads[0]["clientRequestId"])

    def test_slow_token(self):
        self.check_submission("slow_token")

    def open_platform_pricing(self, order_type, quote, dest_city=None):
        page = self.page
        origin = {"city": "香港", "address": "Hong Kong pickup", "lat": 22.29, "lng": 114.17}
        dest = {"city": dest_city, "address": "Shenzhen drop-off", "lat": 22.54, "lng": 114.06} if dest_city else None
        draft = {"orderType": order_type, "origin": origin, "dest": dest, "direction": "ONE_WAY",
                 "useTime": (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()}
        page.add_init_script("""(() => {
          if (!sessionStorage.getItem('lyct-booking-draft')) sessionStorage.setItem('lyct-booking-draft', %s);
          if (!localStorage.getItem('lyct-lang')) localStorage.setItem('lyct-lang', 'en');
        })()""" % json.dumps(json.dumps(draft)))
        page.route("**/api/public/leads/form-token", lambda route: route.fulfill(json={"token": "fixture-token"}))
        page.route("**/api/public/website-bookings/quote", lambda route: route.fulfill(
            json={"vehicles": quote(route.request.post_data_json), "minLeadHours": 2}))
        submitted = []
        def submit(route):
            payload = route.request.post_data_json
            submitted.append(payload)
            route.fulfill(json={"bookingNo": "WEB202612120001", "total": payload["displayedTotal"], "currency": "CNY"})
        page.route("**/api/public/website-bookings", submit)
        page.goto(self.base + "/booking.html")
        expect(page.locator('.bk-stage')).to_be_visible()
        return submitted

    def submit_platform_pricing(self):
        page = self.page
        page.locator('#bk-pname').fill('Demo Passenger')
        page.locator('#bk-pemail').fill('travel@example.com')
        page.locator('#bk-pphone').fill('13800138000')
        for field in ('consentTerms', 'consentPrivacy'):
            page.locator(f'[data-f={field}]').check()
        page.locator('#bk-submit-form [type=submit]').click()
        expect(page.locator('.bk-confirmed')).to_be_visible(timeout=10000)

    def test_cross_border_pricing_policy_is_localized_on_selection_and_receipt(self):
        page = self.page
        def quote(body):
            return [{"vehicleType": "BUSINESS_MPV_7", "name": "商务 MPV" if body["lang"] == "cn" else "Business MPV",
                     "maxPassengers": 6, "maxLuggage": 4, "status": "ok", "total": 1250, "currency": "CNY",
                     "feeLines": [], "borderNote": True, "feesExcluded": ["PARKING"],
                     "crossBorderShortLead": True, "crossBorderMinLeadWorkdays": 3,
                     "feeNote": {"zh": "费用说明由客服确认", "en": "Route policy <b>supplied by pricing</b>"}}]
        self.open_platform_pricing("INTERCITY_TRIP", quote, "深圳")
        expect(page.get_by_text('Pickup is less than 3 working days away.', exact=False)).to_be_visible()
        expect(page.locator('.bk-stage-price-val')).to_have_text('¥1,250')
        expect(page.locator('#bk-charter-hours')).to_have_count(0)
        drawer = page.locator('.bk-fee-drawer')
        drawer.locator('summary').click()
        expect(drawer).to_contain_text('Route policy <b>supplied by pricing</b>')
        expect(drawer.locator('b')).to_have_count(0)
        expect(drawer).to_contain_text('Parking fees excluded')
        expect(drawer).to_contain_text('Border crossing fees excluded')
        expect(drawer).not_to_contain_text('Tolls')
        expect(drawer).not_to_contain_text('manual quote')
        self.submit_platform_pricing()
        receipt = page.locator('.bk-confirmed')
        expect(receipt).to_contain_text('Pickup is less than 3 working days away.')
        expect(receipt).to_contain_text('Route policy <b>supplied by pricing</b>')
        page.evaluate("localStorage.setItem('lyct-lang', 'zh-CN')")
        page.reload()
        expect(receipt).to_contain_text('距出发不足 3 个工作日，需客服确认。')
        expect(receipt).to_contain_text('费用说明由客服确认')

    def test_hkmo_charter_duration_requotes_and_submits_the_selected_hours(self):
        page = self.page
        quoted = []
        def quote(body):
            quoted.append(body)
            hours = body.get("charterHours", 4)
            total = {4: 740, 11: 2015}[hours]
            return [{"vehicleType": "BUSINESS_MPV_7", "name": "Business MPV", "maxPassengers": 6, "maxLuggage": 4,
                     "status": "ok", "total": total, "currency": "CNY", "hkmoCharterPricingActive": True,
                     "charterHours": hours, "charterServiceType": "CHARTER_FULL_DAY" if hours >= 8 else "CHARTER_HALF_DAY",
                     "feeLines": [{"kind": "charter", "amount": total, "param": {"type": "charter", "hours": hours}}],
                     "crossBorderShortLead": False, "crossBorderMinLeadWorkdays": 2, "borderNote": False}]
        submitted = self.open_platform_pricing("HALF_DAY_CHARTER", quote)
        duration = page.get_by_label('Charter duration')
        expect(duration).to_have_value('4')
        expect(duration.locator('option')).to_have_count(21)
        expect(page.locator('.bk-stage-price-val')).to_have_text('¥740')
        duration.select_option('11')
        expect(page.locator('.bk-stage-price-val')).to_have_text('¥2,015')
        expect(page.locator('.bk-top-pills')).to_contain_text('Hourly charter · 11 hours')
        page.reload()
        expect(duration).to_have_value('11')
        expect(page.locator('.bk-stage-price-val')).to_have_text('¥2,015')
        self.submit_platform_pricing()
        expect(page.locator('.bk-confirmed')).to_contain_text('Hourly charter · 11 hours')
        expect(page.locator('.bk-confirmed')).to_contain_text('¥2,015')
        self.assertEqual([payload.get('charterHours') for payload in quoted], [None, 11, 11])
        self.assertEqual(submitted[0]['charterHours'], 11)
        self.assertEqual(submitted[0]['displayedTotal'], 2015)

    def test_token_retry(self):
        self.check_submission("token_expired")

    def test_international_phones_for_passenger_and_booker(self):
        p = self.page
        p.goto(self.base + "/booking.html?mock=ok")
        p.locator('[data-flight-scope="INTL"]').click()
        p.locator('[data-booking-for="OTHER"]').click()
        p.locator('#bk-bname').fill("Test Assistant")
        p.locator('#bk-bphone').fill("００８５２ ５１２３ ４５６７")
        p.locator('#bk-pname').fill("Test Passenger")
        p.locator('#bk-bemail').fill('travel@example.com')
        p.locator('#bk-pphone').fill("1512345678")
        p.locator('#bk-flight').fill("LH731")
        for key in ("consentTerms", "consentPrivacy"):
            p.locator(f'[data-f="{key}"]').check()
        p.locator('#bk-submit-form [type=submit]').click()
        expect(p.locator('[data-ferr="passengerPhone"]')).to_contain_text("11-digit")
        p.locator('#bk-pphone').fill("0049 151 234 5678")
        p.evaluate("""() => {
          const submit = LyctBookingApi.submit.bind(LyctBookingApi);
          LyctBookingApi.submit = body => { window.sentBooking = body; return submit(body); };
        }""")
        p.locator('#bk-submit-form [type=submit]').click()
        expect(p.locator('.bk-confirmed')).to_be_visible(timeout=15000)
        sent = p.evaluate("window.sentBooking")
        self.assertEqual(sent["bookingFor"], "OTHER")
        self.assertEqual(sent["orderType"], "AIRPORT_PICKUP_INTL")
        self.assertEqual(sent["passenger"]["phone"], "+491512345678")
        self.assertEqual(sent["booker"]["phone"], "+85251234567")

    def test_en_us_required_email_12_hour_time_and_sign_name(self):
        context = self.browser.new_context(locale="en-US")
        self.addCleanup(context.close)
        page = context.new_page()
        now = datetime(2027, 1, 1, tzinfo=timezone.utc)
        page.clock.set_fixed_time(now)
        date = now.date() + timedelta(days=1)
        fx_urls = []
        def rates(route):
            fx_urls.append(route.request.url)
            route.fulfill(headers={"Access-Control-Allow-Origin": "*"}, content_type="text/csv",
                          body="CURRENCY,TIME_PERIOD,OBS_VALUE\nUSD,2027-01-01,1.2\nCNY,2027-01-01,8\nHKD,2027-01-01,9")
        context.route("https://data-api.ecb.europa.eu/**", rates)
        page.goto(self.base + f"/booking.html?t=AIRPORT_PICKUP_INTL&at={date}T18:45:00%2B08:00&o=HKG&oc=香港&d=Hotel&dc=香港&mock=ok")
        expect(page.locator("[data-dial-picker=passenger]")).to_have_attribute("data-dial", "+1")
        expect(page.locator("#bk-pphone")).to_have_attribute("placeholder", "(201) 555-0123")
        expect(page.locator("#booking-app")).to_contain_text("Sat, Jan 2, 2027 · 6:45 PM (Hong Kong time, GMT+8)")
        expect(page.locator(".bk-stage-meta .bk-fx-estimate")).to_contain_text("≈ US$")
        expect(page.locator(".bk-stage-meta .bk-fx-estimate")).to_contain_text("≈ HK$")
        expect(page.locator(".bk-stage-meta .bk-fx-estimate")).to_contain_text("Charged in CNY")
        expect(page.locator('[name=hpField]')).to_have_attribute("tabindex", "-1")
        expect(page.locator('[name=hpField]')).to_have_count(1)
        expect(page.get_by_role("textbox", name="Leave blank")).to_have_count(0)
        page.locator("#bk-pname").fill("O'Brien")
        page.locator("#bk-pphone").fill("2015550123")
        page.locator("#bk-flight").fill("CX123")
        page.locator("#bk-sign").fill("Anne-Marie")
        page.locator("#bk-submit-form [type=submit]").click()
        expect(page.locator("#bk-pemail")).to_be_focused()
        expect(page.locator("[data-ferr=passengerEmail]")).to_contain_text("email address")
        page.locator("[data-booking-for=OTHER]").click()
        expect(page.locator("#bk-pemail")).not_to_have_attribute("required", "")
        expect(page.locator("#bk-bemail")).to_have_attribute("required", "")
        page.locator("#bk-bname").fill("José García")
        page.locator("#bk-bphone").fill("2015550101")
        page.locator("#bk-pname").fill("Nguyễn Văn An")
        page.locator("#bk-submit-form [type=submit]").click()
        expect(page.locator("#bk-bemail")).to_be_focused()
        page.locator("#bk-bemail").fill("booker@example.com")
        for field in ("consentTerms", "consentPrivacy"):
            page.locator(f'[data-f={field}]').check()
        page.evaluate("""() => {
          const send = LyctBookingApi.submit.bind(LyctBookingApi);
          LyctBookingApi.submit = body => { window.booking = body; return send(body); };
        }""")
        page.locator("#bk-submit-form [type=submit]").click()
        receipt = page.locator(".bk-confirmed")
        expect(receipt).to_contain_text("After your trip, our concierge will email you a payment link.", timeout=10000)
        expect(receipt.locator(".bk-fx-estimate")).to_contain_text("≈ HK$")
        payload = page.evaluate("window.booking")
        self.assertEqual(payload["nameOnSign"], "Anne-Marie")
        self.assertEqual(payload["booker"]["name"], "José García")
        self.assertEqual(payload["booker"]["email"], "booker@example.com")
        self.assertEqual(payload["passenger"]["name"], "Nguyễn Văn An")
        self.assertEqual(payload["passenger"]["email"], None)
        self.assertEqual(payload["displayedTotal"], 480)
        page.reload()
        expect(receipt.locator(".bk-fx-estimate")).to_contain_text("≈ US$")
        self.assertEqual(len(fx_urls), 1)

    def test_en_gb_phone_default_and_fx_unavailable_leaves_cny(self):
        context = self.browser.new_context(locale="en-GB")
        self.addCleanup(context.close)
        context.route("https://data-api.ecb.europa.eu/**", lambda route: route.abort())
        page = context.new_page()
        page.goto(self.base + "/booking.html?mock=ok")
        expect(page.locator("[data-dial-picker=passenger]")).to_have_attribute("data-dial", "+44")
        expect(page.locator("#bk-pphone")).to_have_attribute("placeholder", "07700 900123")
        expect(page.locator(".bk-stage-meta .bk-fx-estimate")).to_have_text("Charged in CNY")

    def test_chinese_payment_copy_uses_the_booking_contacts_email(self):
        p = self.page
        p.add_init_script("localStorage.setItem('lyct-lang', 'zh-CN')")
        neutral = '行程结束后，客服会发送付款链接，并会先联系您确认接收链接的邮箱。'
        by_email = '行程结束后，客服会通过邮件发送付款链接。'
        for for_other in (False, True):
            with self.subTest(for_other=for_other):
                p.goto(self.base + "/booking.html?mock=ok&new=1")
                expect(p.locator('.bk-payment-note')).to_contain_text(neutral)
                p.locator('#bk-pname').fill('测试旅客')
                p.locator('#bk-pphone').fill('13800138000')
                p.locator('#bk-flight').fill('CX123')
                if for_other:
                    p.locator('[data-booking-for=OTHER]').click()
                    p.locator('#bk-pemail').fill('passenger@example.com')
                    expect(p.locator('.bk-payment-note')).to_contain_text(neutral)
                    p.locator('#bk-bname').fill('测试预订人')
                    p.locator('#bk-bphone').fill('13800138009')
                    p.locator('#bk-bemail').fill('invalid')
                    expect(p.locator('.bk-payment-note')).to_contain_text(neutral)
                    p.locator('#bk-bemail').fill('booker@example.com')
                    expect(p.locator('.bk-payment-note')).to_contain_text(by_email)
                for field in ('consentTerms', 'consentPrivacy'):
                    p.locator(f'[data-f={field}]').check()
                p.locator('#bk-submit-form [type=submit]').click()
                copy = by_email if for_other else neutral
                expect(p.locator('.bk-confirmed')).to_contain_text(copy, timeout=10000)
                p.reload()
                expect(p.locator('.bk-confirmed')).to_contain_text(copy)

    def test_phone_examples_and_supported_national_prefixes_normalize(self):
        p = self.page
        p.goto(self.base + "/booking.html?mock=ok")
        expect(p.locator('.bk-stage')).to_be_visible()
        examples = p.evaluate("""async () => {
          const data = await fetch('/data/dial-codes.json').then(r => r.json());
          return Object.fromEntries(data.filter(row => row.example).map(row =>
            [row.iso, LyctPhonePicker.toE164(row.dial, row.example)]));
        }""")
        self.assertGreater(len(examples), 230)
        for iso, normalized in examples.items():
            with self.subTest(iso=iso):
                self.assertRegex(normalized, r"^\+[1-9]\d{6,14}$")
        self.assertEqual({iso: examples[iso] for iso in ("AR", "BY", "HU", "KZ", "RU", "TM")}, {
            "AR": "+5491123456789", "BY": "+375294911911", "HU": "+36201234567",
            "KZ": "+77710009998", "RU": "+79123456789", "TM": "+99366123456",
        })
        self.assertEqual(p.evaluate("""() => [
          ['+375', '8 029 491-19-11'], ['+36', '06 20 123 4567'], ['+7', '8 (771) 000 9998'],
          ['+7', '8 (912) 345-67-89'], ['+993', '8 66 123456']
        ].map(([dial, raw]) => LyctPhonePicker.toE164(dial, raw))"""),
            [examples[iso] for iso in ("BY", "HU", "KZ", "RU", "TM")])

    def test_chinese_full_trip_dates_include_the_year_but_picker_stays_compact(self):
        p = self.page
        self.hold_quote_until_released()
        p.add_init_script("localStorage.setItem('lyct-lang', 'zh-CN')")
        p.clock.set_fixed_time(datetime(2026, 12, 31, tzinfo=timezone.utc))
        pickup = '2027-01-02T18:45:00+08:00'
        p.goto(self.base + "/booking.html?t=CITY_TRIP&at=" + pickup.replace('+','%2B') + "&o=Station&oc=广州&d=Hotel&mock=ok")
        expect(p.locator('.bk-top-pills')).to_contain_text('2027年1月2日 · 18:45')
        p.locator('[data-bk-modify]').first.click()
        expect(p.locator('[data-open-panel=date]')).to_have_text('1月2日')
        p.locator('[data-open-panel=time]').click()
        legacy_time = p.locator('[data-pick-time="18:45"]')
        expect(legacy_time).to_have_text("18:45")
        expect(legacy_time).to_be_focused()
        p.wait_for_function("typeof releaseQuote === 'function'")
        p.evaluate("releaseQuote()")
        expect(p.locator('.bk-stage')).to_be_visible()
        expect(legacy_time).to_be_focused()
        legacy_time.click()
        expect(p.locator('[data-open-panel=time]')).to_have_text("18:45")
        token = 'Y' * 64
        p.route('**/website-bookings/trip', lambda route: route.fulfill(json={
            'bookingNo': 'WEB-YEAR', 'state': 'QUOTED_PENDING', 'useTime': pickup, 'originCity': '广州',
            'quote': {'total': 500, 'currency': 'CNY', 'expiresAt': '2027-01-01T10:30:00+08:00'},
        }))
        p.goto(self.base + '/trip.html#' + token)
        expect(p.locator('dl')).to_contain_text('2027年1月2日 · 18:45')
        expect(p.locator('dl')).to_contain_text('2027年1月1日 · 10:30')

    def test_border_guidance_uses_the_quoted_route_and_hides_for_local_rides(self):
        p = self.page
        route_id = "a82d7072-1e9a-47f5-9445-3db0ec51828b"
        route_ref = route_id
        docs = {
            "port": "Example terminal",
            "documents": "Fixture documents",
            "duration": "Fixture duration",
            "inspection": "Fixture inspection",
        }
        p.route("**/data/booking-places.json?*", lambda route: route.fulfill(json={
            "landmarks": [], "borderCrossings": {route_id: {"en": docs}}
        }))
        p.route("**/leads/form-token", lambda route: route.fulfill(json={"token": "test-quote-token"}))
        def quote(route):
            route.fulfill(json={"borderCrossingId": route_ref, "vehicles": [
                {"vehicleType": "COMFORT_SEDAN", "name": "Comfort Sedan", "maxPassengers": 4,
                 "maxLuggage": 3, "total": 500, "currency": "CNY", "status": "ok", "borderNote": True}
            ]})
        p.route("**/website-bookings/quote", quote)
        route_url = "/booking.html?t=INTERCITY_TRIP&at=2027-01-02T10:00:00%2B08:00&o=Hotel&oc=香港&d=Office"
        p.goto(self.base + route_url + "&dc=广州")
        guidance = p.locator("[data-bk-border] details")
        guidance.locator("summary").click()
        for text in docs.values():
            expect(guidance).to_contain_text(text)
        route_ref = None
        p.reload()
        expect(p.get_by_role("link", name="Ask our concierge about the border crossing")).to_be_visible()
        expect(guidance).to_have_count(0)
        route_ref = route_id
        p.goto(self.base + route_url + "&dc=香港")
        expect(p.locator(".bk-stage")).to_be_visible()
        expect(p.locator("[data-bk-border]")).to_have_text("")

    def test_country_picker_search_keyboard_and_shared_dial_draft(self):
        p = self.page
        p.goto(self.base + "/booking.html?mock=ok")
        field = p.locator('[data-dial-picker="passenger"]')
        toggle = field.locator('[data-dial-toggle]')
        expect(field).to_have_css("border-color", "rgb(135, 131, 119)")
        toggle.click()
        search = field.get_by_role('combobox')
        expect(search).to_have_attribute("type", "text")
        expect(search).to_have_attribute("inputmode", "search")
        search.fill("Palestine")
        expect(field.get_by_role('option')).to_have_text("Palestine+970")
        expect(field.get_by_role('option', name=re.compile(r'Other \('))).to_have_count(0)
        for query in ("香港", "Hong Kong"):
            search.fill(query)
            expect(field.locator('[role=option][data-iso=HK]')).to_contain_text("Hong Kong, China")
        search.press("ArrowDown")
        search.press("Enter")
        expect(toggle).to_contain_text("+852")
        toggle.click()
        search.fill("ca")
        field.locator('[role=option][data-iso=CA]').click()
        phone = p.locator('#bk-pphone')
        phone.fill("+1 416 555 0100")
        phone.blur()
        expect(toggle).to_contain_text("CA")
        p.reload()
        expect(toggle).to_contain_text("CA")
        toggle.click()
        search.press("Escape")
        expect(toggle).to_be_focused()
        p.evaluate("localStorage.setItem('lyct-lang','zh-CN')")
        p.reload()
        toggle.click()
        search.fill("Hong Kong")
        expect(field.locator('[role=option][data-iso=HK]')).to_contain_text("中国香港")
        search.fill("巴勒斯坦")
        expect(field.get_by_role('option')).to_have_text("巴勒斯坦+970")

    def test_pasted_international_phone_submits_with_detected_code(self):
        p = self.page
        p.context.grant_permissions(["clipboard-read", "clipboard-write"], origin=self.base)
        cases = [
            ("paste", "+44 (0)20 7946 0958", "GB", "+442079460958"),
            ("type", "0044 (0)20 7946 0958", "GB", "+442079460958"),
            ("paste", "+44 020 7946 0958", "GB", "+442079460958"),
            ("type", "+44 020 7946 0958", "GB", "+442079460958"),
            ("paste", "+39 (0)6 6981 2345", "IT", "+390669812345"),
            ("paste", "+47 01234567", "NO", "+4701234567"),
            ("paste", "+250 0788 123 456", "RW", "+2500788123456"),
            ("offline list", "+44 (0)20 7946 0958", None, "+442079460958"),
        ]
        for action, value, iso, expected in cases:
            with self.subTest(action=action, value=value):
                p.goto(self.base + "/booking.html?mock=ok&new=1")
                p.locator('.bk-stage').wait_for()
                phone = p.locator('#bk-pphone')
                field = p.locator('[data-dial-picker=passenger]')
                if action == "type":
                    field.locator('[data-dial-toggle]').click()
                    field.get_by_role('option').first.wait_for()
                    field.get_by_role('combobox').press("Escape")
                    phone.press_sequentially(value)
                else:
                    if action == "offline list":
                        p.route("**/data/dial-codes.json*", lambda route: route.abort())
                    p.evaluate("text => navigator.clipboard.writeText(text)", value)
                    phone.press("ControlOrMeta+v")
                if iso:
                    expect(field.locator('[data-dial-toggle]')).to_contain_text(iso)
                p.locator('#bk-pname').fill("Test Passenger")
                p.locator('#bk-pemail').fill('travel@example.com')
                p.locator('#bk-flight').fill("BA123")
                for key in ("consentTerms", "consentPrivacy"):
                    p.locator(f'[data-f="{key}"]').check()
                p.evaluate("""() => {
                  const submit = LyctBookingApi.submit.bind(LyctBookingApi);
                  LyctBookingApi.submit = body => { window.sentPhone = body.passenger.phone; return submit(body); };
                }""")
                p.locator('#bk-submit-form [type=submit]').click()
                expect(p.locator('.bk-confirmed')).to_be_visible(timeout=15000)
                self.assertEqual(p.evaluate("window.sentPhone"), expected)

    def test_country_search_survives_pending_quote(self):
        p = self.page
        self.hold_quote_until_released()
        p.goto(self.base + "/booking.html?mock=ok")
        p.wait_for_function("typeof releaseQuote === 'function'")
        picker = p.locator('[data-dial-picker=passenger]')
        picker.locator('[data-dial-toggle]').click()
        search = picker.get_by_role('combobox')
        search.fill("Hong Kong")
        expect(picker.locator('[data-iso=HK]')).to_be_visible()
        search.press("ArrowDown")
        p.evaluate("releaseQuote()")
        expect(p.locator('.bk-stage-car')).to_be_visible()
        expect(search).to_be_focused()
        expect(search).to_have_value("Hong Kong")
        search.press("Enter")
        expect(picker.locator('[data-dial-toggle]')).to_contain_text("+852")

    def test_stepper_limits_keyboard_capacity_and_focus(self):
        p = self.page
        p.set_viewport_size({"width": 390, "height": 844})
        p.goto(self.base + "/booking.html?mock=ok")
        expect(p.locator('.bk-stage')).to_be_visible()
        for field_id, minimum in [('bk-pax', 1), ('bk-lug', 0)]:
            field = p.locator('#' + field_id)
            dec = p.locator(f'[aria-controls={field_id}][data-count-step="-1"]')
            inc = p.locator(f'[aria-controls={field_id}][data-count-step="1"]')
            field.fill(str(minimum))
            expect(field).to_be_focused()
            expect(field).to_have_css("box-shadow", "none")
            expect(field).to_have_css("outline-style", "none")
            expect(field).to_have_css("border-color", "rgba(0, 0, 0, 0)")
            expect(field.locator('..')).to_have_css("border-color", "rgb(11, 31, 58)")
            expect(dec).to_be_disabled()
            inc.click()
            expect(field).to_have_value(str(minimum + 1))
            field.press("ArrowDown")
            expect(dec).to_be_disabled()
            field.fill("59")
            field.press("ArrowUp")
            expect(inc).to_be_disabled()
            dec.click()
            expect(field).to_have_value("59")
            self.assertGreaterEqual(inc.bounding_box()["width"], 44)
        p.locator('#bk-lug').fill("2")
        p.locator('#bk-pax').fill("12")
        expect(p.locator('.bk-cap-warn')).to_be_visible()
        p.locator('#bk-pax').fill("2")
        expect(p.locator('.bk-cap-note')).to_contain_text("4 passengers")
        p.locator('#bk-pname').focus()
        expect(p.locator('#bk-pname')).to_have_css("border-color", "rgb(11, 31, 58)")
        expect(p.locator('.bk-stage-model')).to_have_text("BYD Han or similar")
        expect(p.locator('.bk-info-chip').first).to_have_attribute("aria-label", "Up to 4 passengers")

    def test_mainland_phone_and_advisory_flight_validation(self):
        p = self.page
        p.goto(self.base + "/booking.html?mock=ok")
        p.locator('.bk-stage').wait_for()
        p.locator('#bk-pname').fill('Demo Guest')
        p.locator('#bk-pemail').fill('travel@example.com')
        phone = p.locator('#bk-pphone')
        phone.fill('1380013800')
        flight = p.locator('#bk-flight')
        flight.fill('charter flight')
        submit = p.locator('#bk-submit-form [type=submit]')
        submit.click()
        expect(phone).to_be_focused()
        expect(p.locator('[data-ferr=passengerPhone]')).to_contain_text('11')
        phone.fill('013800138000')
        submit.click()
        expect(phone).to_be_focused()
        phone.fill('010-88888888')
        submit.click()
        expect(p.locator('[data-f=consentTerms]')).to_be_focused()
        expect(p.locator('#bk-flight-hint')).to_contain_text('can still submit')
        for key in ('consentTerms', 'consentPrivacy'):
            p.locator(f'[data-f={key}]').check()
        p.evaluate("""() => {
            LyctBookingApi.submit = async body => {
                window.testPayload = body;
                throw new LyctBookingApi.ApiError(400, {code:'CAPACITY_EXCEEDED'});
            };
        }""")
        submit.click()
        alert = p.locator('.bk-submit-error')
        expect(alert).to_contain_text('larger vehicle', timeout=8000)
        expect(alert.locator('a[href="tel:+8615822918415"]')).to_be_visible()
        body = p.evaluate('window.testPayload')
        self.assertEqual(body['passenger']['phone'], '+861088888888')
        self.assertEqual(body['flightNo'], 'CHARTERFLIGHT')
        self.assertEqual(body['consent']['version'], '2026-12.3')

    def test_date_and_time_picker_offers_ten_minute_steps_in_one_column(self):
        p = self.page
        p.clock.set_fixed_time(datetime(2026, 12, 4, 0, tzinfo=timezone.utc))
        p.goto(self.base + "/?mock=ok")
        p.locator('[data-open-panel=date]').click()
        expect(p.locator('[data-pick-date="2026-12-03"]')).to_be_disabled()
        p.locator('[data-pick-date="2026-12-10"]').click()
        options = p.locator('[data-pick-time]')
        self.assertEqual(options.count(), 144)
        choice = p.locator('[data-pick-time="16:40"]')
        expect(choice).to_have_text("04:40 PM")
        first = choice.bounding_box()
        following = p.locator('[data-pick-time="16:50"]').bounding_box()
        self.assertEqual(first['x'], following['x'])
        self.assertGreaterEqual(following['y'], first['y'] + first['height'] - 1)
        choice.click()
        trigger = p.locator('[data-open-panel=time]')
        expect(trigger).to_contain_text("4:40 PM")
        trigger.click()
        expect(choice).to_be_focused()
        expect(choice).to_be_in_viewport()
        p.keyboard.press("ArrowDown")
        expect(p.locator('[data-pick-time="16:50"]')).to_be_focused()
        p.keyboard.press("Enter")
        expect(trigger).to_contain_text("4:50 PM")
        trigger.click()
        p.keyboard.press("Escape")
        expect(trigger).to_be_focused()

    def test_round_trip_dates_follow_outbound_until_return_is_selected(self):
        p = self.page
        p.goto(self.base + "/?mock=ok")
        p.locator('[data-tab=charter]').click()
        p.locator('[data-charter-type=INTERCITY_TRIP]').click()
        p.locator('[data-trip-dir=ROUND_TRIP]').click()
        outbound = p.locator('[data-open-panel=date]')
        returning = p.locator('[data-open-panel=rdate]')
        outbound.click()
        p.locator('[data-cal-next]').click()
        p.locator('[data-pick-date$="-14"]').click()
        p.locator('[data-pick-time="12:00"]').click()
        expect(returning).to_contain_text("15,")
        returning.click()
        p.locator('[data-pick-date$="-18"]').click()
        p.locator('[data-pick-time="14:00"]').click()
        outbound.click()
        p.locator('[data-pick-date$="-15"]').click()
        p.locator('[data-pick-time="10:00"]').click()
        expect(returning).to_contain_text("18,")
        expect(returning).to_contain_text("2:00 PM")
        outbound.click()
        p.locator('[data-pick-date$="-20"]').click()
        # The old return must disappear even if the passenger keeps the pickup time.
        p.keyboard.press("Escape")
        expect(returning).to_contain_text("Select a date")
        returning.click()
        p.locator('[data-pick-date$="-21"]').click()
        p.locator('[data-pick-time="09:00"]').click()
        returning.click()
        p.locator('[data-pick-date$="-20"]').click()
        p.keyboard.press("Escape")
        expect(returning).to_contain_text("20,")
        expect(returning).to_contain_text("Select a time")
        expect(returning).not_to_contain_text("9:00 AM")
        # An incomplete return on an earlier day must also be cleared on departure edits.
        outbound.click()
        p.locator('[data-pick-date$="-21"]').click()
        p.keyboard.press("Escape")
        expect(returning).to_contain_text("Select a date")
        returning.click()
        p.locator('[data-pick-date$="-21"]').click()
        expect(p.locator('[data-pick-time="10:00"]')).to_be_disabled()
        expect(p.locator('[data-pick-time="10:10"]')).to_be_disabled()
        p.locator('[data-pick-time="10:20"]').click()
        expect(returning).to_contain_text("10:20")

    def test_manual_quote_concierge_keeps_private_details_in_the_form(self):
        p = self.page
        p.goto(self.base + "/booking.html?mock=pending")
        p.locator('[data-vehicle-select="LUXURY_SEDAN_5"]').click()
        p.locator('#bk-pname').fill("Private Passenger")
        p.locator('#bk-pphone').fill("13800000000")
        manual_quote = p.locator('.bk-concierge-actions [data-bk-chat]')
        link = urlsplit(manual_quote.get_attribute('href'))
        self.assertEqual((link.scheme, link.netloc, link.path), ("https", "wa.me", "/8615822918415"))
        message = parse_qs(link.query)['text'][0]
        self.assertIn("Luxury Sedan", message)
        for private in ("Private Passenger", "13800000000", "Four Seasons Hotel"):
            self.assertNotIn(private, message)
        p.context.route("https://wa.me/**", lambda route: route.fulfill(body="WhatsApp test destination", content_type="text/html"))
        with p.expect_popup() as popup:
            manual_quote.click()
        popup.value.wait_for_url("https://wa.me/**")
        destination = urlsplit(popup.value.url)
        self.assertEqual((destination.netloc, destination.path), (link.netloc, link.path))
        self.assertEqual(parse_qs(destination.query), parse_qs(link.query))
        popup.value.close()
        expect(p.locator('dialog[open]')).to_have_count(0)
        other = p.locator('[data-bk-concierge]')
        other.click()
        dialog = p.get_by_role('dialog', name='Contact the concierge')
        expect(dialog.locator('textarea')).to_have_value(message)
        expect(dialog.locator('a[href^="tel:"]')).to_have_attribute('href', 'tel:+8615822918415')
        self.assertTrue(dialog.locator('a[href^="mailto:"]').get_attribute('href').startswith('mailto:booking@lyctai.com?'))
        expect(dialog.locator('img')).to_have_count(0)
        p.keyboard.press('Escape')
        expect(other).to_be_focused()
        expect(p.locator('#bk-pname')).to_have_value("Private Passenger")


    def test_default_and_unknown_vehicle_follow_showroom_order(self):
        p = self.page
        errors = []
        p.on('pageerror', lambda error: errors.append(str(error)))
        vehicles = [
            {'vehicleType': kind, 'name': name, 'model': name, 'maxPassengers': 3,
             'maxLuggage': 2, 'total': 300, 'currency': 'CNY', 'status': 'ok'}
            for kind, name in [('NEW_CLASS', 'New class'), ('ELITE_SEDAN_5', 'Elite'), ('COMFORT_SEDAN', 'Comfort')]
        ]
        tokens = iter(('first-website-token', 'renewed-website-token'))
        quoted_tokens = []
        p.route('**/leads/form-token', lambda route: route.fulfill(json={'token': next(tokens)}))
        def quote(route):
            quoted_tokens.append(route.request.post_data_json.get('formToken'))
            if len(quoted_tokens) == 1:
                route.fulfill(status=400, json={'code': 'FORM_TOKEN_INVALID'})
            else:
                route.fulfill(json={'vehicles': vehicles})
        p.route('**/website-bookings/quote', quote)
        p.goto(self.base + '/booking.html?t=CITY_TRIP&at=2027-01-02T10:00:00%2B08:00&o=Test&oc=广州&d=Test')
        stage = p.locator('.bk-stage')
        expect(stage).to_have_attribute('data-stage-key', 'COMFORT_SEDAN')
        self.assertEqual(quoted_tokens, ['first-website-token', 'renewed-website-token'])
        self.assertEqual(p.locator('[data-seat-group]').all_text_contents(), ['5 seats', 'Other'])
        stale = p.locator('.bk-tier-picker [data-vehicle-select="ELITE_SEDAN_5"]')
        stale.evaluate("el => { el.dataset.vehicleSelect = 'REMOVED'; el.click(); }")
        expect(stage).to_have_attribute('data-stage-key', 'COMFORT_SEDAN')
        for kind in ['ELITE_SEDAN_5', 'NEW_CLASS', 'COMFORT_SEDAN']:
            p.locator('[data-stage-nav="1"]').click()
            expect(stage).to_have_attribute('data-stage-key', kind)
        self.assertEqual(errors, [])

    def test_already_used_request_offers_recovery_without_resubmission(self):
        p = self.page
        p.goto(self.base + '/booking.html?mock=ok')
        p.locator('#bk-pname').fill('Test Passenger')
        p.locator('#bk-pemail').fill('travel@example.com')
        p.locator('#bk-pphone').fill('13800000000')
        p.locator('#bk-flight').fill('CX123')
        for field in ('consentTerms', 'consentPrivacy'):
            p.locator(f'[data-f={field}]').check()
        p.evaluate("""() => {
            LyctBookingApi.submit = async () => { throw new LyctBookingApi.ApiError(409, {code: 'REQUEST_ALREADY_USED'}); };
        }""")
        p.locator('#bk-submit-form [type=submit]').click()
        heading = p.get_by_role('heading', name='We may already have your request')
        expect(heading).to_be_focused(timeout=8000)
        expect(p.locator('#bk-submit-form')).to_have_count(0)
        expect(p.get_by_role('link', name='Start a different booking')).to_have_attribute('href', '/booking.html?new=1')
        p.reload()
        expect(heading).to_be_visible()
        expect(p.locator('#bk-submit-form')).to_have_count(0)
        target = urlsplit(p.get_by_role('link', name='Find my booking').get_attribute('href'))
        self.assertEqual((target.hostname, target.path), ('wa.me', '/8615822918415'))
        self.assertNotIn('Test Passenger', target.query)
        language = p.locator('[data-ly-lang-toggle]:visible').first
        language.click()
        expect(p.locator('#booking-app a[href="' + WECHAT_SUPPORT + '"]')).to_be_visible()
        expect(p.locator('#booking-app a[href*="wa.me"]')).to_have_count(0)
        language.click()
        p.get_by_role('link', name='View my trips').click()
        expect(p.get_by_role('link', name='Contact us on WhatsApp')).to_be_visible()

    def test_trip_refresh_keeps_loaded_details_and_limits_foreground_requests(self):
        p = self.page
        p.clock.install()
        responses = [200, 429, 503, 0, 200, 410]
        requests = []

        def respond(route):
            status = responses.pop(0)
            requests.append(status)
            if status == 200:
                route.fulfill(json={'bookingNo': 'WEB-RETRY', 'state': 'CONVERTED',
                                    'order': {'state': 'ASSIGNED', 'publicNo': 'TRIP-RETRY'}})
            elif status:
                route.fulfill(status=status, json={})
            else:
                route.abort('internetdisconnected')

        p.route('**/website-bookings/trip', respond)
        p.goto(self.base + '/trip.html#' + 'B' * 64)
        expect(p.locator('dl')).to_contain_text('TRIP-RETRY')
        foreground = "document.dispatchEvent(new Event('visibilitychange'))"
        p.evaluate(foreground)
        p.clock.fast_forward(5000)
        p.evaluate(foreground)
        self.assertEqual(requests, [200])
        p.clock.fast_forward(4000)
        with p.expect_response('**/website-bookings/trip'):
            p.evaluate(foreground)
        stale = p.get_by_role('status').filter(has_text='Couldn’t refresh')
        expect(stale).to_be_visible()
        refresh = p.get_by_role('button', name='Refresh status')
        for status in (503, 0):
            with p.expect_request('**/website-bookings/trip'):
                refresh.press('Enter')
            expect(p.locator('#trip-content')).to_have_attribute('aria-busy', 'false')
            expect(stale).to_be_visible()
            expect(p.locator('dl')).to_contain_text('TRIP-RETRY')
            expect(refresh).to_be_focused()
            self.assertEqual(requests[-1], status)
        refresh.click()
        expect(stale).to_have_count(0)
        refresh.click()
        expect(p.get_by_role('heading', name='Trip link unavailable')).to_be_visible()
        expect(p.get_by_text('TRIP-RETRY')).to_have_count(0)
        self.assertEqual(requests, [200, 429, 503, 0, 200, 410])


if __name__ == "__main__":
    unittest.main()
