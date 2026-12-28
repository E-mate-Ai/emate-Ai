const assert = require('node:assert/strict');
const fs = require('node:fs');

module.exports = async function checkImageDrops(page, url, guest = false) {
  // Start close to exhaustion to verify the last credit without issuing 50 requests.
  await page.evaluate((guest) => {
    localStorage.clear();
    if (guest) localStorage.setItem('nk-guest-credits', '5');
    else localStorage.setItem('user_openrouter_key', 'sk-or-v1-local-fixture-only');
  }, guest);
  let attempts = 0;
  const track = (req) => {
    if (req.method() === 'POST' && req.url() === url + '/api/chat') attempts++;
  };
  page.on('request', track);
  await page.goto(url + '/ai-topper-chat');
  const input = page.locator('textarea:visible').first();
  await input.waitFor();
  const data = fs.readFileSync('public/android-chrome-192x192.png').toString('base64');
  const workspace = page.getByText('Drop your files here', {
    exact: true,
  });
  const picker = async (name, buffer = Buffer.from(data, 'base64'), mimeType = 'image/png') => {
    const choice = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Attach files or photos', exact: true }).click();
    const chooser = await choice;
    assert.match(await chooser.element().getAttribute('accept'), /image.*pdf.*docx/);
    await chooser.setFiles({ name, mimeType, buffer });
    if (!mimeType.startsWith('image/')) return;
    await page.locator('img[alt="' + name + '"]').waitFor();
  };
  // The marker exists only as pixels. PDF text extraction alone cannot recover it.
  const { PDFDocument } = require('pdf-lib');
  const pdf = await PDFDocument.create();
  if (guest) pdf.addPage().drawText('Prism reference 817');
  const scan = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 420;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 1200, 420);
    ctx.fillStyle = 'black';
    ctx.font = 'bold 64px Arial';
    ctx.fillText('Optical science notes', 100, 200);
    return canvas.toDataURL().split(',')[1];
  });
  const raster = await pdf.embedPng(Buffer.from(scan, 'base64'));
  pdf.addPage([600, 210]).drawImage(raster, { width: 600, height: 210 });
  const pdfBytes = Buffer.from(await pdf.save());
  if (guest) {
    await picker('preview.png');
    await page.locator('img[alt="preview.png"]').hover();
    await page.getByLabel('Remove preview.png').click();
    await page.locator('img[alt="preview.png"]').waitFor({ state: 'detached' });
    assert.equal(await page.evaluate(() => localStorage.getItem('nk-guest-credits')), '5');
    await picker('notes.pdf', pdfBytes, 'application/pdf');
    const sendDocuments = async (names, credits, answer) => {
      for (const name of names)
        await page.getByLabel('Remove ' + name).waitFor({ state: 'attached' });
      const sent = page.waitForRequest(
        (req) => req.url() === url + '/api/chat' && req.method() === 'POST'
      );
      await input.press('Enter');
      const body = (await sent).postDataJSON();
      assert.equal(body.credits, credits);
      assert.ok(!body.userApiKey);
      assert.deepEqual(body.attachments.map((a) => a.fileName).sort(), names);
      await page.getByText(answer, { exact: false }).first().waitFor({ timeout: 45000 });
      await page.waitForFunction(
        (n) => localStorage.getItem('nk-guest-credits') === String(n),
        credits - 1
      );
      return body;
    };
    const pdfBody = await sendDocuments(['notes.pdf'], 5, 'PDF text verified.');
    const empty = await page.request.post(url + '/api/chat', {
      data: {
        ...pdfBody,
        credits: 4,
        attachments: [{ fileName: 'empty.txt', mimeType: 'text/plain', text: '', data: '' }],
      },
    });
    assert.equal(empty.status(), 422);
    assert.match((await empty.json()).error, /Could not read/);
    const { Document, Packer, Paragraph } = require('docx');
    const word = await Packer.toBuffer(
      new Document({ sections: [{ children: [new Paragraph('Optics marker 462')] }] })
    );
    const docs = await page.evaluateHandle((data) => {
      const dt = new DataTransfer();
      dt.items.add(
        new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], 'lesson.docx', {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        })
      );
      dt.items.add(new File(['Refraction note 394'], 'notes.txt', { type: 'text/plain' }));
      return dt;
    }, word.toString('base64'));
    await input.dispatchEvent('drop', { dataTransfer: docs });
    await docs.dispose();
    await sendDocuments(['lesson.docx', 'notes.txt'], 4, 'Word and text verified.');
    console.log('Guest PDF picker and DOCX + TXT drop verified');
  }
  const names = guest
    ? ['workspace.png', 'composer.png', 'picked.png']
    : ['workspace.png', 'composer.png'];
  for (const [index, name] of names.entries()) {
    if (index === 2) await picker(name);
    else {
      const transfer = await page.evaluateHandle(
        ({ data, name }) => {
          const dt = new DataTransfer();
          const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
          dt.items.add(new File([bytes], name, { type: 'image/png' }));
          return dt;
        },
        { data, name }
      );
      const zone = input.locator(
        'xpath=ancestor::div[contains(@class,"max-h-full") and contains(@class,"transition-colors")][1]'
      );
      await zone.dispatchEvent('dragenter', { dataTransfer: transfer });
      await workspace.waitFor();
      const target = index ? input : zone;
      if (index) await input.dispatchEvent('dragenter', { dataTransfer: transfer });
      await target.dispatchEvent('dragover', { dataTransfer: transfer });
      await target.dispatchEvent('drop', { dataTransfer: transfer });
      await transfer.dispose();
      await workspace.waitFor({ state: 'hidden' });
    }
    const image = page.locator('img[alt="' + name + '"]');
    await image.waitFor();
    await image.evaluate((img) => img.decode());
    assert.equal(await image.count(), 1);
    assert.equal(await input.inputValue(), '');
    const sent = page.waitForRequest(
      (req) => req.url() === url + '/api/chat' && req.method() === 'POST'
    );
    await input.press('Enter');
    const body = (await sent).postDataJSON();
    if (guest) {
      assert.equal(body.credits, 3 - index);
      assert.ok(!body.userApiKey);
    }
    assert.equal(body.attachments.length, 1);
    assert.equal(body.attachments[0].data, data);
    assert.equal(body.messages.at(-1).content, '');
    await page
      .getByText('Image received by the vision fixture.', { exact: false })
      .nth(index)
      .waitFor();
    await image.evaluate((img) => img.decode());
    if (guest)
      await page.waitForFunction(
        (n) => localStorage.getItem('nk-guest-credits') === String(n),
        2 - index
      );
  }
  if (guest) {
    await picker('exhausted.pdf', pdfBytes, 'application/pdf');
    await page.getByLabel('Remove exhausted.pdf').waitFor({ state: 'attached' });
    await input.press('Enter');
    await page
      .getByText(/Oops! No credits left/)
      .first()
      .waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('nk-guest-credits')), '0');
    console.log('Guest picker, mixed drops, credit deduction and exhaustion verified');
  } else {
    await picker('scanned.pdf', pdfBytes, 'application/pdf');
    await page.getByLabel('Remove scanned.pdf').waitFor({ state: 'attached' });
    await input.press('Enter');
    await page
      .getByText('Scanned PDF verified.', { exact: false })
      .first()
      .waitFor({ timeout: 45000 });
    console.log('Connected account scanned PDF verified');
  }
  assert.equal(attempts, names.length + (guest ? 2 : 1));
  page.off('request', track);

  console.log('Image-only drops verified in new and ongoing chat');
};
