# Abre o app no Chrome headless (celular e PC), faz um treino e tira prints.
# Uso: npm run dev (outro terminal) e depois: python tests/e2e.py <pasta-dos-prints>
import sys
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5174"
OUT = sys.argv[1]
erros = []

def preparar(page):
    page.on("console", lambda m: erros.append(f"[{m.type}] {m.text}") if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: erros.append(f"[pageerror] {e}"))
    page.goto(BASE + "/index.html#config?url=" + BASE + "/api&token=segredo")
    page.wait_for_selector(".destaque-card", timeout=8000)
    page.wait_for_timeout(1200)

with sync_playwright() as p:
    nav = p.chromium.launch(channel="chrome")
    cel = nav.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    page = cel.new_page()
    preparar(page)
    page.screenshot(path=f"{OUT}/1-inicio-cel.png", full_page=True)

    # Preferência velha com um local que não existe nesta planilha: tem de ser ignorada
    page.evaluate("localStorage.setItem('treino_prefs', JSON.stringify({local: 'Smart Fit (T2)'}))")
    page.reload()
    page.wait_for_selector(".destaque-card", timeout=8000)
    page.wait_for_timeout(800)

    # Começar o treino sugerido: exercícios fechados, só o nome
    sugerido = page.inner_text(".destaque-card .grande")
    page.click("#btn-comecar")
    page.wait_for_selector(".ex")
    page.wait_for_timeout(300)
    page.screenshot(path=f"{OUT}/2-treinar-cel.png", full_page=True)
    assert "Smart Fit (alpes)" in page.inner_text(".sessao-topo"), "local padrão não é o da planilha"
    assert page.is_hidden("#tela-ex") and page.locator(".ultima-box").count() == 0, "treino devia abrir limpo"
    # Grade de dias: 7 rótulos e 84 dias numa grade só (rótulos alinhados com os quadrados)
    page.click(".inferior a[data-view=inicio]")
    page.wait_for_timeout(300)
    assert page.locator(".cal .cal-rot").count() == 7 and page.locator(".cal .cal-dia").count() == 84
    alt = page.evaluate("(() => { const r = document.querySelectorAll('.cal .cal-rot'); const d = document.querySelectorAll('.cal .cal-dia'); return [r[6].getBoundingClientRect().top, d[6].getBoundingClientRect().top, d[7].getBoundingClientRect().top]; })()")
    assert abs(alt[0] - alt[1]) < 12 and alt[2] < alt[1], f"rótulo D desalinhado: {alt}"
    page.click(".inferior a[data-view=treinar]")
    page.wait_for_selector(".ex")
    assert page.locator("#perfil-atual").count() == 0, "nome da planilha no topo"

    # Abrir o 1º exercício: abre a tela dele, com a última vez por série e o histórico
    page.locator(".ex .ex-cab").first.click()
    page.wait_for_timeout(300)
    aberto = page.locator("#tela-ex")
    assert aberto.is_visible(), "tela do exercício não abriu"
    nome = aberto.locator("#tela-tit").inner_text()
    assert aberto.locator(".hist-ex li").count() >= 1, "histórico do exercício não apareceu"
    assert aberto.locator(".ultima-box .ultima-grade span").count() >= 2, "última vez por série não apareceu"
    assert aberto.locator(".antes").count() == 1, "linha 'na última vez' não apareceu"
    page.screenshot(path=f"{OUT}/2a-exercicio-aberto-cel.png", full_page=True)

    # Salvar a 1ª série: painel central do descanso, só conta depois de escolher
    aberto.locator(".btn-ok").click()
    page.wait_for_timeout(300)
    assert page.is_visible("#descanso.central [data-t='120']"), "escolha do descanso não apareceu"
    assert page.locator("#descanso .desc-t").count() == 0, "descanso não pode começar sozinho"
    page.screenshot(path=f"{OUT}/2b-escolher-descanso-cel.png")
    page.click("#descanso [data-t='120']")
    page.wait_for_timeout(300)
    t = page.inner_text("#descanso .desc-t")
    assert t in ("2:00", "1:59"), t
    page.screenshot(path=f"{OUT}/2c-descanso-cel.png")
    page.click("#descanso [data-min]")
    page.wait_for_timeout(200)
    assert "mini" in page.get_attribute("#descanso", "class")

    # 2ª série com 999 kg; repetir o mesmo envio logo em seguida não duplica
    aberto = page.locator("#tela-ex")
    aberto.locator("input[name=peso]").fill("999")
    reps2 = aberto.locator("input[name=reps]").input_value()
    aberto.locator(".btn-ok").click()
    page.wait_for_timeout(200)
    page.click("#descanso [data-x]")
    aberto = page.locator("#tela-ex")
    aberto.locator("input[name=reps]").fill(reps2)
    aberto.locator("input[name=peso]").fill("999")
    aberto.locator(".btn-ok").click()
    page.wait_for_timeout(2500)  # fila envia + relê
    feitas = page.locator("#tela-ex .serie.feita").count()
    assert feitas == 2, f"esperava 2 séries feitas (sem duplicar), achei {feitas}"
    page.screenshot(path=f"{OUT}/3-series-cel.png", full_page=True)
    assert page.locator("#tela-ex .serie.feita .dif.pos").count() == 1, "comparação ▲ não apareceu na série de 999"
    fila = page.evaluate("JSON.parse(localStorage.getItem('treino_fila')||'[]').length")
    assert fila == 0, f"fila não esvaziou: {fila}"

    # Editar a série de 999 kg para 100
    page.locator("#tela-ex .serie.feita").nth(1).click()
    page.wait_for_selector("#dialogo[open]")
    page.fill("#dialogo input[name=peso]", "100")
    page.click("#dialogo .btn-primario")
    page.wait_for_timeout(2500)
    txt = page.locator("#tela-ex .serie.feita").nth(1).inner_text()
    assert "100" in txt, txt

    # Fechar a tela do exercício
    page.click("#tela-ex [data-fechar-ex]")
    page.wait_for_timeout(200)
    assert page.is_hidden("#tela-ex")

    # Cardio no fim do treino: esteira 20 min, 3 km
    page.click(".card.cardio [data-cardio='Esteira']")
    page.wait_for_timeout(200)
    page.fill(".cardio-form input[name=min]", "20")
    page.fill(".cardio-form input[name=km]", "3")
    page.click(".cardio-form .btn-primario")
    page.wait_for_timeout(2500)
    c_txt = page.locator(".card.cardio .serie.feita").first.inner_text()
    assert "20 min" in c_txt and "3 km" in c_txt and "9 km/h" in c_txt, c_txt
    page.locator(".card.cardio").scroll_into_view_if_needed()
    page.screenshot(path=f"{OUT}/3b-cardio-cel.png")

    # Finalizar: o relatório só aparece depois de concluir
    page.click("#btn-finalizar")
    page.wait_for_selector("#dialogo[open]")
    assert page.locator("#dialogo #rel").count() == 0, "relatório antes de finalizar"
    fin = page.inner_text("#dialogo .tiles")
    assert "Musculação" in fin and "Cardio" in fin and "20 min" in fin and "Tempo total" in fin, fin
    page.screenshot(path=f"{OUT}/4-finalizar-cel.png")
    page.click("#dialogo #ok")
    page.wait_for_selector("#dialogo[open] .rel-img", timeout=5000)
    page.wait_for_timeout(400)
    page.screenshot(path=f"{OUT}/4b-concluido-relatorio-cel.png")
    page.click("#dialogo .fechar")
    page.wait_for_timeout(300)

    # Histórico -> sessão
    page.click(".inferior a[data-view=historico]")
    page.wait_for_timeout(300)
    page.screenshot(path=f"{OUT}/5-historico-cel.png", full_page=True)
    page.locator("[data-sessao]").first.click()
    page.wait_for_timeout(300)
    page.screenshot(path=f"{OUT}/6-sessao-cel.png", full_page=True)
    page.click("#relatorio")
    page.wait_for_selector("#dialogo[open] .rel-img")
    page.wait_for_timeout(500)
    page.screenshot(path=f"{OUT}/6b-relatorio-cel.png")
    src = page.get_attribute(".rel-img", "src")
    b64 = page.evaluate("async (u) => { const b = await (await fetch(u)).blob(); return await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }); }", src)
    import base64
    open(f"{OUT}/relatorio.png", "wb").write(base64.b64decode(b64.split(",")[1]))
    page.click("#dialogo .fechar")

    # Aviso do descanso pelo service worker (forçado, como o botão de teste).
    # O Chrome automatizado não exibe notificações, então confere que o timer do
    # service worker disparou na hora e tentou notificar.
    cel.grant_permissions(["notifications"], origin=BASE)
    n = page.evaluate("""async () => {
      const r = await navigator.serviceWorker.register('sw.js');
      await navigator.serviceWorker.ready;
      const t0 = Date.now();
      const msg = new Promise(ok => navigator.serviceWorker.addEventListener('message', e => ok({ ...e.data, ms: Date.now() - t0 })));
      r.active.postMessage({ tipo: 'descanso', fim: Date.now() + 1500, texto: 'Teste', sempre: true });
      return await Promise.race([msg, new Promise(ok => setTimeout(() => ok(null), 5000))]);
    }""")
    assert n and n["tipo"] == "descanso-disparou" and n["notificacao"] and 1300 <= n["ms"] <= 3000, n
    print("aviso do descanso:", n)

    # Progresso
    page.click(".inferior a[data-view=progresso]")
    page.wait_for_timeout(400)
    page.screenshot(path=f"{OUT}/7-progresso-geral-cel.png", full_page=True)
    page.click("[data-aba=exercicio]")
    page.wait_for_timeout(300)
    page.select_option("#sel-ex", "LegPress")
    page.wait_for_timeout(300)
    page.screenshot(path=f"{OUT}/8-progresso-ex-cel.png", full_page=True)

    # Fichas
    page.click(".inferior a[data-view=fichas]")
    page.wait_for_timeout(300)
    page.screenshot(path=f"{OUT}/9-fichas-cel.png", full_page=True)

    # Perfis: segunda planilha pelo link, troca e volta
    sessao_antes = page.evaluate("localStorage.getItem('treino_sessao')")
    page.goto(BASE + "/index.html#config?url=" + BASE + "/api%3Fp%3D2&token=segredo&nome=Ana")
    page.wait_for_selector(".destaque-card", timeout=8000)
    page.wait_for_timeout(800)
    assert page.evaluate("(() => { const p = JSON.parse(localStorage.getItem('treino_perfis')); return p.lista.find(x => x.id === p.ativo).nome; })()") == "Ana"
    page.click("a.icone.so-mobile")
    page.wait_for_timeout(300)
    page.screenshot(path=f"{OUT}/12-perfis-cel.png", full_page=True)
    # Cor do app: rosa na planilha da Ana, sobrevive ao recarregar
    acento = "getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()"
    page.click("[data-cor=rosa]")
    assert page.evaluate(acento) == "#c2255c", page.evaluate(acento)
    page.reload()
    page.wait_for_selector(".cores", timeout=8000)
    page.wait_for_timeout(300)
    assert page.evaluate(acento) == "#c2255c", "cor não ficou salva"
    assert page.evaluate("(() => { const p = JSON.parse(localStorage.getItem('treino_perfis')); return p.lista.find(x => x.id === p.ativo).nome; })()") == "Ana"
    page.locator(".cores").scroll_into_view_if_needed()
    page.screenshot(path=f"{OUT}/13-cor-cel.png", full_page=False)
    assert page.locator("[data-perfil-usar]").count() == 1
    page.click("[data-perfil-usar]")
    page.wait_for_selector(".destaque-card", timeout=8000)
    page.wait_for_timeout(500)
    assert page.evaluate("(() => { const p = JSON.parse(localStorage.getItem('treino_perfis')); return p.lista.find(x => x.id === p.ativo).nome; })()") == "Minha planilha"
    assert page.evaluate(acento) == "#c2410c", "cor da outra planilha vazou"
    perfis = page.evaluate("JSON.parse(localStorage.getItem('treino_perfis')).lista.map(x => x.nome)")
    assert perfis == ["Minha planilha", "Ana"], perfis
    assert page.evaluate("localStorage.getItem('treino_sessao')") == sessao_antes

    # Link de acesso: copiar num aparelho, colar no app recém-instalado (sem nada salvo)
    cel.grant_permissions(["clipboard-read", "clipboard-write"], origin=BASE)
    page.click("a.icone.so-mobile")
    page.wait_for_timeout(300)
    # Tamanho do texto
    page.click("[data-fonte=g]")
    assert page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--esc').trim()") == "1.15"
    page.screenshot(path=f"{OUT}/15-config-cel.png", full_page=True)
    page.click("[data-fonte=m]")
    page.wait_for_timeout(300)
    page.click("[data-copiar-acesso]")
    page.wait_for_timeout(300)
    copiado = page.evaluate("navigator.clipboard.readText()")
    assert "#config?url=" in copiado and "token=segredo" in copiado, copiado
    novo = nav.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    novo.grant_permissions(["clipboard-read", "clipboard-write"], origin=BASE)
    p3 = novo.new_page()
    p3.on("pageerror", lambda e: erros.append(f"[pageerror] {e}"))
    p3.goto(BASE + "/index.html")
    p3.wait_for_selector("#colar-acesso", timeout=8000)
    p3.screenshot(path=f"{OUT}/14-colar-acesso-cel.png", full_page=False)
    p3.evaluate("t => navigator.clipboard.writeText(t)", copiado)
    p3.click("#colar-acesso")
    p3.wait_for_selector(".destaque-card", timeout=8000)
    assert p3.evaluate("JSON.parse(localStorage.getItem('treino_perfis')).lista.length") == 1
    novo.close()

    # PC
    pc = nav.new_context(viewport={"width": 1366, "height": 900})
    page2 = pc.new_page()
    preparar(page2)
    page2.screenshot(path=f"{OUT}/10-inicio-pc.png", full_page=True)
    page2.click(".lateral a[data-view=progresso]")
    page2.wait_for_timeout(400)
    page2.screenshot(path=f"{OUT}/11-progresso-pc.png", full_page=True)
    nav.close()

print("sugerido:", sugerido, "| exercício:", nome)
print("erros no console:", erros or "nenhum")
