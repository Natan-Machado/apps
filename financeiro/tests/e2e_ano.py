import sys
from playwright.sync_api import sync_playwright
OUT = sys.argv[1]; erros = []
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    pg = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    pg.on("pageerror", lambda e: erros.append(str(e)))
    pg.on("console", lambda m: erros.append(m.text) if m.type == "error" else None)
    pg.goto("http://localhost:5173/index.html")
    pg.evaluate("localStorage.setItem('fin_conexao', JSON.stringify({url: location.origin + '/api', token: 'segredo'}))")
    pg.reload(); pg.wait_for_timeout(2500)
    pg.goto("http://localhost:5173/index.html#graficos"); pg.reload(); pg.wait_for_timeout(1500)
    print("botoes de ano:", pg.locator("[data-ano]").all_inner_texts())
    pg.click("[data-ano='2026']"); pg.wait_for_timeout(1200)
    print("titulo:", pg.locator("#conteudo h3").first.inner_text())
    pg.screenshot(path=f"{OUT}/ano-arquivado.png", full_page=True)
    pg.goto("http://localhost:5173/index.html#config"); pg.reload(); pg.wait_for_timeout(1200)
    print("botao virar:", pg.locator("#btn-virar").inner_text())
    pg.screenshot(path=f"{OUT}/config.png", full_page=True)
    b.close()
print("ERROS:", erros)
