#!/usr/bin/env python3
"""
GeekNook Review Envelope & Insert Card Generator.
Generates docs/review-envelope.html (print-ready CSS @page + pure vector SVG QR)
and renders docs/GeekNook_Review_Envelope.pdf + PNG inspection previews via Playwright.
"""

import json
import os
import subprocess
import sys
from pathlib import Path
from reportlab.graphics.barcode import qr


def build_qr_svg(url: str, bar_level: str = 'H') -> str:
    """Build a crisp, quiet-zone-safe inline SVG QR code from ReportLab's QR engine."""
    widget = qr.QrCodeWidget(url, barLevel=bar_level)
    drawing = widget.draw()
    x0, y0, x1, y1 = widget.getBounds()
    total_w = x1 - x0
    total_h = y1 - y0

    rects = []
    # Skip first background rect if fillColor is None; collect filled dark modules
    for item in drawing.contents:
        if getattr(item, 'fillColor', None) is None:
            continue
        sx = item.x - x0
        # Flip ReportLab Y (bottom-up) to SVG Y (top-down)
        sy = total_h - ((item.y - y0) + item.height)
        rects.append(
            f'<rect x="{sx:.3f}" y="{sy:.3f}" width="{item.width:.3f}" height="{item.height:.3f}" fill="#0e1114"/>'
        )

    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {total_w:.3f} {total_h:.3f}" '
        f'shape-rendering="crispEdges" role="img" aria-label="QR-код для отправки фотоотзыва в Telegram">'
        f'<rect x="0" y="0" width="{total_w:.3f}" height="{total_h:.3f}" fill="#ffffff"/>'
        + ''.join(rects)
        + '</svg>'
    )


