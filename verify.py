from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 c=b.new_context(permissions=['clipboard-read','clipboard-write'])
 c.add_init_script('''let orig=window.requestAnimationFrame.bind(window);window.log=[];
 window.requestAnimationFrame=f=>orig(t=>{let start=performance.now();f(t);log.push([t,performance.now()-start])});
 document.addEventListener("click",()=>window.activated=performance.now(),true)''')
 t=c.new_page()
 t.set_default_timeout(4000)
 errors=[]
 t.on('pageerror',lambda e: errors.append(str(e)))
 def click(s):t.get_by_text(s,exact=True).click()
 def wait(ms):t.wait_for_timeout(ms)
 def state():return t.evaluate('JSON.parse(localStorage.getItem("aluczak.metal.v3"))')
 for host in ['http://localhost:3000/','http://localhost:3031/~aluczak/']:
  t.goto(host)
  t.wait_for_selector('.on')
  wait(150)
  click('Teaching materials');wait(1500)
  log=t.evaluate("log.filter(([x])=>x>=activated).map(([x,y])=>[Math.round(x-activated),Math.round(y)])")
  print(host,log[:5],log[-2:],len(log),'frames')
  wait(120)
  assert t.evaluate('log.at(-1)[0]+120<performance.now()')
  assert sum(map(len,state()['layers']))>0
  assert state()['wall']
  t.evaluate("window.slash=document.querySelector('.counter span:nth-child(2)')")
  def marker():
   return t.evaluate('[slash.isConnected,slash.getBoundingClientRect().x,slash.getBoundingClientRect().y]')
  origin=marker()
  assert not t.locator('.prev a').count()
  click('Next');t.wait_for_url('**/teaching-2/');wait(100)
  assert marker()==origin and t.locator('.prev a').count()
  t.evaluate("window.prev=document.querySelector('.prev a')")
  click('Next');t.wait_for_url('**/teaching-3/');wait(350)
  assert marker()==origin and t.evaluate('prev.isConnected')
  click('Next');t.wait_for_url('**/teaching-4/')
  assert marker()==origin and not t.locator('.next a').count()
  click('Previous');t.wait_for_url('**/teaching-3/')
  click('Previous');t.wait_for_url('**/teaching-2/')
  t.go_back();t.wait_for_selector('text=Trójliść')
  t.go_forward();t.wait_for_selector("text=Inwolucje")
  click('Next');t.wait_for_url('**/teaching-3/')

  t.set_viewport_size({'width':320,'height':650});wait(900)
  a=t.get_by_text('Rzędy, Generatory i nie tylko')
  a.evaluate("e=>{let r=document.createRange();r.selectNodeContents(e);getSelection().removeAllRanges();getSelection().addRange(r)}")
  t.keyboard.press('Control+c')
  assert t.evaluate('navigator.clipboard.readText()')==a.inner_text()
  t.evaluate('getSelection().removeAllRanges()')
  t.keyboard.press('Shift+D')
  click('Almost full')
  assert not t.locator('.clue').count()
  # A zoom cycle must preserve every column and cannot complete the clue.
  before=state()
  for w,h in [(513,420),(1537,860),(321,650),(320,650)]*2:
   t.set_viewport_size({'width':w,'height':h})
   t.wait_for_function("document.querySelector('canvas').width===document.documentElement.clientWidth")
   assert not t.locator('.clue').count()
  t.reload();t.wait_for_selector('.on')
  assert not t.locator('.clue').count()
  after=state()
  for key in ['depths','layers','unlocked','clueHeight']:
   assert before[key]==after[key],key
  t.keyboard.press('Shift+D')
  click('Reveal')
  assert t.locator('.clue').count()
  click('Overflow')
  t.keyboard.press('Escape')
  assert max(state()['depths'])>44
  t.reload();t.wait_for_selector('.clue')
  t.set_viewport_size({'width':900,'height':540})
  t.locator('.clue').click();wait(150)
  t.reload();t.wait_for_selector('.on')
  assert state()['residual']==.1 and not state()['wall']
  t.emulate_media(reduced_motion='reduce')
  t.keyboard.press('Shift+D');click('Reveal');click('Clean up');t.keyboard.press('Escape')
  assert state()['residual']==.1 and state()['lost']==0
  click('Antoni Łuczak');t.wait_for_url(host)
  with c.expect_page() as tab:t.get_by_text('About',exact=True).click(modifiers=['Control'])
  tab.value.wait_for_selector('.on');tab.value.close()
  t.emulate_media(reduced_motion='no-preference')
  for page in ['about','teaching','teaching-2','teaching-3','teaching-4','profiles','honors']:
   t.goto(host+page+'/');t.wait_for_selector('.on')
   for w,h in [(320,640),(568,320),(683,384),(390,844),(1366,768)]:
    t.set_viewport_size({'width':w,'height':h});wait(45)
    assert t.evaluate("document.documentElement.scrollWidth<=innerWidth"),(w,page)
  z=b.new_page(java_script_enabled=False)
  z.goto(host);z.get_by_text('Teaching materials').click()
  assert z.locator('li').count()==4
  z.close()
  print('passed',host)
 assert not errors,errors
