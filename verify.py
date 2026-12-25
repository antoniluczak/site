from playwright.sync_api import sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
    context = browser.new_context(permissions=["clipboard-read", "clipboard-write"])
    context.add_init_script("""
        const frame = window.requestAnimationFrame.bind(window);
        window.log = [];
        window.requestAnimationFrame = (callback) => frame((time) => {
            const start = performance.now();
            callback(time);
            log.push([time, performance.now() - start]);
        });
        document.addEventListener('click', () => {
            window.activated = performance.now();
        }, true);
    """)
    page = context.new_page()
    page.set_default_timeout(4000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def click(s):
        page.get_by_text(s, exact=True).click()

    def wait(ms):
        page.wait_for_timeout(ms)

    def state():
        return page.evaluate('JSON.parse(localStorage.getItem("aluczak.metal.v3"))')

    for host in ["http://localhost:3000/", "http://localhost:3031/~aluczak/"]:
        page.goto(host)
        page.wait_for_selector(".on")
        wait(150)
        page.locator("h1").dblclick()
        assert page.evaluate("!getSelection().isCollapsed")
        page.locator('a[href="teaching/"]').click()
        page.wait_for_url("**/teaching/")
        wait(3500)
        log = page.evaluate(
            "log.filter(([x])=>x>=activated).map(([x,y])=>[Math.round(x-activated),Math.round(y)])"
        )
        print(host, log[:5], log[-2:], len(log), "frames")
        wait(120)
        assert page.evaluate("log.at(-1)[0]+120<performance.now()")
        assert sum(map(len, state()["layers"])) > 0
        assert state()["wall"]
        page.evaluate("window.slash=document.querySelector('.counter span:nth-child(2)')")

        def marker():
            return page.evaluate(
                "[slash.isConnected,slash.getBoundingClientRect().x,slash.getBoundingClientRect().y]"
            )

        origin = marker()
        assert not page.locator(".prev a").count()
        # A drag on the linked name should select text. The next ordinary
        # click should still work even if Chromium retains that selection.
        name = page.locator("h1 a").bounding_box()
        y = name["y"] + name["height"] / 2
        page.mouse.move(name["x"] + 3, y)
        page.mouse.down()
        page.mouse.move(name["x"] + name["width"] - 4, y, steps=10)
        page.mouse.up()
        assert page.evaluate("getSelection().toString()") == "Antoni Łuczak"
        assert page.url == host + "teaching/"
        click("Next")
        page.wait_for_url("**/teaching-2/")
        wait(100)
        assert marker() == origin and page.locator(".prev a").count()
        page.evaluate("window.prev=document.querySelector('.prev a')")
        click("Next")
        page.wait_for_url("**/teaching-3/")
        wait(350)
        assert marker() == origin and page.evaluate("prev.isConnected")
        click("Next")
        page.wait_for_url("**/teaching-4/")
        assert marker() == origin and not page.locator(".next a").count()
        click("Prev")
        page.wait_for_url("**/teaching-3/")
        click("Prev")
        page.wait_for_url("**/teaching-2/")
        page.go_back()
        page.wait_for_selector("text=Trójliść")
        page.go_forward()
        page.wait_for_selector("text=Inwolucje")
        click("Next")
        page.wait_for_url("**/teaching-3/")

        page.set_viewport_size({"width": 320, "height": 650})
        wait(900)
        title = page.get_by_text("Rzędy, Generatory i nie tylko")
        title.evaluate("""element => {
            const range = document.createRange();
            range.selectNodeContents(element);
            getSelection().removeAllRanges();
            getSelection().addRange(range);
        }""")
        page.keyboard.press("Control+c")
        assert page.evaluate("navigator.clipboard.readText()") == title.inner_text()
        page.evaluate("getSelection().removeAllRanges()")
        page.keyboard.press("Shift+D")
        click("Almost full")
        assert not page.locator(".clue").count()
        # A zoom cycle must preserve every column and cannot complete the clue.
        before = state()
        for w, h in [(513, 420), (1537, 860), (321, 650), (320, 650)] * 2:
            page.set_viewport_size({"width": w, "height": h})
            page.wait_for_function(
                "document.querySelector('canvas').clientWidth === document.documentElement.clientWidth"
            )
            assert not page.locator(".clue").count()
        page.reload()
        page.wait_for_selector(".on")
        assert not page.locator(".clue").count()
        after = state()
        for key in ["depths", "layers", "unlocked", "clueHeight"]:
            assert before[key] == after[key], key
        page.keyboard.press("Shift+D")
        click("Reveal")
        assert page.locator(".clue").count()
        click("Overflow")
        page.keyboard.press("Escape")
        assert max(state()["depths"]) > 44
        page.reload()
        page.wait_for_selector(".clue")
        page.set_viewport_size({"width": 900, "height": 540})
        page.locator(".clue").click()
        wait(150)
        page.reload()
        page.wait_for_selector(".on")
        assert state()["residual"] == 0.1 and not state()["wall"]
        page.emulate_media(reduced_motion="reduce")
        page.keyboard.press("Shift+D")
        click("Reveal")
        click("Clean up")
        page.keyboard.press("Escape")
        assert state()["residual"] == 0.1 and state()["lost"] == 0
        click("Antoni Łuczak")
        page.wait_for_url(host)
        with context.expect_page() as tab:
            page.get_by_text("About", exact=True).click(modifiers=["Control"])
        tab.value.wait_for_selector(".on")
        tab.value.close()
        page.emulate_media(reduced_motion="no-preference")
        for route in [
            "about",
            "teaching",
            "teaching-2",
            "teaching-3",
            "teaching-4",
            "profiles",
            "honors",
        ]:
            page.goto(host + route + "/")
            page.wait_for_selector(".on")
            for w, h in [(320, 640), (568, 320), (683, 384), (390, 844), (1366, 768)]:
                page.set_viewport_size({"width": w, "height": h})
                wait(45)
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), (w, route)
        fallback = browser.new_page(java_script_enabled=False)
        fallback.goto(host)
        fallback.get_by_text("Teaching materials").click()
        assert fallback.locator("li").count() == 4
        fallback.close()
        print("passed", host)
    # Compare identical transitions from an empty pile. Opening the panel
    # must preserve the configured value, including accelerated test rates.
    for rate in [0, 0.018, 1.018, 2.018]:
        test = browser.new_page(reduced_motion="reduce")
        test.goto("http://localhost:3000/")
        test.wait_for_selector(".on")
        test.evaluate("async r => (await import('/metal.js')).settings.retention = r", rate)
        test.keyboard.press("Shift+D")
        assert test.evaluate("async () => (await import('/metal.js')).settings.retention") == rate
        test.locator('a[href="teaching/"]').click()
        test.wait_for_selector(".courses")
        result = test.evaluate('JSON.parse(localStorage["aluczak.metal.v3"])')
        settled = sum(result["depths"])
        if rate == 0:
            assert settled == 0
        else:
            assert abs(settled / result["lost"] - rate) < 0.04, (rate, settled)
        test.close()

    # Build traces from the actual title underline. Then change margins,
    # trigger wrapping and emulate a desktop zoom without consuming material.
    screen = context.new_page()
    screen.set_viewport_size({"width": 1200, "height": 768})
    screen.emulate_media(reduced_motion="reduce")
    screen.goto("http://localhost:3000/about/")
    screen.wait_for_selector(".on")
    screen.evaluate("""async () => {
        (await import('/metal.js')).settings.staining = 30;
        document.querySelector('h1 a').click();
    }""")
    screen.wait_for_selector(".home")
    screen.wait_for_timeout(160)
    screen.emulate_media(reduced_motion="no-preference")

    def heading_crop():
        return screen.evaluate("""() => {
            const c = document.querySelector('canvas');
            const left = Math.floor(c.width / 2) - 155;
            const top = Math.round(document.querySelector('h1').getBoundingClientRect().top);
            const {data} = c.getContext('2d').getImageData(left, top + 50, 310, 40);
            return Array.from(data.filter((_, i) => i % 4 === 3));
        }""")

    band = heading_crop()
    assert max(band) > 0
    screen.evaluate("log.length = 0")
    screen.set_viewport_size({"width": 1300, "height": 940})
    screen.wait_for_timeout(350)
    assert heading_crop() == band
    assert screen.evaluate("log.length < 6")
    before = screen.evaluate('JSON.parse(localStorage["aluczak.metal.v3"])')
    session = context.new_cdp_session(screen)
    for width, scale in [(360, 1), (360, 1.5)]:
        screen.evaluate("log.length = 0")
        session.send(
            "Emulation.setDeviceMetricsOverride",
            dict(width=width, height=800, deviceScaleFactor=scale, mobile=False),
        )
        screen.wait_for_function("log.length > 0")
        screen.wait_for_timeout(350)
        assert screen.evaluate("log.length < 6"), "Resizing started an animation"
        after = screen.evaluate('JSON.parse(localStorage["aluczak.metal.v3"])')
        for key in ["wall", "lost", "depths", "layers"]:
            assert before[key] == after[key], key
    screen.close()

    # Fractional display scaling must leave both text and sediment opaque
    # at cell boundaries. Test a clean wall to exclude intentional stains.
    for scale in [1.25, 1.5, 2]:
        screen = browser.new_page(
            viewport={"width": 1367, "height": 769}, device_scale_factor=scale
        )
        screen.goto("http://localhost:3000/")
        screen.wait_for_selector(".on")
        screen.keyboard.press("Shift+D")
        screen.get_by_text("Reveal", exact=True).click()
        screen.keyboard.press("Escape")
        screen.wait_for_selector(".clue")
        screen.evaluate("() => new Promise(resolve => requestAnimationFrame(() => resolve()))")
        assert screen.evaluate("""() => {
            const canvas = document.querySelector('canvas');
            const {width, height} = canvas;
            if (Math.abs(width - innerWidth * devicePixelRatio) > 1) return false;
            if (Math.abs(height - innerHeight * devicePixelRatio) > 1) return false;
            const {data} = canvas.getContext('2d').getImageData(0, 0, width, height);
            let ink = false;
            let pile = false;
            for (let i = 3; i < data.length; i += 4) {
                if (data[i] === 0) continue;
                if (data[i] !== 255) return false;
                if (i < data.length / 2) ink = true;
                if (i > data.length * 0.9) pile = true;
            }
            return ink && pile;
        }""")
        screen.close()
    assert not errors, errors