def generate_html(tg_url: str, tg_handle: str) -> str:
    qr_svg = build_qr_svg(tg_url, bar_level='H')
    return f"""<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>GEEK NOOK — Конверт и вкладыш для фотоотзыва</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700&family=Onest:wght@400;500;600;700;800&display=swap');

    :root {{
      --ink: #0e1114;
      --ink-muted: #525d6d;
      --ink-subtle: #7a8699;
      --paper: #ffffff;
      --surface: #f5f7fa;
      --border: #d9e0ea;
      --cobalt: #2b70f0;
      --cobalt-soft: #eef4ff;
      --amber: #b45309;
      --amber-soft: #fef3c7;
      --font-sans: 'Onest', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
      --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
    }}

    * {{
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }}

    html, body {{
      margin: 0;
      padding: 0;
      background: #e9edf3;
      color: var(--ink);
      font-family: var(--font-sans);
    }}

    .screen-toolbar {{
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
      padding: 12px 24px;
      background: #0e1114;
      color: #f8fafc;
      border-bottom: 1px solid rgba(255, 255, 255, 0.12);
    }}

    .toolbar-meta {{
      font-size: 13px;
      color: #cbd5e1;
    }}

    .toolbar-meta strong {{
      color: #ffffff;
    }}

    .toolbar-btn {{
      min-height: 40px;
      padding: 8px 18px;
      border: none;
      border-radius: 8px;
      background: var(--cobalt);
      color: #ffffff;
      font-family: var(--font-sans);
      font-weight: 700;
      font-size: 13px;
      cursor: pointer;
    }}

    .sheets-stack {{
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 28px;
      padding: 28px 16px 48px;
    }}

    .sheet-caption {{
      font-family: var(--font-mono);
      font-size: 11px;
      color: #475569;
      margin-bottom: 8px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }}

    /* Generic A4 print sheets with crisp trim marks so any printer handles every page uniformly */
    .a4-sheet {{
      width: 210mm;
      height: 297mm;
      background: #ffffff;
      box-shadow: 0 12px 36px rgba(15, 23, 42, 0.12);
      position: relative;
      padding: 16mm 14mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      page-break-after: always;
      break-after: page;
    }}

    .a4-sheet:last-child {{
      page-break-after: auto;
      break-after: auto;
    }}

    .sheet-header {{
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 0.3mm solid var(--border);
      padding-bottom: 3mm;
      font-family: var(--font-mono);
      font-size: 8.5pt;
      color: var(--ink-subtle);
    }}

    .duet-grid {{
      display: grid;
      grid-template-columns: 105mm;
      gap: 10mm;
      justify-content: center;
      margin: auto 0;
    }}

    .two-up-row {{
      display: flex;
      justify-content: center;
      gap: 10mm;
      margin: auto 0;
      align-items: center;
    }}

    /* A6 Card (105 x 148 mm) */
    .card-a6 {{
      width: 105mm;
      height: 148mm;
      border: 0.35mm dashed #94a3b8;
      background: var(--paper);
      position: relative;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 9mm 8.5mm;
    }}

    .card-a6--cover {{
      background: #0e1114;
      color: #f8fafc;
      border-color: #334155;
    }}

    .cover-top-bar {{
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-family: var(--font-mono);
      font-size: 7.5pt;
      letter-spacing: 0.08em;
      color: #94a3b8;
    }}

    .brand-wordmark {{
      font-weight: 800;
      letter-spacing: 0.14em;
      color: #ffffff;
      font-size: 9.5pt;
    }}

    .cover-center {{
      margin: auto 0;
      padding: 6mm 0;
    }}

    .cover-tag {{
      display: inline-block;
      padding: 1.5mm 3mm;
      border-radius: 1.5mm;
      border: 0.3mm solid rgba(96, 165, 250, 0.45);
      background: rgba(43, 112, 240, 0.16);
      color: #93c5fd;
      font-family: var(--font-mono);
      font-size: 7.5pt;
      font-weight: 700;
      letter-spacing: 0.06em;
      margin-bottom: 5mm;
    }}

    .cover-title {{
      margin: 0 0 4mm;
      font-size: 19pt;
      font-weight: 800;
      line-height: 1.15;
      letter-spacing: -0.02em;
      color: #ffffff;
    }}

    .cover-sub {{
      margin: 0;
      font-size: 9.5pt;
      line-height: 1.48;
      color: #cbd5e1;
      max-width: 78mm;
    }}

    .cover-order-box {{
      border-top: 0.3mm solid rgba(255, 255, 255, 0.14);
      padding-top: 4mm;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 4mm;
      font-size: 8pt;
      color: #94a3b8;
    }}

    .order-fill-line {{
      display: inline-block;
      min-width: 34mm;
      border-bottom: 0.35mm solid rgba(255, 255, 255, 0.45);
      height: 4mm;
    }}

    /* Back / Instruction Card (A6 landscape 148 x 105 mm) */
    .inst-head {{
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 0.3mm solid var(--border);
      padding-bottom: 2mm;
      margin-bottom: 2.2mm;
    }}

    .inst-brand {{
      font-family: var(--font-mono);
      font-size: 8pt;
      font-weight: 700;
      letter-spacing: 0.08em;
      color: var(--ink);
    }}

    .inst-badge {{
      font-family: var(--font-mono);
      font-size: 7.2pt;
      font-weight: 700;
      color: var(--cobalt);
      background: var(--cobalt-soft);
      padding: 0.8mm 2.2mm;
      border-radius: 1.2mm;
    }}

    .inst-title {{
      margin: 0 0 1mm;
      font-size: 11pt;
      font-weight: 800;
      line-height: 1.18;
      letter-spacing: -0.015em;
    }}

    .inst-lead {{
      margin: 0 0 2.2mm;
      font-size: 7.5pt;
      line-height: 1.3;
      color: var(--ink-muted);
    }}

    .steps-list {{
      display: flex;
      flex-direction: column;
      gap: 1.8mm;
      margin-bottom: 0;
    }}

    .step-row {{
      display: grid;
      grid-template-columns: 5.5mm 1fr;
      gap: 2mm;
      align-items: start;
      padding: 1.6mm 2.2mm;
      border: 0.25mm solid var(--border);
      border-radius: 1.6mm;
      background: var(--surface);
    }}

    .step-num {{
      font-family: var(--font-mono);
      font-size: 7.5pt;
      font-weight: 700;
      color: var(--cobalt);
      line-height: 1.25;
    }}

    .step-text strong {{
      display: block;
      font-size: 7.8pt;
      font-weight: 700;
      color: var(--ink);
      margin-bottom: 0.3mm;
    }}

    .step-text span {{
      display: block;
      font-size: 7pt;
      line-height: 1.25;
      color: var(--ink-muted);
    }}

    .qr-panel {{
      display: grid;
      grid-template-columns: 30mm 1fr;
      gap: 3.5mm;
      align-items: center;
      padding: 2.8mm;
      border: 0.35mm solid var(--ink);
      border-radius: 2.2mm;
      background: #ffffff;
      margin-bottom: 3mm;
    }}

    .qr-frame {{
      width: 30mm;
      height: 30mm;
      padding: 1.2mm;
      background: #ffffff;
      border: 0.25mm solid var(--border);
      border-radius: 1.5mm;
    }}

    .qr-frame svg {{
      display: block;
      width: 100%;
      height: 100%;
    }}

    .qr-info-title {{
      font-size: 8.5pt;
      font-weight: 800;
      margin-bottom: 1mm;
      color: var(--ink);
    }}

    .qr-handle {{
      font-family: var(--font-mono);
      font-size: 8.5pt;
      font-weight: 700;
      color: var(--cobalt);
      margin-bottom: 1.2mm;
    }}

    .qr-hint {{
      font-size: 7.2pt;
      line-height: 1.32;
      color: var(--ink-muted);
    }}

    .terms-strip {{
      padding: 1.5mm 2.2mm;
      border-radius: 1.5mm;
      background: var(--amber-soft);
      border: 0.25mm solid #fcd34d;
      font-size: 6.8pt;
      line-height: 1.28;
      color: #78350f;
      margin-bottom: 1.6mm;
    }}

    .inst-foot {{
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-family: var(--font-mono);
      font-size: 6.3pt;
      color: var(--ink-subtle);
      border-top: 0.25mm solid var(--border);
      padding-top: 1.4mm;
    }}

    /* Page 2: Fold & Glue C6 Envelope Template (for in-house A4 printing) */
    .envelope-canvas {{
      position: relative;
      width: 182mm;
      height: 252mm;
      margin: auto;
    }}

    .env-panel {{
      position: absolute;
      border: 0.35mm solid #0e1114;
      background: #ffffff;
    }}

    /* Top closing flap (triangle-like trapezoid) */
    .env-top-flap {{
      left: 10mm;
      top: 4mm;
      width: 162mm;
      height: 44mm;
      border-bottom: 0.35mm dashed #64748b;
      border-radius: 14mm 14mm 0 0;
      background: #f8fafc;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 4mm;
    }}

    .env-top-flap small {{
      font-family: var(--font-mono);
      font-size: 7pt;
      color: var(--ink-subtle);
      letter-spacing: 0.08em;
    }}

    .env-top-flap strong {{
      font-size: 10pt;
      margin-top: 1.5mm;
      color: var(--ink);
    }}

    /* Main front face (C6: 162 x 114 mm) */
    .env-front {{
      left: 10mm;
      top: 48mm;
      width: 162mm;
      height: 114mm;
      background: #0e1114;
      color: #f8fafc;
      padding: 11mm 12mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }}

    .env-front-head {{
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-family: var(--font-mono);
      font-size: 8pt;
      color: #94a3b8;
    }}

    .env-front-body h2 {{
      margin: 0 0 3mm;
      font-size: 20pt;
      font-weight: 800;
      letter-spacing: -0.02em;
      line-height: 1.15;
    }}

    .env-front-body p {{
      margin: 0;
      font-size: 9.5pt;
      color: #cbd5e1;
      line-height: 1.45;
      max-width: 116mm;
    }}

    .env-front-foot {{
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-top: 0.3mm solid rgba(255, 255, 255, 0.14);
      padding-top: 4mm;
      font-family: var(--font-mono);
      font-size: 7.5pt;
      color: #94a3b8;
    }}

    /* Left & Right side glue tabs */
    .env-tab-left, .env-tab-right {{
      top: 162mm;
      width: 10mm;
      height: 86mm;
      border-style: dashed;
      border-color: #64748b;
      background: #f1f5f9;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: var(--font-mono);
      font-size: 6.5pt;
      color: #64748b;
      writing-mode: vertical-rl;
    }}

    .env-tab-left {{ left: 0; border-right: 0.35mm dashed #64748b; }}
    .env-tab-right {{ left: 172mm; border-left: 0.35mm dashed #64748b; }}

    /* Bottom fold pocket (162 x 86 mm -> overlaps 16 mm under 44 mm top flap) */
    .env-back-fold {{
      left: 10mm;
      top: 162mm;
      width: 162mm;
      height: 86mm;
      border-top: 0.35mm dashed #64748b;
      padding: 6mm 10mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      color: var(--ink-muted);
      font-size: 8pt;
      text-align: center;
    }}

    .env-cut-legend {{
      font-family: var(--font-mono);
      font-size: 7.5pt;
      color: var(--ink-subtle);
      text-align: center;
    }}

    @page {{
      size: A4 portrait;
      margin: 0;
    }}

    @media print {{
      body {{ background: #ffffff; }}
      .screen-toolbar, .sheet-caption {{ display: none !important; }}
      .sheets-stack {{ padding: 0; gap: 0; }}
      .a4-sheet {{ box-shadow: none; margin: 0; }}
    }}
  </style>
</head>
<body>
  <div class="screen-toolbar">
    <div class="toolbar-meta">
      <strong>GEEK NOOK // Конверт и вкладыш для фотоотзыва</strong> — QR ведёт на <code>{tg_url}</code>
    </div>
    <button type="button" class="toolbar-btn" onclick="window.print()">Печать / Сохранить PDF</button>
  </div>

  <div class="sheets-stack">
    <!-- PAGE 1: Two A6 cards on A4 (Cover + Instruction with QR) -->
    <div>
      <div class="sheet-caption">Лист 1 (A4) — Двусторонний вкладыш A6 (105 × 148 мм) с метками реза</div>
      <section class="a4-sheet">
        <div class="sheet-header">
          <span>GEEK NOOK // PRINT KIT v1.0</span>
          <span>ФОРМАТ ВКЛАДЫША: A6 (105 × 148 ММ) • БУМАГА 250–300 Г/М²</span>
        </div>

        <div class="two-up-row" style="flex-direction:column; gap:8mm;">
          <!-- Side A: Cover -->
          <article class="card-a6 card-a6--cover" style="width:148mm; height:105mm; padding:9mm 11mm;">
            <div class="cover-top-bar">
              <span class="brand-wordmark">GEEK NOOK</span>
              <span>WORKPLACE ENGINEERING</span>
            </div>
            <div class="cover-center">
              <span class="cover-tag">ПЕРСОНАЛЬНЫЙ ПОДАРОК ВНУТРИ</span>
              <h1 class="cover-title">−20% или −25% на следующий заказ</h1>
              <p class="cover-sub">Спасибо, что выбрали оборудование GEEK NOOK. Покажите ваш обновлённый стол на фото и заберите закрытый промокод для следующей покупки.</p>
            </div>
            <div class="cover-order-box">
              <span>Переверните карточку для инструкции ↻</span>
              <span>Заказ № <span class="order-fill-line"></span></span>
            </div>
          </article>

          <!-- Side B: Instruction + Vector QR -->
          <article class="card-a6" style="width:148mm; height:105mm; padding:5.5mm 7.5mm;">
            <div class="inst-head">
              <span class="inst-brand">GEEK NOOK // ПРОМОКОД ЗА ФОТООТЗЫВ</span>
              <span class="inst-badge">−20% / −25%</span>
            </div>

            <div style="display:grid; grid-template-columns: 1fr 39mm; gap:5mm; align-items:center; flex:1; min-height:0;">
              <div>
                <h2 class="inst-title">Как получить персональный промокод</h2>
                <p class="inst-lead">Займёт около минуты — менеджер проверит фото и сразу пришлёт ваш код.</p>

                <div class="steps-list">
                  <div class="step-row">
                    <span class="step-num">01</span>
                    <div class="step-text">
                      <strong>Сделайте 1–2 фото рабочего стола</strong>
                      <span>При хорошем освещении, чтобы было видно подставку или аксессуары GEEK NOOK.</span>
                    </div>
                  </div>
                  <div class="step-row">
                    <span class="step-num">02</span>
                    <div class="step-text">
                      <strong>Отправьте фото в наш Telegram</strong>
                      <span>Наведите камеру на QR-код (или откройте {tg_handle}) и укажите номер заказа.</span>
                    </div>
                  </div>
                  <div class="step-row">
                    <span class="step-num">03</span>
                    <div class="step-text">
                      <strong>Заберите личный код в ответ</strong>
                      <span>Примените его в корзине на geeknook.ru или назовите при заказе в 1 клик.</span>
                    </div>
                  </div>
                </div>
              </div>

              <div style="display:flex; flex-direction:column; gap:2mm; align-items:center;">
                <div class="qr-frame" style="width:37mm; height:37mm; padding:1.2mm; border:0.35mm solid #0e1114;">
                  {qr_svg}
                </div>
                <div style="text-align:center;">
                  <div class="qr-handle" style="margin-bottom:0.4mm;">{tg_handle}</div>
                  <div class="qr-hint">Наведите камеру телефона</div>
                </div>
              </div>
            </div>

            <div style="margin-top:2mm;">
              <div class="terms-strip">
                <strong>Условия:</strong> персональный код −20% или −25% на 1 заказ, действует <strong>30 дней</strong> от суммы <strong>7 000 ₽</strong> на geeknook.ru.
              </div>
              <div class="inst-foot">
                <span>geeknook.ru • Официальная гарантия 6 месяцев</span>
                <span>ООО «ГИК НУК» • Служба заботы: {tg_handle}</span>
              </div>
            </div>
          </article>
        </div>

        <div class="env-cut-legend">
          Рекомендация: печать на одном листе с двух сторон (или склейка лицевой и оборотной части) • Резка по пунктирному контуру
        </div>
      </section>
    </div>

    <!-- PAGE 2: Printable C6 Envelope Fold Template -->
    <div>
      <div class="sheet-caption">Лист 2 (A4) — Развёртка конверта C6 (162 × 114 мм) для самостоятельной печати</div>
      <section class="a4-sheet">
        <div class="sheet-header">
          <span>GEEK NOOK // КОНВЕРТ C6 (162 × 114 ММ)</span>
          <span>ВЫРЕЗАТЬ ПО СПЛОШНОЙ ЛИНИИ • СОГНУТЬ ПО ПУНКТИРУ</span>
        </div>

        <div class="envelope-canvas">
          <div class="env-panel env-top-flap">
            <small>СГИБ КЛАПАНА</small>
            <strong>Откройте конверт — внутри инструкция и подарок от GEEK NOOK</strong>
          </div>

          <div class="env-panel env-front">
            <div class="env-front-head">
              <span class="brand-wordmark">GEEK NOOK</span>
              <span>WORKPLACE ENGINEERING</span>
            </div>
            <div class="env-front-body">
              <h2>Спасибо за заказ.<br>Внутри — бонус до −25%</h2>
              <p>Поделитесь фото вашего сетапа в нашем Telegram {tg_handle} и получите персональный промокод −20% или −25% на следующее улучшение рабочего стола.</p>
            </div>
            <div class="env-front-foot">
              <span>geeknook.ru</span>
              <span>Служба заботы: {tg_handle}</span>
            </div>
          </div>

          <div class="env-panel env-tab-left">КЛЕЙ / СГИБ</div>
          <div class="env-panel env-tab-right">КЛЕЙ / СГИБ</div>

          <div class="env-panel env-back-fold">
            <div style="font-family:var(--font-mono);font-size:7pt;color:var(--ink-subtle);">ЗАДНЯЯ СТЕНКА (СОГНУТЬ ВВЕРХ И ПРИКЛЕИТЬ БОКОВЫЕ КЛАПАНЫ)</div>
            <div style="margin:auto 0;">
              <strong style="color:var(--ink);display:block;margin-bottom:2mm;">Инструкция по сборке мини-конверта</strong>
              1. Вырежьте развёртку по внешнему сплошному контуру.<br>
              2. Согните боковые узкие клапаны и нижнюю стенку по пунктиру внутрь, проклейте края.<br>
              3. Вложите карточку-инструкцию A6 и закройте верхний клапан.
            </div>
            <div style="font-family:var(--font-mono);font-size:7pt;">ООО «ГИК НУК» • Официальная гарантия 6 месяцев</div>
          </div>
        </div>

        <div class="env-cut-legend">
          Для серийной печати конвертов C6 достаточно передать типографии Лист 1 (вкладыш 148 × 105 мм) и макет лицевой части C6
        </div>
      </section>
    </div>
  </div>
</body>
</html>
"""


