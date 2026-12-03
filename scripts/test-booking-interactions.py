"""Run with python3 scripts/test-booking-interactions.py (requires playwright and Chromium)."""
import functools
import json
import os
import re
import shutil
import socket
import threading
import unittest
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote_plus, urlsplit

from playwright.sync_api import expect, sync_playwright


WECHAT_SUPPORT = "https://work.weixin.qq.com/kfid/kfcbf7e794194544e2e"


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
        self.page = self.browser.new_page()
        self.addCleanup(self.page.close)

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
        self.assertEqual(urlsplit(p.url).path, "/booking.html")
        expect(p.locator('#ly-mobile-menu a[href*="booking.html"]')).to_have_attribute("aria-current", "page")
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
            {"bookingNo": "WEB-TEST", "state": "QUOTED_PENDING", "useTime": "2027-01-02T10:00:00+08:00",
             "orderType": "CITY_TRIP", "vehicleType": "BUSINESS_MPV_7", "originCity": "广州",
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

    def test_english_city_search_to_vehicle_submission(self):
        p = self.page
        p.goto(self.base + "/?mock=ok")
        p.locator('[data-tab=city]').click()
        p.locator('[data-picker=origin] button').click()
        picker = p.locator('[data-picker=origin]')
        self.assertLessEqual(picker.get_by_role("option").count(), 6)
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

    def test_private_booking_transport_and_shared_mock_link(self):
        p = self.page
        records, navigations, frames = [], [], []
        google = re.compile(r"^https?://(?:[^/]+\.)?(?:googletagmanager\.com|google-analytics\.com|doubleclick\.net|google\.com|googleadservices\.com)/")
        # Offline CI exercises the actual page config with a deterministic tag transport.
        # Set LYCT_TEST_GOOGLE_TAG to a downloaded gtag.js to exercise the vendor build.
        vendor = os.getenv("LYCT_TEST_GOOGLE_TAG")
        probe = """const config = Array.from(window.dataLayer || []).find(c => c[0] === 'config');
          fetch('https://www.google-analytics.com/g/collect', {method:'POST',
            mode:'no-cors',body:JSON.stringify({url:location.href, options:config && config[2]})});"""
        def capture(route):
            req = route.request
            records.append((req.url, req.post_data or "", req.all_headers()))
            frames.append(req.frame.url)
            if urlsplit(req.url).hostname == "www.googletagmanager.com" and "/gtag/js?" in req.url:
                route.fulfill(content_type="application/javascript", body=Path(vendor).read_bytes() if vendor else probe)
            else:
                route.fulfill(status=204, headers={"Access-Control-Allow-Origin":"*"})

        p.route(google, capture)
        p.on("framenavigated", lambda frame: navigations.append(frame.url) if frame == p.main_frame else None)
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
        p.locator('#bk-pname').fill("Private Rider 319")
        p.locator('#bk-pphone').fill("13823456789")
        for field in ("consentTerms", "consentPrivacy"):
            p.locator(f'[data-f={field}]').check()
        expect(p.locator('#bk-pphone')).to_have_value("138 2345 6789")
        p.locator('#bk-submit-form [type=submit]').click()
        expect(p.locator('.bk-confirmed')).to_be_visible(timeout=10000)
        event = p.evaluate("dataLayer.find(row=>row.event==='lyct_bookingSubmit')")
        self.assertEqual(set(event) - {"gtm.uniqueEventId"}, {"event","transaction_id"})
        self.assertTrue(event["transaction_id"].startswith("WEB"))
        p.evaluate("""() => { navigator.clipboard.writeText = async text => { window.copiedTrip = text; }; }""")
        p.get_by_role("button",name="Copy trip link").click()
        shared = p.evaluate("window.copiedTrip")
        self.assertEqual(len(urlsplit(shared).fragment), 64)
        self.assertTrue(any("/gtag/js?" in url for url, _, _ in records))
        self.assertTrue(any("/gtag/js?" not in url for url, _, _ in records))
        other = self.browser.new_page()
        self.addCleanup(other.close)
        other.route(google, capture)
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

    def test_legacy_link_is_clean_before_measurement(self):
        p = self.page
        seen = []
        def inspect_tag(route):
            seen.append((route.request.frame.url, route.request.headers.get('referer')))
            route.fulfill(content_type="application/javascript", body="")
        p.route("**/gtag/js?**", inspect_tag)
        p.goto(self.base + "/booking.html?t=CITY_TRIP&at=2027-01-02T10:00:00%2B08:00&o=Legacy+Station&d=Legacy+Office&mock=ok")
        expect(p.locator('#booking-app')).to_contain_text('Legacy Station')
        self.assertEqual(seen, [(self.base + "/booking.html?mock=ok", None)])
        p.reload()
        expect(p.locator('#booking-app')).to_contain_text('Legacy Office')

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
        expect(address).to_have_value("地图返回的站点地址")

        places.pop()  # The map no longer contains the station in the selected city.
        for term, keyword in [("GUANGZHOU SOUTH RAILWAY STATION", "广州南站"),
                              ("Shenzhen North Railway Station", "Shenzhen North Railway Station"),
                              ("Hotel near Guangzhou South Railway Station", "Hotel near Guangzhou South Railway Station")]:
            address.fill(term)
            expect(results.first).to_have_text("广州南站地上停车场")
            self.assertEqual(queries[-1], keyword)
            self.assertFalse(any("Railway Station" in label for label in results.all_text_contents()))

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
        image.evaluate("img => img.scrollIntoView({block: 'center'})")
        box = image.bounding_box()
        device.send("Input.synthesizePinchGesture", {
            "x": box["x"] + box["width"] / 2, "y": box["y"] + box["height"] / 2,
            "scaleFactor": 2, "relativeSpeed": 300, "gestureSourceType": "touch"
        })
        expect(image).to_have_js_property("currentSrc", asset + "1600.webp")
        expect(p.locator(".bk-stage")).to_have_attribute("data-stage-key", "COMFORT_SEDAN")
        self.assertEqual(files, [asset + "960.webp", asset + "1600.webp"])

    def test_capacity_suggestion_preserves_booking_and_large_party_can_request_help(self):
        p = self.page
        p.goto(self.base + "/booking.html?mock=ok")
        p.locator('.bk-stage').wait_for()
        p.locator('#bk-pname').fill("Test Rider")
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
        p.locator('[data-f="passengerDial"]').select_option("international")
        p.locator('#bk-pphone').fill("1512345678")
        p.locator('#bk-flight').fill("LH731")
        for key in ("consentTerms", "consentPrivacy"):
            p.locator(f'[data-f="{key}"]').check()
        p.locator('#bk-submit-form [type=submit]').click()
        expect(p.locator('[data-ferr="passengerPhone"]')).to_contain_text("country code")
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

    def test_mainland_phone_and_advisory_flight_validation(self):
        p = self.page
        p.goto(self.base + "/booking.html?mock=ok")
        p.locator('.bk-stage').wait_for()
        p.locator('#bk-pname').fill('Demo Guest')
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
        self.assertEqual(body['consent']['version'], '2026-12')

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
        expect(returning).to_contain_text("14:00")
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
        expect(returning).not_to_contain_text("09:00")
        # An incomplete return on an earlier day must also be cleared on departure edits.
        outbound.click()
        p.locator('[data-pick-date$="-21"]').click()
        p.keyboard.press("Escape")
        expect(returning).to_contain_text("Select a date")
        returning.click()
        p.locator('[data-pick-date$="-21"]').click()
        expect(p.locator('[data-pick-time="10:00"]')).to_be_disabled()
        p.locator('[data-pick-time="10:15"]').click()
        expect(returning).to_contain_text("10:15")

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
        self.assertTrue(dialog.locator('a[href^="mailto:"]').get_attribute('href').startswith('mailto:bd@lyctai.com?'))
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
        p.route('**/website-bookings/quote', lambda route: route.fulfill(json={'vehicles': vehicles}))
        p.goto(self.base + '/booking.html?t=CITY_TRIP&at=2027-01-02T10:00:00%2B08:00&o=Test&oc=广州&d=Test')
        stage = p.locator('.bk-stage')
        expect(stage).to_have_attribute('data-stage-key', 'COMFORT_SEDAN')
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
