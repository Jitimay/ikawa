#!/usr/bin/env python3
"""Run against a live local Next server and ChromeDriver. Requires Chromium."""
import base64
import json
import os
import re
import subprocess
import tempfile
import time
import urllib.error
import urllib.request

WEB = os.environ.get('IKAWA_ORIGIN', 'http://localhost:3000')
DRIVER = os.environ.get('IKAWA_WEBDRIVER', 'http://localhost:9515')


def request(path, data=None, method=None):
    body = None if data is None else json.dumps(data).encode()
    request = urllib.request.Request(DRIVER + path, data=body,
                                     headers={'Content-Type': 'application/json'}, method=method)
    try:
        with urllib.request.urlopen(request, timeout=40) as response:
            return json.load(response)['value']
    except urllib.error.HTTPError as error:
        raise AssertionError(error.read().decode()) from error


session = request('/session', {'capabilities': {'alwaysMatch': {
    'browserName': 'chrome',
    'goog:chromeOptions': {'binary': os.environ.get('CHROMIUM_BIN', '/usr/bin/chromium'),
                           'args': ['--headless=new', '--no-sandbox', '--window-size=390,850']},
}}})['sessionId']


def execute(expression, *args):
    return request(f'/session/{session}/execute/sync', {'script': expression, 'args': args})


def go(url):
    request(f'/session/{session}/url', {'url': url if url.startswith('http') else WEB + url})


def click(label):
    value = execute("""
      const el = [...document.querySelectorAll('a,button')].find(e => e.textContent.trim() === arguments[0]);
      if (!el) return false; el.click(); return true;
    """, label)
    assert value, label


def text():
    return execute('return document.body.innerText')


def wait_for(*values):
    deadline = time.monotonic() + 35
    while time.monotonic() < deadline:
        content = text()
        if all(value in content for value in values):
            return content
        time.sleep(.2)
    statuses = execute('return [...document.querySelectorAll("[data-status]")].map(el => el.dataset.status)')
    raise AssertionError(f'UI did not show {values} on {execute("return location.pathname")}. Verification: {statuses}')


def set_value(name, value):
    assert execute("""
      const el = document.querySelector('[name="' + arguments[0] + '"]');
      if (!el) return false; el.value = arguments[1]; el.dispatchEvent(new Event('input', {bubbles:true})); return true;
    """, name, value), name


