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
        click("Teaching materials")
        wait(1500)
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
        click("Previous")
        page.wait_for_url("**/teaching-3/")
        click("Previous")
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
                "document.querySelector('canvas').width===document.documentElement.clientWidth"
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
    assert not errors, errors
