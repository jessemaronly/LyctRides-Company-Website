"""Run with python3 scripts/test-booking-interactions.py (requires playwright and Chromium)."""
import functools
import shutil
import socket
import threading
import unittest
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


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
        self.assertEqual(p.evaluate("new URL(location.href).searchParams.get('oc')"), "香港")
        p.locator('[data-seat-group="7"]').click()
        p.locator('.bk-tier-picker [data-vehicle-select="LUXURY_MPV_7"]').click()
        expect(p.locator('.bk-stage-car')).to_have_attribute("src", "/assets/booking/vehicles/alphard.png")
        p.locator('#bk-pname').fill("Test Rider")
        p.locator('#bk-pphone').fill("13800000000")
        for field in ("consentTerms", "consentPrivacy"):
            p.locator(f'[data-f={field}]').check()
        p.locator('#bk-submit-form [type=submit]').click()
        expect(p.locator('.bk-confirmed')).to_contain_text("Luxury MPV", timeout=15000)
        p.reload()
        expect(p.locator('.bk-confirmed')).to_contain_text("Luxury MPV")

    def check_submission(self, mode):
        p = self.page
        p.goto(self.base + "/booking.html?mock=" + mode)
        p.locator('[data-vehicle-select]').first.wait_for()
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


if __name__ == "__main__":
    unittest.main()
