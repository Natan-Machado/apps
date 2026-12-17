# Abre o app no Chrome headless (celular e PC), lança um gasto e tira prints.
import sys, json
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5173"
OUT = sys.argv[1]
erros = []

def preparar(page):
    page.on("console", lambda m: erros.append(f"[{m.type}] {m.text}") if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: erros.append(f"[pageerror] {e}"))
    page.goto(BASE + "/index.html")
    page.evaluate("""localStorage.setItem('fin_conexao', JSON.stringify({url: location.origin + '/api', token: 'segredo'}))""")
    page.reload()
    page.wait_for_selector(".tiles", timeout=8000)
    page.wait_for_timeout(500)

with sync_playwright() as p:
    nav = p.chromium.launch(channel="chrome")
    cel = nav.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    page = cel.new_page()
    preparar(page)
    page.screenshot(path=f"{OUT}/1-inicio-cel.png", full_page=True)

    page.fill("#txt-rapido", "monster 12 débito ontem")
    page.press("#txt-rapido", "Enter")
    page.wait_for_selector("#lancar[open]")
    page.wait_for_timeout(300)
    page.screenshot(path=f"{OUT}/2-lancar-cel.png")
    estado = page.evaluate("""({valor: document.querySelector('#l-valor').value, desc: document.querySelector('#l-desc').value,
        cat: document.querySelector('#l-cat').value, forma: document.querySelector('.chip.ativo')?.textContent, data: document.querySelector('#l-data').value})""")
    print("folha:", json.dumps(estado, ensure_ascii=False))
    page.click("#l-salvar")
    page.wait_for_timeout(1500)
    print("fila depois de salvar:", page.evaluate("localStorage.getItem('fin_fila')"))

    page.click(".inferior a[data-view=mes]")
    page.wait_for_timeout(600)
    page.screenshot(path=f"{OUT}/3-lista-cel.png", full_page=True)
    print("tem Monster na lista:", page.locator("text=Monster").count())

    # editar o item e apagar
    page.locator(".item[data-editar=variaveis]", has_text="Monster").first.click()
    page.wait_for_selector("#lancar[open]")
    page.screenshot(path=f"{OUT}/4-editar-cel.png")
    page.keyboard.press("Escape")

    page.click(".inferior a[data-view=graficos]")
    page.wait_for_timeout(600)
    page.screenshot(path=f"{OUT}/5-graficos-cel.png", full_page=True)
    page.click(".inferior a[data-view=cartoes]")
    page.wait_for_timeout(400)
    page.screenshot(path=f"{OUT}/6-cartoes-cel.png", full_page=True)

    # parcelado por texto
    page.click("#btn-lancar")
    page.wait_for_selector("#lancar[open]")
    page.fill("#l-texto", "fone 315 em 5x nubank")
    page.wait_for_timeout(200)
    page.screenshot(path=f"{OUT}/7-parcelado-cel.png")
    page.click("#l-salvar")
    page.wait_for_timeout(1200)
    print("fila:", page.evaluate("localStorage.getItem('fin_fila')"))

    pc = nav.new_context(viewport={"width": 1366, "height": 900})
    page2 = pc.new_page()
    preparar(page2)
    page2.wait_for_timeout(500)
    page2.screenshot(path=f"{OUT}/8-inicio-pc.png", full_page=True)
    page2.click(".lateral a[data-view=graficos]")
    page2.wait_for_timeout(500)
    page2.hover("#g-ano svg rect[fill=transparent] >> nth=11")
    page2.wait_for_timeout(200)
    page2.screenshot(path=f"{OUT}/9-graficos-pc.png", full_page=True)
    page2.click(".lateral a[data-view=metas]")
    page2.wait_for_timeout(300)
    page2.screenshot(path=f"{OUT}/10-metas-pc.png", full_page=True)
    nav.close()

print("ERROS:", json.dumps(erros, ensure_ascii=False, indent=1))