try:
    go('/')
    wait_for('Inyemezabwishu')
    click('English')
    wait_for('Your coffee delivery receipt')
    click('Try Ikawa')
    wait_for('Kibira Hills', 'Record sample 48 kg')
    click('Record sample 48 kg')
    expected = os.environ.get('IKAWA_EXPECT_VERIFIED', 'Verified in simulation')
    wait_for('48 kg', expected, 'Receipt code')
    staff_url = execute('return location.href')
    code = execute('return document.querySelector(".proof code").textContent')
    assert re.fullmatch(r'[0-9a-f]{32}', code)
    qr = execute('return document.querySelector("img.qr").src')
    assert qr.startswith('data:image/png;base64,')
    with tempfile.NamedTemporaryFile(suffix='.png') as file:
        file.write(base64.b64decode(qr.split(',', 1)[1]))
        file.flush()
        qr_url = subprocess.check_output(['zbarimg', '--quiet', '--raw', file.name], text=True).strip()
        assert qr_url == WEB + '/check#' + code

    # Emulate a narrow phone and confirm a single-column layout fits its viewport.
    cdp = f'/session/{session}/goog/cdp/execute'
    request(cdp, {'cmd': 'Emulation.setDeviceMetricsOverride',
                  'params': {'width': 375, 'height': 812, 'deviceScaleFactor': 1, 'mobile': True}})
    assert execute('return document.documentElement.scrollWidth <= innerWidth')
    printed = request(cdp, {'cmd': 'Page.printToPDF', 'params': {'printBackground': False}})
    with tempfile.NamedTemporaryFile(suffix='.pdf') as file:
        file.write(base64.b64decode(printed['data']))
        file.flush()
        proof = subprocess.check_output(['pdftotext', '-layout', file.name, '-'], text=True)
        assert code in proof and '48 kg' in proof and 'Grade' in proof and 'Kibira Hills' in proof
        assert 'Sign out' not in proof and 'Payment reference (private)' not in proof

    # Exercise both public lookup paths without an active staff session.
    cookie_path = f'/session/{session}/cookie'
    staff_context = request(cookie_path + '/ikawa_context')
    request(cookie_path + '/ikawa_context', method='DELETE')
    go('/check')
    set_value('code', code)
    assert execute('document.querySelector("main form").requestSubmit(); return true;')
    wait_for('48 kg', 'Request a review')
    go(qr_url)
    wait_for('48 kg', 'Request a review')
    assert execute('return !location.hash && !location.href.includes(arguments[0])', code)
    set_value('note', 'PRIVATE_REVIEW_48')
    assert execute('document.querySelector("main .card form").requestSubmit(); return true;')
    wait_for('Review requested.', 'Review open')

    request(cookie_path, {'cookie': staff_context})
    go('/manager')
    wait_for('PRIVATE_REVIEW_48')
    set_value('kg', '50')
    set_value('reason', 'Sample reweigh')
    click('Save')
    wait_for('Correction approved')
    go('/receipt')
    wait_for('48 kg', '50 kg', 'Approved by Claudine N.', 'Sample reweigh', expected)
    assert 'PRIVATE_REVIEW_48' not in text() and 'Verification failed' not in text()
    if os.environ.get('IKAWA_EXPECT_ONYX') == '1':
        proof_url = execute("""
          const entry = [...document.querySelectorAll('ol.timeline li')].find(li => li.innerText.includes('Correction'));
          return entry?.querySelector('a')?.href;
        """)
        assert proof_url and re.fullmatch(r'https://onyx\.testnets\.gno\.land/r/g1[a-z0-9]+/ledger:[a-f0-9]{32}', proof_url)
        proof_html = subprocess.check_output(['curl', '-fsS', '--max-time', '20', proof_url], text=True)
        assert re.search(r'[0-9a-f]{64}\|[0-9a-f]{32}\|[0-9a-f]{32}\|correct', proof_html)

    go(staff_url)
    set_value('kind', 'paid')
    set_value('reference', 'PRIVATE_PAYMENT_50')
    click('Save')
    wait_for('Saved.', 'Reported paid by the station')
    go('/receipt')
    wait_for('Reported paid by the station', '48 kg', '50 kg')
    assert 'PRIVATE_PAYMENT_50' not in text()

    go('/station')
    wait_for('Create a lot', '50 kg')
    set_value('reference', 'SAMPLE-LOT')
    assert execute('document.querySelector("input[name=member]").click(); return true;')
    click('Create a lot')
    wait_for('Coffee lot · SAMPLE-LOT')
    set_value('milestone', 'drying')
    click('Save')
    wait_for('Saved.', 'Drying', expected)
    lot_url = execute('return document.querySelector(".proof a").href')
    go(lot_url)
    content = wait_for('Coffee lot · SAMPLE-LOT', 'Drying', expected)
    for private in (code, 'SAMPLE-001', '48 kg', '50 kg', 'PRIVATE_REVIEW_48', 'PRIVATE_PAYMENT_50', 'Reported paid'):
        assert private not in content
    html = execute('return document.documentElement.outerHTML')
    for private in (code, 'SAMPLE-001', 'PRIVATE_REVIEW_48', 'PRIVATE_PAYMENT_50'):
        assert private not in html

    go('/')
    click('Try Ikawa')
    wait_for('Record sample 48 kg')
    go(staff_url)
    wait_for('Record not found.')
    print('Mobile receipt, PDF print, code and QR URL lookup, correction, payment, public lot privacy, station scope passed')
    if os.environ.get('IKAWA_EXPECT_ONYX') == '1':
        print('Public correction commitment:', proof_url)
finally:
    request(f'/session/{session}', method='DELETE')