def render_pdf_and_previews(html_path: Path, pdf_path: Path, preview_dir: Path) -> None:
    preview_dir.mkdir(parents=True, exist_ok=True)
    node_script = """
const { chromium } = require('./node_modules/@playwright/test');
const [htmlUrl, pdfPath, previewDir] = process.argv.slice(1);
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1100, height: 1550 }, deviceScaleFactor: 2 });
  await page.goto(htmlUrl, { waitUntil: 'networkidle' });
  await page.pdf({
    path: pdfPath,
    format: 'A4',
    printBackground: true,
    margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' }
  });
  const sheets = page.locator('.a4-sheet');
  const count = await sheets.count();
  for (let i = 0; i < count; i++) {
    await sheets.nth(i).screenshot({ path: `${previewDir}/envelope_page_${i + 1}.png` });
  }
  await browser.close();
})().catch(err => { console.error(err); process.exit(1); });
"""
    subprocess.run(
        ['node', '-e', node_script, html_path.resolve().as_uri(), str(pdf_path), str(preview_dir)],
        check=True,
    )


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    docs_dir = root / 'docs'
    docs_dir.mkdir(exist_ok=True)

    tg_url = os.environ.get('GEEKNOOK_TG_REVIEW_URL', 'https://t.me/GEEKNOOK_bot')
    tg_handle = os.environ.get('GEEKNOOK_TG_REVIEW_HANDLE', '@GEEKNOOK_bot')

    html_path = docs_dir / 'review-envelope.html'
    pdf_path = docs_dir / 'GeekNook_Review_Envelope.pdf'
    preview_dir = Path(
        os.environ.get(
            'GEEKNOOK_PREVIEW_DIR',
            '/Users/sergejzatovka/.gemini/antigravity/brain/7292da22-d4dd-43a6-b710-07c4cf4f5933',
        )
    )

    html_path.write_text(generate_html(tg_url, tg_handle), encoding='utf-8')
    print(f'Wrote {html_path}')
    render_pdf_and_previews(html_path, pdf_path, preview_dir)
    print(f'Wrote {pdf_path}')


if __name__ == '__main__':
    main()
